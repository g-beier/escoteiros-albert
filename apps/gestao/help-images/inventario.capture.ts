import { savePdfTop, shoot, test } from "./support";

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

test("registrar-entrada-de-material: primeira entrada", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 900, height: 1300 });
  await page.goto("/inventario/materiais/novo");
  const name = page.getByLabel("Nome", { exact: true });
  await name.fill("Corda de sisal");
  await page.getByLabel("Controle").getByText("Por quantidade").click();
  const first = page.getByRole("checkbox", { name: /^Registrar a primeira entrada agora/ });
  await first.check();
  const save = page.getByRole("button", { name: "Cadastrar material" });
  await shoot(page, "inventario/material-novo", {
    around: [name, save],
    padding: 32,
    sources: ["components/inventory/materials/material-form.tsx"],
  });
});

test("registrar-venda-da-lojinha: itens vendidos", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 1100 });
  await page.goto("/financeiro/lancamentos/novo");
  await page.waitForLoadState("networkidle");
  await page.getByRole("radio", { name: "Entrada (receita)" }).click();
  await page.getByLabel("Nome do lançamento").fill("Família Moreira");
  await page.getByLabel(/^Valor total/).fill("70,00");
  const line = page.getByRole("group", { name: "Rubrica 1", exact: true });
  await line.getByRole("combobox", { name: "Rubrica" }).fill("Lojinha");
  await page.getByRole("option", { name: "Lojinha" }).first().click();
  await line.getByLabel("Descrição").fill("Lenços");
  const items = page.getByRole("group", { name: "Itens vendidos da rubrica 1" });
  await items.getByRole("button", { name: "Adicionar item" }).click();
  await items.getByRole("combobox", { name: "Item" }).fill("Lenço");
  await page
    .getByRole("option", { name: /Lenço do grupo/ })
    .first()
    .click();
  await items.getByLabel("Quantidade").fill("2");
  await shoot(page, "inventario/venda-itens", {
    around: [line],
    padding: 0,
    marks: [
      { at: items.getByRole("combobox", { name: "Item" }), side: "left" },
      { at: items.getByLabel("Quantidade"), side: "start" },
    ],
    sources: ["components/finance/entries/"],
  });
});

test("organizar-divisoes-e-materiais: divisões em árvore", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 900, height: 700 });
  await page.goto("/inventario/configuracoes/divisoes");
  await shoot(page, "inventario/divisoes-arvore", {
    around: [page.getByRole("region", { name: "Divisões" })],
    sources: ["components/inventory/locations/"],
  });
});

test("conferir-o-estoque: folha de conferência", async ({ signIn }) => {
  const page = await signIn("editora");
  const response = await page.request.get("/inventario/relatorios/conferencia");
  await savePdfTop(await response.body(), "inventario/folha-conferencia", ["components/inventory/reports/"]);
});
