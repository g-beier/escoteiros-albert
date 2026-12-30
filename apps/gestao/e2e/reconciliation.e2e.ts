import { resolve } from "node:path";
import { expect, test } from "@playwright/test";
import { today } from "./support/dates";
import { cleanupE2eGroup } from "./support/db";
import { E2E_ACCOUNTS } from "./support/env";
import { chooseOption, createEntry, uniqueName } from "./support/entries";

// Conciliar: lista do extrato à esquerda, a linha escolhida à direita; resolveu, abre a próxima. As cinco linhas são as
// do nubank.ofx: +1.500,00 (2/10), -250,00 (5/10), -89,90 (10/10), -1.311,75 (15/10) e +3,12 (31/10).
test.beforeAll(() => cleanupE2eGroup());
test.afterAll(() => cleanupE2eGroup());

const OFX = resolve(__dirname, "../lib/finance/statement-import/__fixtures__/nubank.ofx");

test("conciliar pelo painel: aceitar, vincular, criar, ignorar, desfazer e celular", async ({ page }) => {
  const water = uniqueName("Conta de água");
  const pix = uniqueName("Pix atrasado");
  const cash = uniqueName("Lanche em dinheiro");
  const renamed = uniqueName("Pix corrigido");
  const base = { direction: "saida", account: E2E_ACCOUNTS[1], category: "Telefone", description: "teste" } as const;
  await createEntry(page, { ...base, name: water, total: "89,90", date: "2026-10-10" });
  await createEntry(page, { ...base, name: pix, total: "250,00", date: "2026-10-06" });
  await createEntry(page, { ...base, name: cash, total: "45,00", date: "2026-10-26" });

  await page.goto("/financeiro/extrato/importar");
  await chooseOption(page, "Conta", E2E_ACCOUNTS[1]);
  await page.getByLabel("Arquivo do extrato").setInputFiles(OFX);
  await page.getByRole("button", { name: /^Importar \d+ linhas$/ }).click();
  await expect(page).toHaveURL(/\/financeiro\/extrato\?/);

  const statement = page.getByRole("region", { name: "Extrato", exact: true });
  const row = (amount: RegExp) => statement.getByRole("button", { name: amount });
  const pane = page.getByRole("region", { name: "Resolver" });
  const status = page.getByRole("region", { name: "Situação do período" });
  await expect(status).toContainText("5 linhas para resolver");
  await expect(page.getByRole("navigation", { name: "Meses" }).getByRole("link", { name: /out/ })).toContainText(
    "5 pendentes",
  );
  await expect(row(/89,90/)).toContainText(`Sugestão: ${water}`);
  await expect(row(/250,00/)).toContainText(`Sugestão: ${pix} (1 dia depois)`);

  await test.step("aceitar as do mesmo dia e desfazer pelo aviso", async () => {
    await page.getByRole("button", { name: "Aceitar as do mesmo dia (1)" }).click();
    await expect(status).toContainText("4 linhas para resolver");
    await expect(row(/89,90/)).toHaveCount(0);
    await page.getByRole("button", { name: "Desfazer" }).click();
    await expect(status).toContainText("5 linhas para resolver");
  });

  await test.step("vincular o par sugerido abre a próxima linha, com o foco no painel", async () => {
    await row(/250,00/).click();
    await expect(pane.getByRole("checkbox", { name: `Selecionar lançamento ${pix}` })).toBeChecked();
    await expect(pane).toContainText("As somas conferem");
    // a data passa a ser a do banco; o nome, quem concilia escolhe
    const outcome = pane.getByRole("list", { name: "Como fica o lançamento" });
    await expect(outcome).toContainText("06/10/2026 passa a 05/10/2026, a do banco");
    await expect(outcome.getByRole("radio", { name: /^No Gestão/ })).toBeChecked();
    await outcome.getByRole("radio", { name: "Outro" }).click();
    await pane.getByRole("button", { name: "Vincular", exact: true }).click();
    await expect(outcome.getByRole("alert")).toContainText("Escreva o nome");
    await outcome.getByLabel("Outro nome").fill(renamed);
    await pane.getByRole("button", { name: "Vincular", exact: true }).click();
    await expect(status).toContainText("4 linhas para resolver");
    await expect(row(/89,90/)).toHaveAttribute("aria-pressed", "true");
    await expect(pane.getByRole("heading", { level: 2 })).toBeFocused();
  });

  await test.step("a linha resolvida mostra o que era antes, e desfazer devolve", async () => {
    await page.getByRole("button", { name: /^Resolvidas/ }).click();
    await row(/250,00/).click();
    const linked = page.getByRole("region", { name: "Linha do extrato" });
    await expect(linked.getByRole("link", { name: renamed })).toBeVisible();
    await expect(linked).toContainText(`Antes de conciliar: nome “${pix}”, data 06/10/2026. Desfazer devolve.`);
    await linked.getByRole("button", { name: "Desfazer vínculo" }).click();
    await page.getByRole("button", { name: /^Pendentes/ }).click();
    await expect(row(/250,00/)).toContainText(`Sugestão: ${pix} (1 dia depois)`);
    await row(/250,00/).click();
    await pane.getByRole("button", { name: "Vincular", exact: true }).click();
    await expect(status).toContainText("4 linhas para resolver");
    await expect(row(/89,90/)).toHaveAttribute("aria-pressed", "true");
  });

  await test.step("soma diferente não vincula; recusar o par tira a sugestão", async () => {
    await pane.getByRole("searchbox", { name: "Buscar lançamento" }).fill("lanche");
    await pane.getByRole("checkbox", { name: `Selecionar lançamento ${cash}` }).click();
    await expect(pane).toContainText("diferença de");
    await expect(pane.getByRole("button", { name: "Vincular", exact: true })).toBeDisabled();
    await pane.getByRole("button", { name: "Não é este" }).click();
    await expect(row(/89,90/)).toContainText("Sem lançamento");
  });

  await test.step("criar sem sair da tela", async () => {
    await row(/1\.311,75/).click();
    // com o prefixo E2E, para a limpeza apagar mesmo se o teste parar no meio
    await expect(pane.getByLabel("Nome do lançamento")).toHaveValue(/LOJA DE CAMPING/);
    await pane.getByLabel("Nome do lançamento").fill(uniqueName("Loja de camping"));
    await pane.getByRole("combobox", { name: "Rubrica" }).fill("Telefone");
    await page
      .getByRole("option", { name: /Telefone/ })
      .first()
      .click();
    await pane.getByRole("button", { name: "Criar lançamento", exact: true }).last().click();
    await expect(page.getByText("1 lançamento criado e conciliado.", { exact: true })).toBeVisible();
    await expect(status).toContainText("3 linhas para resolver");
  });

  await test.step("ignorar e reabrir", async () => {
    await row(/3,12/).click();
    await pane.getByRole("button", { name: "Ignorar", exact: true }).first().click();
    await pane.getByRole("button", { name: "Ignorar", exact: true }).last().click();
    await expect(status).toContainText("2 linhas para resolver");
    await page.getByRole("button", { name: /^Resolvidas/ }).click();
    await expect(page).toHaveURL(/mostrar=resolvidas/);
    await row(/3,12/).click();
    await page.getByRole("button", { name: "Reabrir" }).click();
    await expect(status).toContainText("3 linhas para resolver");
    await page.getByRole("button", { name: /^Pendentes/ }).click();
  });

  await test.step("várias marcadas valem juntas", async () => {
    const all = statement.getByRole("checkbox", { name: "Marcar todas as pendentes" });
    const boxes = statement.getByRole("checkbox", { name: /^Selecionar linha do extrato/ });
    // a caixa de todas fica na coluna das caixas das linhas
    expect((await all.boundingBox())!.x).toBeCloseTo((await boxes.first().boundingBox())!.x, 0);
    // o modo escolhido continua ao marcar mais uma
    await boxes.nth(0).click();
    await expect(all).toHaveAttribute("aria-checked", "mixed");
    await pane.getByRole("button", { name: "Ignorar", exact: true }).first().click();
    await boxes.nth(1).click();
    await expect(pane.getByLabel("Motivo")).toBeVisible();
    await boxes.nth(1).click();
    await boxes.nth(0).click();
    // Shift+clique: pela caixa marca e desmarca a faixa; pelo corpo da linha, a partir da última clicada
    const chosen = statement.getByRole("checkbox", { name: /^Selecionar linha do extrato/, checked: true });
    await boxes.nth(0).click();
    await boxes.nth(2).click({ modifiers: ["Shift"] });
    await expect(chosen).toHaveCount(3);
    await boxes.nth(0).click({ modifiers: ["Shift"] });
    await expect(chosen).toHaveCount(0);
    await row(/3,12/).click();
    await row(/1\.500,00/).click({ modifiers: ["Shift"] });
    await expect(chosen).toHaveCount(3);
    await all.click();
    await expect(chosen).toHaveCount(0);
    await all.click();
    await expect(pane.getByRole("heading", { name: "3 linhas marcadas" })).toBeVisible();
    // nenhum lançamento tem a soma: já abre em criar
    await pane.getByRole("button", { name: "Conferir e criar 3 lançamentos" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
    await all.click();
    await expect(all).not.toBeChecked();
  });

  await test.step("lançamento que não passa pelo banco sai das sobras", async () => {
    const left = page.getByRole("group").filter({ hasText: "Lançamentos sem linha no extrato" });
    await left
      .getByRole("listitem")
      .filter({ hasText: cash })
      .getByRole("button", { name: "Não passa pelo banco" })
      .click();
    await expect(left.getByText(cash)).toHaveCount(0);
  });

  await test.step("no celular, o painel troca de lugar com a lista", async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.reload();
    await expect(pane).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Meses" }).getByRole("link", { name: /out/ })).toBeInViewport({
      ratio: 0.9,
    });
    await row(/1\.500,00/).click();
    await expect(pane.getByRole("heading", { level: 2 })).toBeFocused();
    await expect(row(/1\.500,00/)).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Voltar à lista" }).click();
    await expect(row(/1\.500,00/)).toBeVisible();
  });
});

test("o endereço antigo leva ao Extrato, e o período não oferece o futuro", async ({ page }) => {
  await page.goto("/financeiro/extrato/conciliar?de=2026-10-01&ate=2026-10-31");
  await expect(page).toHaveURL(/\/financeiro\/extrato\?de=2026-10-01&ate=2026-10-31$/);

  const todayDate = today();
  await page.goto(`/financeiro/extrato?de=${todayDate}&ate=${todayDate}`);
  await page.getByRole("button", { name: /^Período da conciliação/ }).click();
  const picker = page.getByRole("dialog");
  await expect(picker.getByRole("button", { name: "Próximo ano" })).toBeDisabled();
  // os meses que faltam no ano ficam apagados; o atual abre
  const month = Number(todayDate.slice(5, 7));
  await expect(picker.getByRole("button", { name: /ainda não chegou$/ })).toHaveCount(12 - month);
  await expect(picker.getByRole("link")).toHaveCount(month);

  const next = new Date(`${todayDate}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  await expect(picker.getByLabel("Até")).toHaveAttribute("max", todayDate);
  await picker.getByLabel("Até").fill(next.toISOString().slice(0, 10));
  await expect(picker.getByRole("alert")).toContainText("Escolha datas até");
  await expect(picker.getByRole("button", { name: "Ver este período" })).toBeDisabled();

  // endereço com um mês que ainda não chegou: abre um período com extrato, não uma tela vazia
  await page.goto("/financeiro/extrato?de=2099-05-01&ate=2099-05-31");
  await expect(page.getByRole("navigation", { name: "Meses" })).not.toContainText("2099");
});
