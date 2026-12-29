import { expect, type Page } from "@playwright/test";
import { chooseOption } from "../e2e/support/entries";
import { shoot, test } from "./support";

const ENTRY = ["components/finance/entries/", "app/(financeiro)/financeiro/lancamentos/novo/"];
const RECONCILE = ["components/finance/reconciliation/", "components/finance/import/"];
const FEES = ["components/finance/fees/"];

async function fillLine(page: Page, group: string, category: string, text: string, value: string, person?: string) {
  const line = page.getByRole("group", { name: group, exact: true });
  await line.getByRole("combobox", { name: "Rubrica" }).fill(category);
  await page.getByRole("option", { name: category }).first().click();
  await line.getByLabel("Descrição").fill(text);
  if (person) {
    await line.getByRole("combobox", { name: /^Associado/ }).fill(person);
    await page
      .getByRole("option", { name: new RegExp(person, "i") })
      .first()
      .click();
  }
  await line.getByLabel(/^Valor/).fill(value);
}

test("registrar-um-lancamento: rateio e dívida", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/financeiro/lancamentos/novo");
  const income = page.getByRole("radio", { name: "Entrada (receita)" });
  await expect(async () => {
    await income.click();
    await expect(income).toBeChecked({ timeout: 1_000 });
  }).toPass();
  await page.getByLabel("Nome do lançamento").fill("Família Moreira");
  await page.getByLabel(/^Valor total/).fill("75,00");
  await chooseOption(page, "Forma de pagamento", "PIX");
  await chooseOption(page, "Conta", "Banco Exemplo");
  await fillLine(page, "Rubrica 1", "Mensalidades", "Mensalidade de maio", "45,00", "Alice Moreira");
  await page.getByRole("button", { name: "Adicionar rubrica" }).click();
  await fillLine(page, "Rubrica 2", "Acampamento de Grupo", "Inscrição no acampamento", "30,00", "Alice Moreira");
  const matches = page.getByText("✓ Valores conferem");
  await shoot(page, "financeiro/lancamento-rateio", {
    around: [page.getByRole("group", { name: "Linha do extrato" }), matches],
    marks: [
      { at: page.getByText("Valor total", { exact: false }).last(), side: "left" },
      { at: page.getByText("Rateio por rubricas"), side: "right" },
      { at: matches, side: "left" },
    ],
    sources: ENTRY,
  });
  await page.getByRole("button", { name: "Adicionar dívida" }).click();
  await fillLine(page, "Dívida 1", "Acampamento de Grupo", "Restante da inscrição", "50,00", "Alice Moreira");
  await shoot(page, "financeiro/lancamento-divida", {
    around: [page.getByText("Rateio por rubricas"), page.getByText("✓ Valores conferem")],
    padding: 20,
    sources: ENTRY,
  });
});

const ofx = (lines: [date: string, cents: number, memo: string][]) => `OFXHEADER:100
DATA:OFXSGML
VERSION:102
ENCODING:UTF-8

<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKTRANLIST><DTSTART>20270412<DTEND>20270430
${lines.map(([d, c, m], i) => `<STMTTRN><TRNTYPE>${c > 0 ? "CREDIT" : "DEBIT"}<DTPOSTED>${d}<TRNAMT>${(c / 100).toFixed(2)}<FITID>N${i}<MEMO>${m}</STMTTRN>`).join("\n")}
</BANKTRANLIST><LEDGERBAL><BALAMT>1812.80<DTASOF>20270430</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

test("conciliar-o-mes: conferência, sugestões e vínculo", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/financeiro/extrato/importar");
  await chooseOption(page, "Conta", "Banco Exemplo");
  await page.getByLabel("Arquivo do extrato").setInputFiles({
    name: "extrato-abril.ofx",
    mimeType: "application/x-ofx",
    buffer: Buffer.from(
      ofx([
        ["20270412", -1290, "TARIFA MENSAL"],
        ["20270413", -4290, "COMPRA CARTAO PAPELARIA"],
        ["20270414", 12500, "PIX CAMPANHA DO AGASALHO"],
        ["20270414", -4000, "COMPRA CARTAO MERCADO"],
      ]),
    ),
  });
  await shoot(page, "financeiro/extrato-conferencia", {
    around: [page.getByRole("region", { name: "2. Conferência" })],
    sources: RECONCILE,
  });
  await page.setViewportSize({ width: 1200, height: 1200 });
  await page.goto("/financeiro/extrato/conciliar");
  await page.getByRole("checkbox", { name: "Selecionar linha do extrato TARIFA MENSAL" }).waitFor();
  await shoot(page, "financeiro/extrato-conciliar", {
    around: [
      page.getByRole("region", { name: "Situação do período" }),
      page.getByRole("region", { name: "Extrato", exact: true }),
    ],
    marks: [
      { at: page.getByText(/linhas? para resolver/), side: "right" },
      { at: page.getByRole("button", { name: /Aceitar as do mesmo dia/ }), side: "left" },
      {
        at: page.getByRole("region", { name: "Resolver" }).getByRole("group", { name: "Como resolver" }),
        side: "right",
      },
    ],
    padding: 20,
    sources: RECONCILE,
  });
});

test("acompanhar-as-mensalidades: grade e situação do mês", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/financeiro/mensalidades/controle");
  const pending = page.getByRole("button", { name: /ALICE MOREIRA.*abr/i });
  await shoot(page, "financeiro/mensalidades-grade", {
    around: [page.getByRole("region", { name: "Filtros" }), page.getByRole("row", { name: /ELISA FONTES/ })],
    marks: [
      { at: pending, side: "right" },
      { at: page.getByRole("button", { name: /BENTO CARVALHO.*abr/i }), side: "right" },
    ],
    sources: FEES,
  });
  await pending.click();
  await shoot(page, "financeiro/mensalidades-situacao", {
    around: [page.getByRole("dialog")],
    padding: 0,
    sources: FEES,
  });
});

test("visao-geral-financeiro: Resumo", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 1100 });
  await page.goto("/financeiro");
  await shoot(page, "financeiro/resumo", {
    around: [
      page.getByRole("link", { name: "Novo lançamento" }),
      page.getByText("Como foi o ano"),
      page.getByText("Banco Exemplo"),
    ],
    padding: 36,
    sources: ["app/(financeiro)/financeiro/page.tsx"],
  });
});

test("cobrar-e-receber-uma-divida: conta aberta e menu", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto("/financeiro/mensalidades/devedores");
  const table = page.getByRole("table", { name: "Contas a receber por associado" });
  await table.getByRole("button", { name: /^BENTO CARVALHO/ }).click();
  await table.getByRole("button", { name: "Ações de BENTO CARVALHO", exact: true }).click();
  const menu = page.getByRole("menu");
  await shoot(page, "financeiro/devedores-conta", {
    around: [
      page.getByRole("heading", { name: "Devedores" }),
      page.getByRole("button", { name: "Nova dívida" }),
      table,
      menu,
    ],
    marks: [
      { at: menu.getByRole("menuitem", { name: "Receber…" }), side: "left" },
      { at: menu.getByRole("menuitem", { name: "Acordo de pagamento…" }), side: "left" },
    ],
    sources: ["components/finance/debts/"],
  });
});

test("emitir-um-recibo: recibo de doação", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 1000 });
  await page.goto("/financeiro/comprovantes");
  await page.getByRole("button", { name: "Emitir recibo…" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await shoot(page, "financeiro/recibo-doacao", {
    around: [dialog],
    padding: 0,
    sources: ["components/finance/receipts/"],
  });
});

test("configurar-o-financeiro: árvore de rubricas", async ({ signIn }) => {
  const page = await signIn("editora");
  await page.setViewportSize({ width: 1000, height: 1100 });
  await page.goto("/financeiro/configuracoes/rubricas");
  const row = (code: string) =>
    page
      .getByRole("row")
      .filter({ has: page.getByRole("group", { name: new RegExp(`^Usos de ${code.replace(".", "\\.")} `) }) });
  await shoot(page, "financeiro/rubricas-arvore", {
    around: [
      page.getByRole("heading", { name: "Rubricas", exact: true }),
      page.getByRole("button", { name: "Nova rubrica" }),
      row("1.1"),
      row("1.7"),
    ],
    sources: ["components/finance/categories-manager.tsx"],
  });
});
