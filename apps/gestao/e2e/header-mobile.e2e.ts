import { expect, test } from "@playwright/test";

// Cabeçalho no celular estreito: marca, nome do módulo, Registro rápido, conta e menu cabem inteiros na tela (o menu
// ☰ ficava cortado na borda direita em 360–390 px). Até 480 px o logo vira só o emblema.
for (const width of [320, 360, 390, 481]) {
  test(`cabeçalho inteiro na tela a ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const path of ["/", "/associados", "/financeiro", "/inventario/materiais", "/acoes/mes"]) {
      await page.goto(path);
      const header = page.locator("header.geas-header");
      const controls = header.locator(
        ".geas-brand__logo, .geas-brand__static, .geas-header__quick, .geas-user-menu summary, .geas-header__menu-button",
      );
      for (const control of await controls.all()) {
        if (!(await control.isVisible())) continue;
        const box = (await control.boundingBox())!;
        expect(box.x, `${path}: início do controle`).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, `${path}: fim do controle`).toBeLessThanOrEqual(width);
      }
      // o nome do módulo aparece inteiro (sem reticências)
      const label = header.locator(".geas-brand__label, .geas-brand__static").first();
      expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${path}: nome do módulo`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  });
}
