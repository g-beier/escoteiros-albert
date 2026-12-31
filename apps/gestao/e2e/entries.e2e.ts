import { expect, test } from "@playwright/test";
import { cleanupE2eGroup, literal, psql } from "./support/db";
import { E2E_ACCOUNTS } from "./support/env";
import { chooseOption, createEntry, entriesTable, entryRow, filters, search, uniqueName } from "./support/entries";

// Lançamentos do grupo E2E: criar, filtrar, editar e excluir pela interface. Cada teste usa históricos únicos
// e apaga o que criou; o afterAll só recolhe sobras de um teste interrompido.
test.afterAll(() => cleanupE2eGroup());

test("criar, filtrar, editar e excluir lançamentos", async ({ page }) => {
  const tag = uniqueName("Lanc");
  const income = `${tag} entrada`;
  const expense = `${tag} saída`;

  await test.step("criar uma entrada e uma saída", async () => {
    await createEntry(page, {
      name: income,
      direction: "entrada",
      total: "123,45",
      account: E2E_ACCOUNTS[0],
      category: "Mensalidades",
      description: "mensalidade março",
    });
    await createEntry(page, {
      name: expense,
      direction: "saida",
      total: "40,00",
      account: E2E_ACCOUNTS[1],
      category: "Telefone",
      description: "conta de celular",
    });
  });

  await test.step("buscar pelo histórico", async () => {
    await page.goto("/financeiro/lancamentos/movimentacoes");
    await search(page, tag);
    await expect(entryRow(page, income)).toBeVisible();
    await expect(entryRow(page, expense)).toBeVisible();
    await expect(entryRow(page, income)).toContainText("123,45");
    await expect(entryRow(page, expense)).toContainText(E2E_ACCOUNTS[1]);
  });

  await test.step("filtrar por conta", async () => {
    await entriesTable(page)
      .getByRole("columnheader", { name: /^Conta/ })
      .getByRole("button")
      .click();
    const panel = page.getByRole("dialog");
    await panel.getByRole("button", { name: "Limpar" }).click();
    await panel.getByRole("checkbox", { name: E2E_ACCOUNTS[0], exact: true }).click();
    await panel.getByRole("button", { name: "Aplicar" }).click();
    await expect(page).toHaveURL(/[?&]conta=/);
    await expect(entryRow(page, income)).toBeVisible();
    await expect(entryRow(page, expense)).toHaveCount(0);
  });

  await test.step("filtrar por rubrica (só despesas)", async () => {
    await filters(page).getByRole("button", { name: "Limpar filtros" }).click();
    await expect(page).not.toHaveURL(/[?&]conta=/);
    await search(page, tag);
    // a coluna Rubrica fica no Detalhamento; o filtro segue para Movimentações
    await page.goto(page.url().replace("/movimentacoes", "/detalhamento"));
    await page
      .getByRole("region", { name: "Detalhamento" })
      .getByRole("columnheader", { name: /^Rubrica/ })
      .getByRole("button")
      .click();
    const panel = page.getByRole("dialog");
    await panel.getByRole("button", { name: "Só despesas" }).click();
    await panel.getByRole("button", { name: "Aplicar" }).click();
    await expect(page).toHaveURL(/[?&]rubrica=/);
    await page.goto(page.url().replace("/detalhamento", "/movimentacoes"));
    await expect(filters(page).getByRole("button", { name: /^Rubrica: / })).toBeVisible();
    await expect(entryRow(page, expense)).toBeVisible();
    await expect(entryRow(page, income)).toHaveCount(0);
  });

  await test.step("editar pela página de detalhes", async () => {
    await page.getByRole("button", { name: "Limpar filtros" }).click();
    await expect(page).not.toHaveURL(/[?&]rubrica=/);
    await search(page, tag);
    await entryRow(page, income).getByRole("link", { name: income }).click();
    await expect(page.getByRole("heading", { name: income })).toBeVisible();
    await expect(page).toHaveTitle(`${income} · GEAS Financeiro`);
    const entryId = new URL(page.url()).pathname.split("/").at(-1)!;
    const splitIds = () => psql(`select id from public.entry_splits where entry_id = ${literal(entryId)};`);
    const before = splitIds();
    await page.getByLabel("Número do documento (opcional)").fill("Recibo 7");
    const save = page.getByRole("button", { name: "Salvar alterações" });
    await expect(save).toBeEnabled();
    await expect(save).toBeInViewport();
    await page.getByRole("checkbox", { name: "Documento do rateio arquivado" }).check();
    await page.getByLabel("Nome do lançamento", { exact: true }).fill(`${income} editada`);
    await save.click();
    await expect(page.getByText("Alterações salvas.")).toBeVisible();
    await expect(page.getByRole("heading", { name: `${income} editada` })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Número do documento (opcional)")).toHaveValue("Recibo 7");
    await expect(page.getByRole("checkbox", { name: "Documento do rateio arquivado" })).toBeChecked();
    // o rateio é o mesmo: o que está ligado a ele (mensalidade, nota) não se perde
    expect(before).not.toBe("");
    expect(splitIds()).toBe(before);
    // o histórico de alterações registra a edição
    await expect(page.getByRole("region", { name: "Histórico de alterações" })).toContainText(/edit|alter/i);
    await page.getByRole("navigation", { name: "Caminho" }).getByRole("link", { name: "Lançamentos" }).click();
    await expect(entryRow(page, `${income} editada`)).toBeVisible();
  });

  await test.step("excluir pela lista", async () => {
    await entryRow(page, expense).getByRole("button", { name: "Ações do lançamento" }).click();
    await page.getByRole("menuitem", { name: "Excluir" }).click();
    await page.getByRole("dialog", { name: "Excluir lançamento?" }).getByRole("button", { name: "Excluir" }).click();
    await expect(page.getByText("Lançamento excluído.")).toBeVisible();
    await expect(entryRow(page, expense)).toHaveCount(0);
  });

  await test.step("excluir pela página de detalhes", async () => {
    await entryRow(page, `${income} editada`).getByRole("link").first().click();
    await page.getByRole("button", { name: "Excluir lançamento" }).click();
    await page.getByRole("dialog", { name: "Excluir lançamento?" }).getByRole("button", { name: "Excluir" }).click();
    await expect(page.getByText("Lançamento excluído.")).toBeVisible();
    await expect(page).toHaveURL(/\/financeiro\/lancamentos\/movimentacoes(\?|$)/);
    await search(page, tag);
    await expect(entriesTable(page).getByRole("link", { name: new RegExp(tag) })).toHaveCount(0);
  });
});

test("o formulário não salva enquanto o rateio não confere", async ({ page }) => {
  await page.goto("/financeiro/lancamentos/novo");
  await page.getByRole("radio", { name: "Saída (despesa)" }).click();
  await page.getByLabel("Nome do lançamento").fill(uniqueName("Rascunho"));
  await page.getByLabel(/^Valor total/).fill("10,00");
  await chooseOption(page, "Conta", E2E_ACCOUNTS[0]);
  await page
    .getByRole("group", { name: "Rubrica 1" })
    .getByLabel(/^Valor/)
    .fill("4,00");
  await expect(page.getByRole("status").filter({ hasText: "Diferença" })).toContainText("6,00");
  await expect(page.getByRole("button", { name: "Salvar lançamento" })).toBeDisabled();
  await page.getByRole("button", { name: "Lançar diferença na última rubrica" }).click();
  await expect(page.getByRole("group", { name: "Rubrica 1" }).getByLabel(/^Valor/)).toHaveValue("10,00");
});

test("mostrar e ocultar colunas: por visão, guardado entre visitas", async ({ page }) => {
  const name = uniqueName("Colunas");
  await createEntry(page, {
    name,
    direction: "saida",
    total: "5,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "coluna",
  });
  await page.goto("/financeiro/lancamentos/movimentacoes");
  await search(page, name);
  const table = entriesTable(page);
  const columns = page.getByRole("button", { name: /^Colunas/ });
  const initiallyHidden = Number((await columns.innerText()).match(/(\d+) ocultas?/)?.[1] ?? 0);
  const toggle = async (label: string) => {
    await columns.click();
    await page.getByRole("menuitemcheckbox", { name: label }).click();
    await page.keyboard.press("Escape");
  };
  await expect(table.getByRole("columnheader", { name: /Forma pgto/ })).toBeVisible();
  await toggle("Forma pgto");
  await expect(table.getByRole("columnheader", { name: /Forma pgto/ })).toHaveCount(0);
  await expect(entryRow(page, name)).not.toContainText("PIX");
  const hidden = initiallyHidden + 1;
  await expect(columns).toContainText(`${hidden} ${hidden === 1 ? "oculta" : "ocultas"}`);
  await page.reload();
  await expect(table.getByRole("columnheader", { name: /Forma pgto/ })).toHaveCount(0);
  // a outra visão tem a escolha dela
  await page.goto("/financeiro/lancamentos/detalhamento");
  await expect(
    page.getByRole("region", { name: "Detalhamento" }).getByRole("columnheader", { name: /Forma pgto/ }),
  ).toBeVisible();
  await page.goto("/financeiro/lancamentos/movimentacoes");
  await search(page, name);
  await toggle("Forma pgto");
  await expect(table.getByRole("columnheader", { name: /Forma pgto/ })).toBeVisible();
  await expect(entryRow(page, name)).toContainText("PIX");
});

test("exclusão em lote: exige confirmação e marca para revisar os que falharem", async ({ page }) => {
  const tag = uniqueName("LoteDel");
  const okName = `${tag} ok`;
  const noReviewNoteName = `${tag} sem obs rev`;
  const withReviewNoteName = `${tag} com obs rev`;

  const issuePaymentReceipt = async (entryName: string) => {
    await page.goto("/financeiro/lancamentos/movimentacoes");
    await search(page, tag);
    await entryRow(page, entryName).getByRole("link", { name: entryName }).click();
    const section = page.getByRole("region", { name: "Recibos de pagamento" });
    await section.getByRole("button", { name: "Emitir recibo" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Referente a").fill("pagamento teste");
    await dialog.getByLabel("Nome completo de quem recebeu").fill("Pessoa Fictícia");
    await dialog.getByLabel("CPF ou CNPJ de quem recebeu").fill("52998224725");
    await dialog.getByRole("button", { name: "Emitir recibo" }).click();
    await expect(page.getByText("Recibo emitido.")).toBeVisible();
  };

  await createEntry(page, {
    name: okName,
    direction: "saida",
    total: "15,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "pode excluir",
  });
  await createEntry(page, {
    name: noReviewNoteName,
    direction: "saida",
    total: "25,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "recibo sem obs de revisão",
  });
  await createEntry(page, {
    name: withReviewNoteName,
    direction: "saida",
    total: "35,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "recibo com obs de revisão",
  });

  await issuePaymentReceipt(noReviewNoteName);
  await issuePaymentReceipt(withReviewNoteName);
  await page.getByRole("button", { name: "Sinalizar para revisar…" }).click();
  const flagDialog = page.getByRole("dialog");
  await flagDialog.getByLabel("Motivo").fill("Conferir comprovante");
  await flagDialog.getByRole("button", { name: "Sinalizar" }).click();
  await expect(page.getByText("Lançamento sinalizado para revisar.")).toBeVisible();

  await page.goto("/financeiro/lancamentos/movimentacoes");
  await search(page, tag);
  for (const name of [okName, noReviewNoteName, withReviewNoteName]) {
    await entryRow(page, name).getByRole("checkbox").check();
  }

  const bulkBar = page.getByRole("region", { name: "Ações em lote" });
  await bulkBar.getByRole("button", { name: "Excluir…" }).click();
  const confirmDialog = page.getByRole("dialog", { name: "Excluir 3 lançamentos?" });
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(confirmDialog).toHaveCount(0);
  await expect(entryRow(page, okName)).toBeVisible();

  await bulkBar.getByRole("button", { name: "Excluir…" }).click();
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Excluir 3 lançamentos" }).click();

  await expect(
    page.getByText(/1 lançamento excluído\. 2 não puderam ser excluídos e ficaram para revisar/),
  ).toBeVisible();
  await expect(entryRow(page, okName)).toHaveCount(0);
  await expect(entryRow(page, noReviewNoteName)).toContainText("Revisar");
  await expect(entryRow(page, withReviewNoteName)).toContainText("Revisar");

  await entryRow(page, noReviewNoteName).getByRole("link", { name: noReviewNoteName }).click();
  await expect(page.getByRole("note")).not.toContainText("Tentativa de exclusão em lote:");
  await expect(page.getByLabel("Observações (opcional)")).toHaveValue(/Tentativa de exclusão em lote:/);

  await page.goto("/financeiro/lancamentos/movimentacoes");
  await search(page, tag);
  await entryRow(page, withReviewNoteName).getByRole("link", { name: withReviewNoteName }).click();
  await expect(page.getByRole("note")).toContainText("Conferir comprovante");
  await expect(page.getByRole("note")).toContainText("Tentativa de exclusão em lote:");
  await expect(page.getByLabel("Observações (opcional)")).not.toHaveValue(/Tentativa de exclusão em lote:/);

  // Sucesso total em lote
  const allOk1 = `${tag} lote ok 1`;
  const allOk2 = `${tag} lote ok 2`;
  await createEntry(page, {
    name: allOk1,
    direction: "saida",
    total: "10,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "ok 1",
  });
  await createEntry(page, {
    name: allOk2,
    direction: "saida",
    total: "20,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "ok 2",
  });
  await page.goto("/financeiro/lancamentos/movimentacoes");
  await search(page, tag);
  // Shift+clique marca (e desmarca) a faixa entre duas linhas
  const boxes = entriesTable(page).getByRole("checkbox", { name: /^Selecionar (?!todos)/ });
  await expect(entryRow(page, allOk2)).toBeVisible();
  const last = (await boxes.count()) - 1;
  expect(last).toBeGreaterThanOrEqual(2);
  await boxes.nth(0).click();
  await boxes.nth(last).click({ modifiers: ["Shift"] });
  for (const box of await boxes.all()) await expect(box).toBeChecked();
  await boxes.nth(0).click({ modifiers: ["Shift"] });
  for (const box of await boxes.all()) await expect(box).not.toBeChecked();
  await entryRow(page, allOk1).getByRole("checkbox").check();
  await entryRow(page, allOk2).getByRole("checkbox").check();
  await bulkBar.getByRole("button", { name: "Excluir…" }).click();
  const okDialog = page.getByRole("dialog", { name: "Excluir 2 lançamentos?" });
  await okDialog.getByRole("button", { name: "Excluir 2 lançamentos" }).click();
  await expect(page.getByText("2 lançamentos excluídos.")).toBeVisible();
  await expect(entryRow(page, allOk1)).toHaveCount(0);
  await expect(entryRow(page, allOk2)).toHaveCount(0);
});
