import { expect, test } from "@playwright/test";

// Cabeçalho no celular estreito: emblema, nome do módulo, busca, Registro rápido e Menu cabem inteiros na tela (o menu
// ☰ ficava cortado na borda direita em 360–390 px).
for (const width of [320, 360, 390, 481]) {
  test(`cabeçalho inteiro na tela a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const path of ["/", "/associados", "/financeiro", "/inventario/materiais", "/acoes/mes"]) {
      await page.goto(path);
      const header = page.locator("header.geas-header");
      const controls = header.locator(
        ".geas-brand__logo, .geas-header__title, .geas-header__search, .geas-header__quick, .geas-notices__button, .geas-menu__button",
      );
      for (const control of await controls.all()) {
        if (!(await control.isVisible())) continue;
        const box = (await control.boundingBox())!;
        expect(box.x, `${path}: início do controle`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${path}: fim do controle`).toBeLessThanOrEqual(width);
      }
      // o nome do módulo aparece inteiro (sem reticências)
      const label = header.locator(".geas-header__title");
      expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${path}: nome do módulo`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}
