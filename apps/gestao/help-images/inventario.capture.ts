import { shoot, test } from "./support";

const LOTS = ["components/inventory/materials/", "app/(inventario)/inventario/materiais/"];

test("registrar-saida-de-material: menu do lote e contagem", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/inventario/materiais");
  await page
    .getByRole("link", { name: /Cartucho de gás/ })
    .first()
    .click();
  const consume = page.getByRole("button", { name: /^Consumir do lote/ });
  await page.getByRole("button", { name: /^Mais ações do lote/ }).click();
  const menu = page.getByRole("menu");
  await shoot(page, "inventario/lote-menu", {
    around: [consume, menu],
    marks: [
      { at: consume, side: "left" },
      { at: menu.getByRole("menuitem", { name: "Corrigir contagem…" }), side: "end" },
    ],
    sources: LOTS,
  });
  await menu.getByRole("menuitem", { name: "Corrigir contagem…" }).click();
  const dialog = page.getByRole("dialog").last();
  await dialog.getByLabel("Quantidade contada").fill("10");
  await dialog.getByRole("note").waitFor();
  await shoot(page, "inventario/lote-contagem", { around: [dialog], padding: 0, sources: LOTS });
});
