import { devices, expect, test } from "@playwright/test";

// Menu dos módulos (nome do módulo ao lado do logo) no celular, com toque. No Safari do iPhone tocar num link não lhe
// dá foco: o menu fechava pela perda de foco antes do clique e nada navegava. Por isso roda também no WebKit (aberto
// aqui pelo fixture `playwright`, com a sessão do projeto: o projeto só usa o Chromium).
for (const [browserName, device] of [
  ["webkit", "iPhone 13"],
  ["chromium", "Pixel 7"],
] as const) {
  test(`${device} (${browserName}): tocar no módulo navega; tocar fora fecha`, async ({ playwright }, testInfo) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { defaultBrowserType, ...phone } = devices[device];
    const { baseURL, storageState } = testInfo.project.use;
    const browser = await playwright[browserName].launch();
    try {
      const context = await browser.newContext({ ...phone, baseURL, storageState });
      const page = await context.newPage();
      await page.goto("/rapido");
      const button = page.getByRole("button", { name: /trocar de módulo/ });
      const menu = page.getByRole("navigation", { name: "Módulos" });

      await button.tap();
      await expect(menu).toBeVisible();
      // toque fora do menu, na margem esquerda da página (nada clicável ali; o menu cobre o título no celular estreito)
      const { height } = page.viewportSize()!;
      await page.touchscreen.tap(6, Math.round(height / 2));
      await expect(menu).toBeHidden();

      await button.tap();
      await menu.getByRole("link", { name: "Associados" }).tap();
      await expect(page).toHaveURL(/\/associados/);
    } finally {
      await browser.close();
    }
  });
}
