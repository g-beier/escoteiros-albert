import { devices, expect, test } from "@playwright/test";
import { openCalendar } from "./support/calendar";
import { currentYear } from "./support/dates";
import { literal, psql } from "./support/db";
import { E2E_GROUP_NAME } from "./support/env";

// Menu no celular, com toque. No Safari do iPhone tocar num link não lhe
// dá foco: o menu fechava pela perda de foco antes do clique e nada navegava. Por isso roda também no WebKit (aberto
// aqui pelo fixture `playwright`, com a sessão do projeto: o projeto só usa o Chromium).
for (const [browserName, device] of [
  ["webkit", "iPhone 13"],
  ["chromium", "Pixel 7"],
] as const) {
  test(`${device} (${browserName}): tocar numa área navega; tocar no botão fecha`, async ({ playwright }, testInfo) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { defaultBrowserType, ...phone } = devices[device];
    const { baseURL, storageState } = testInfo.project.use;
    const browser = await playwright[browserName].launch();
    try {
      const context = await browser.newContext({ ...phone, baseURL, storageState });
      const page = await context.newPage();
      await page.goto("/rapido");
      const button = page.getByRole("button", { name: "Menu", exact: true });
      const menu = page.getByRole("navigation", { name: "Menu", exact: true });

      await button.tap();
      await expect(menu).toBeVisible();
      await button.tap();
      await expect(menu).toBeHidden();

      await button.tap();
      await menu.getByRole("button", { name: "Associados" }).tap();
      await menu.getByRole("link", { name: "Frequência", exact: true }).tap();
      await expect(page).toHaveURL(/\/associados\/frequencia/);
    } finally {
      await browser.close();
    }
  });
}

test("menu da conta: Esc devolve o foco ao botão; clicar fora fecha", async ({ page }) => {
  await page.goto("/financeiro");
  const button = page.getByRole("button", { name: /: conta de / });
  const logout = page.getByRole("button", { name: "Sair", exact: true });

  await button.click();
  await expect(logout).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(logout).toBeHidden();
  await expect(button).toBeFocused();

  await button.click();
  await expect(logout).toBeVisible();
  await page.getByRole("heading", { level: 1 }).click();
  await expect(logout).toBeHidden();
});

// O Calendário rola num elemento próprio, com camada isolada: o véu do menu cobria o próprio menu, e a página
// reservava duas faixas de barra de rolagem.
test("Calendário: o menu fica acima do véu e a barra de rolagem não deixa faixa vazia", async ({ page }) => {
  // sem plano, o Calendário só mostra o convite para criar um
  const plan = psql(`insert into public.task_plans(group_id, year, title, starts_on)
    select g.id, ${currentYear()}, 'E2E plano do menu', '${currentYear()}-01-01' from public.groups g
     where g.name = ${literal(E2E_GROUP_NAME)}
       and not exists (select 1 from public.task_plans p where p.group_id = g.id)
    returning id;`);
  try {
    await openCalendar(page);
    const scroller = page.locator("[data-page-scroller]");
    await expect(scroller).toBeVisible();
    expect(await scroller.evaluate((el) => el.getBoundingClientRect().right === window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    // clique de verdade: falha se algo estiver por cima do link
    await page
      .getByRole("navigation", { name: "Menu", exact: true })
      .getByRole("link", { name: "Eventos", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/acoes\/eventos/);
  } finally {
    if (plan) psql(`delete from public.task_plans where id = ${literal(plan)};`);
  }
});
