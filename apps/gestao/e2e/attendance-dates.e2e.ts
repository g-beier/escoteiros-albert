import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { today } from "./support/dates";
import { E2E_ADMIN_EMAIL } from "./support/env";

// Datas avulsas da Frequência dos adultos ("Datas"): clicar num dia inclui um lançamento; clicar de novo o exclui.
const year = today().slice(0, 4);
const day = `${year}-02-10`;
const inGroup = `group_id = (select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
  where u.email = ${literal(E2E_ADMIN_EMAIL)}) and day = ${literal(day)}`;
const count = () => psql(`select count(*) from public.attendance_sessions where ${inGroup};`).trim();
const clean = () => psql(`delete from public.attendance_sessions where ${inGroup};`);

test.beforeAll(clean);
test.afterAll(clean);

test("o calendário de datas avulsas inclui e exclui um lançamento", async ({ page }) => {
  await page.goto(`/associados/frequencia/adultos?ano=${year}`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Datas", exact: true }).click();
  const calendar = page.getByRole("dialog", { name: "Datas avulsas" });
  await calendar.getByLabel("Escolha o mês").or(calendar.getByRole("grid")).first().waitFor();
  // de qualquer mês até fevereiro, sem sair do ano
  const previous = calendar.getByRole("button", { name: "Ir para o mês anterior" });
  const next = calendar.getByRole("button", { name: "Ir para o próximo mês" });
  const february = calendar.getByRole("grid", { name: /fevereiro/i });
  for (let i = 0; i < 11 && !(await february.isVisible()); i++)
    await ((await previous.getAttribute("aria-disabled")) === "true" ? next : previous).click();

  const button = calendar.getByRole("button", { name: /\b10 fev\./ });
  await button.click();
  await expect(button).toHaveAccessibleName(/: 1 lançamento$/);
  await expect.poll(count).toBe("1");

  await button.click();
  await page
    .getByRole("alertdialog")
    .or(page.getByRole("dialog", { name: "Excluir lançamento?" }))
    .getByRole("button", { name: "Excluir", exact: true })
    .click();
  await expect.poll(count).toBe("0");
});
