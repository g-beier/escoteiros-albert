import path from "node:path";
import { expect, test } from "@playwright/test";
import { cleanupE2eGroup, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Recibos de doação (046, 048): assinatura do presidente em Configurações › Comprovantes, aviso de doação sem recibo
// (rubrica de doação), emissão na página do lançamento, PDF, cancelamento, dispensa por CNPJ (doação de empresa) e a
// lista /financeiro/comprovantes. Recibo de pagamento (062) numa despesa: emissão, número na observação, PDF e
// cancelamento. Regras de numeração e permissão: db/tests/donation_receipts.test.sql e payment_receipts.test.sql.
test.describe.configure({ mode: "serial" });

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const entryName = uniqueName("Doação");
const expenseName = uniqueName("Oficina");
let expenseId = "";
let startedAt = "";

test.beforeAll(() => {
  startedAt = psql("select now()::text;");
  const gid = literal(psql(`select ${group};`));
  const userId = psql(`select id from auth.users where email = ${literal(E2E_ADMIN_EMAIL)};`);
  const [pix, category, account, expenseCategory] = psql(`
    select (select id from public.payment_methods where group_id = ${gid} and name = 'PIX') || '|' ||
      (select id from public.categories where group_id = ${gid} and kind = 'receita' and donation and active
        order by code limit 1) || '|' ||
      (select id from public.accounts where group_id = ${gid} and name = ${literal(E2E_ACCOUNTS[0])}) || '|' ||
      (select id from public.categories where group_id = ${gid} and kind = 'despesa' and parent_id is not null
        and active order by code limit 1);`).split("|");
  psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', ${literal(userId)}, 'role', 'authenticated')::text, true) \\g /dev/null
    set local role authenticated;
    select public.create_ledger_entry(${gid}, '2026-11-28', ${literal(entryName)}, ${literal(pix)}, null, false, 15000,
      jsonb_build_array(jsonb_build_object('category_id', ${literal(category)}, 'amount_cents', 15000, 'description', 'doação')),
      ${literal(account)});
    commit;`);
  expenseId = psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', ${literal(userId)}, 'role', 'authenticated')::text, true) \\g /dev/null
    set local role authenticated;
    select public.create_ledger_entry(${gid}, '2026-11-29', ${literal(expenseName)}, ${literal(pix)}, null, false, -8000,
      jsonb_build_array(jsonb_build_object('category_id', ${literal(expenseCategory)}, 'amount_cents', -8000, 'description', 'oficina')),
      ${literal(account)}, 'Pago na hora');
    commit;`);
});

test.afterAll(() => {
  cleanupE2eGroup();
  // só as versões de assinatura deste teste (as anteriores ficam)
  psql(`delete from public.donation_signatures s where s.group_id = ${group} and s.created_at >= ${literal(startedAt)}
    and not exists (select 1 from public.donation_receipts r where r.signature_id = s.id);`);
});

test("recibo de doação: assinatura, emissão, PDF e cancelamento", async ({ page }) => {
  await test.step("assinatura do presidente em Configurações › Comprovantes", async () => {
    await page.goto("/financeiro/configuracoes/comprovantes");
    await page.getByLabel("Nome do presidente").fill("Presidente Fictício");
    await page.getByLabel("CPF do presidente").fill("111.444.777-35");
    await page
      .locator('input[name="signature"]')
      .setInputFiles(path.join(process.cwd(), "public/images/report/rosto.png"));
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Assinatura dos recibos salva.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Assinatura atual do presidente" })).toBeVisible();
  });

  await test.step("emite pelo menu do rateio de doação no Detalhamento", async () => {
    await page.goto(`/financeiro/lancamentos/detalhamento?de=tudo&q=${encodeURIComponent(entryName)}`);
    const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: entryName, exact: true }) });
    await row.getByRole("button", { name: "Ações do lançamento" }).click();
    await page.getByRole("menuitem", { name: "Emitir recibo…" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Valor")).toHaveValue("150,00");
    await dialog.getByLabel("Nome completo do doador").fill("Doadora Fictícia");
    await dialog.getByLabel("CPF ou CNPJ do doador").fill("529.982.247-24");
    await dialog.getByRole("button", { name: "Emitir recibo" }).click();
    await expect(dialog.getByText("CPF ou CNPJ inválido.")).toBeVisible();
    await dialog.getByLabel("CPF ou CNPJ do doador").fill("529.982.247-25");
    await dialog.getByRole("button", { name: "Emitir recibo" }).click();
    await expect(page.getByText("Recibo emitido.")).toBeVisible();
    await row.getByRole("button", { name: "Ações do lançamento" }).click();
    await page.getByRole("menuitem", { name: "Ver recibos" }).click();
    await expect(page).toHaveURL(/#recibos$/);
    const section = page.getByRole("region", { name: "Recibos de doação" });
    // válido não leva selo; só o cancelado
    await expect(section.getByRole("row").filter({ hasText: "Doadora Fictícia" })).not.toContainText("Cancelado");
    await expect(section.getByRole("status")).toHaveCount(0);
    // coberto o total, não há mais o que emitir
    await expect(section.getByRole("button", { name: "Emitir recibo" })).toHaveCount(0);
  });

  await test.step("PDF", async () => {
    const link = page.getByRole("link", { name: /^Abrir o recibo .* em PDF$/ });
    const response = await page.request.get((await link.getAttribute("href"))!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("application/pdf");
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  await test.step("cancela com motivo", async () => {
    const section = page.getByRole("region", { name: "Recibos de doação" });
    await section.getByRole("button", { name: /^Mais ações do recibo/ }).click();
    await page.getByRole("menuitem", { name: "Cancelar recibo…" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("teste automatizado");
    await dialog.getByRole("button", { name: "Cancelar recibo" }).click();
    await expect(page.getByText("Recibo cancelado.")).toBeVisible();
    await expect(section.getByRole("row").filter({ hasText: "Doadora Fictícia" })).toContainText("Cancelado");
    await expect(section.getByRole("button", { name: "Emitir recibo" })).toBeVisible();
    await expect(section.getByRole("status")).toContainText("Doação sem recibo");
  });

  await test.step("doação de empresa: dispensa com CNPJ", async () => {
    await page.goto("/financeiro/comprovantes");
    const row = page
      .getByRole("region", { name: "Doações sem recibo" })
      .getByRole("row")
      .filter({ hasText: entryName });
    await row.getByRole("button", { name: "Emitir recibo…" }).click();
    await expect(page.getByRole("dialog").getByLabel("Valor")).toHaveValue("150,00");
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();
    await row.getByRole("button", { name: `Ações da doação: ${entryName}` }).click();
    await page.getByRole("menuitem", { name: "Doação de empresa…" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nome da empresa").fill("Empresa Fictícia Ltda");
    await dialog.getByLabel("CNPJ").fill("11222333000181");
    await expect(dialog.getByLabel("CNPJ")).toHaveValue("11.222.333/0001-81");
    await dialog.getByRole("button", { name: "Dispensar recibo" }).click();
    await expect(page.getByText("Recibo dispensado: doação de empresa.")).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  await test.step("lista de recibos do ano", async () => {
    await page.goto("/financeiro/comprovantes?ano=2026");
    await expect(page.getByRole("row").filter({ hasText: "Doadora Fictícia" }).first()).toContainText(entryName);
    await expect(page.getByRole("region", { name: "Doações sem recibo" }).getByText(entryName)).toHaveCount(0);
  });
});

test("recibo de pagamento: emissão numa despesa, número na observação, PDF e cancelamento", async ({ page }) => {
  await page.goto(`/financeiro/lancamentos/${expenseId}`);
  const section = page.getByRole("region", { name: "Recibos de pagamento" });
  const notes = page.getByLabel("Observações (opcional)");
  let number = "";

  await test.step("emite pela página do lançamento", async () => {
    await section.getByRole("button", { name: "Emitir recibo" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Valor")).toHaveValue("80,00");
    await expect(dialog.getByLabel("Referente a")).toHaveValue(expenseName);
    await dialog.getByLabel("Referente a").fill("oficina de nós do acampamento.");
    // a frase do recibo aparece completa, sem o ponto digitado repetido
    await expect(dialog.locator("#receipt-description-preview")).toContainText(
      "a importância de R$ 80,00 (oitenta reais), referente a oficina de nós do acampamento.”",
    );
    await dialog.getByLabel("Nome completo de quem recebeu").fill("Pessoa Fictícia");
    await dialog.getByLabel("CPF ou CNPJ de quem recebeu").fill("529.982.247-25");
    await dialog.getByRole("button", { name: "Emitir recibo" }).click();
    await expect(page.getByText("Recibo emitido.")).toBeVisible();
    const row = section.getByRole("row").filter({ hasText: "Pessoa Fictícia" });
    await expect(row).not.toContainText("Cancelado");
    await expect(row).toContainText("oficina de nós do acampamento");
    number = (await row.getByRole("cell").first().textContent())!.trim();
    await expect(notes).toHaveValue(`Pago na hora\nRecibo de pagamento nº ${number}`);
    await expect(section.getByRole("button", { name: "Emitir recibo" })).toHaveCount(0);
  });

  await test.step("PDF", async () => {
    const link = section.getByRole("link", { name: /^Abrir o recibo .* em PDF$/ });
    const response = await page.request.get((await link.getAttribute("href"))!);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-disposition"]).toContain("recibo-pagamento-");
    expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  await test.step("cancela: a linha da observação fica marcada", async () => {
    await section.getByRole("button", { name: /^Mais ações do recibo/ }).click();
    await page.getByRole("menuitem", { name: "Cancelar recibo…" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Motivo").fill("teste automatizado");
    await dialog.getByRole("button", { name: "Cancelar recibo" }).click();
    await expect(page.getByText("Recibo cancelado.")).toBeVisible();
    await expect(notes).toHaveValue(`Pago na hora\nRecibo de pagamento nº ${number} (cancelado)`);
  });

  await test.step("excluído o lançamento, o id leva à página de lançamento excluído", async () => {
    await page.goto(`/financeiro/lancamentos/${expenseId}`);
    await page.getByRole("button", { name: "Excluir lançamento" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Excluir", exact: true }).click();
    await expect(page).not.toHaveURL(new RegExp(`/financeiro/lancamentos/${expenseId}$`));
    await page.goto(`/financeiro/lancamentos/${expenseId}`);
    await expect(page.getByRole("status").filter({ hasText: "foi excluído" })).toBeVisible();
    await expect(page.getByRole("row").getByText("oficina de nós do acampamento")).toBeVisible();
    await expect(page.getByRole("row").filter({ hasText: "Pessoa Fictícia" })).toContainText("Cancelado");
  });

  await test.step("lista de recibos do ano", async () => {
    await page.goto(`/financeiro/comprovantes?ano=${number.split("/")[1]}`);
    await expect(
      page
        .getByRole("region", { name: /^Recibos emitidos em / })
        .getByRole("row")
        .filter({ hasText: "Pessoa Fictícia" }),
    ).toContainText(expenseName);
  });
});

test("Comprovantes e Resumo reconhecem a nota em lote nos rateios selecionados", async ({ page }) => {
  const gid = literal(psql(`select ${group};`));
  const userId = literal(psql(`select id from auth.users where email = ${literal(E2E_ADMIN_EMAIL)};`));
  const groupName = uniqueName("Grupo de notas");
  const categoryNames = [uniqueName("Receita A"), uniqueName("Receita B")];
  const invoiceNumber = uniqueName("NF");
  const entryDate = psql("select (now() at time zone 'America/Sao_Paulo')::date;");
  const referenceYear = entryDate.slice(0, 4);
  const categories = psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', ${userId}, 'role', 'authenticated')::text, true) \\g /dev/null
    set local role authenticated;
    select string_agg(public.create_category(${gid}, root.id, names.name, null)::text, '|')
    from public.categories root
    cross join (values (${literal(categoryNames[0])}), (${literal(categoryNames[1])})) names(name)
    where root.group_id = ${gid} and root.kind = 'receita' and root.parent_id is null;
    commit;`).split("|");

  let revenueEntryIds: string[] = [];
  try {
    revenueEntryIds = psql(`
      begin;
      select set_config('request.jwt.claims', json_build_object('sub', ${userId}, 'role', 'authenticated')::text, true) \\g /dev/null
      set local role authenticated;
      select public.create_ledger_entry(${gid}, ${literal(entryDate)}, ${literal(uniqueName("Receita agrupada"))},
        (select id from public.payment_methods where group_id = ${gid} and name = 'PIX'), null, false, 10000,
        jsonb_build_array(
          jsonb_build_object('category_id', ${literal(categories[0])}, 'amount_cents', 6000, 'description', 'Receita A'),
          jsonb_build_object('category_id', ${literal(categories[1])}, 'amount_cents', 4000, 'description', 'Receita B')
        ), (select id from public.accounts where group_id = ${gid} and name = ${literal(E2E_ACCOUNTS[0])}));
      select public.create_ledger_entry(${gid}, ${literal(entryDate)}, ${literal(uniqueName("Outro recebimento"))},
        (select id from public.payment_methods where group_id = ${gid} and name = 'PIX'), null, false, 2500,
        jsonb_build_array(jsonb_build_object('category_id', ${literal(categories[0])}, 'amount_cents', 2500, 'description', 'Receita C')),
        (select id from public.accounts where group_id = ${gid} and name = ${literal(E2E_ACCOUNTS[0])}));
      commit;`)
      .split("\n")
      .filter(Boolean);

    await page.goto("/financeiro/configuracoes/comprovantes");
    await page.getByRole("button", { name: "Novo grupo" }).click();
    const setup = page.getByRole("dialog");
    await setup.getByLabel("Nome do grupo").fill(groupName);
    for (const category of categoryNames) await setup.getByRole("checkbox", { name: new RegExp(category) }).check();
    await setup.getByRole("button", { name: "Salvar grupo" }).click();
    await expect(setup).toBeHidden();

    await page.goto(`/financeiro/comprovantes?ano=${referenceYear}`);
    await expect(page.getByRole("heading", { name: "Comprovantes", exact: true })).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: groupName });
    await expect(row.getByRole("cell").nth(3)).toHaveText(/0,00/);
    await expect(row.getByRole("cell").nth(4)).toHaveText(/125,00/);
    await row.getByRole("link", { name: groupName }).click();
    const detailTable = page.getByRole("region", { name: "Detalhamento", exact: true });
    const splitA = detailTable
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: "Receita A", exact: true }) });
    const splitB = detailTable
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: "Receita B", exact: true }) });
    const splitC = detailTable
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: "Receita C", exact: true }) });
    await splitA.getByRole("checkbox", { name: /Selecionar/ }).click();
    await splitC.getByRole("checkbox", { name: /Selecionar/ }).click();
    await page
      .getByRole("region", { name: "Ações em lote" })
      .getByRole("button", { name: "Documentos", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Informar número do documento…" }).click();
    const document = page.getByRole("dialog", { name: "Documento de 2 rateios" });
    await document.getByLabel("Número do documento").fill(invoiceNumber);
    await document.getByRole("checkbox", { name: "Marcar como arquivados" }).check();
    await document.getByRole("button", { name: "Salvar documento" }).click();
    await expect(splitA.getByRole("button", { name: "Arquivado. Marcar documento como pendente" })).toBeVisible();
    await expect(splitC.getByRole("button", { name: "Arquivado. Marcar documento como pendente" })).toBeVisible();
    await expect(detailTable.getByText(invoiceNumber, { exact: true })).toHaveCount(0);
    await expect(splitB.getByRole("button", { name: /^Pendente/ })).toBeVisible();
    await page.goto(`/financeiro/lancamentos/${revenueEntryIds[0]}`);
    const docInputs = page.getByLabel("Número do documento (opcional)");
    await expect(docInputs).toHaveCount(2);
    await expect(page.getByRole("group", { name: "Rubrica 1", exact: true })).toBeVisible();
    expect(
      (await docInputs.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value))).sort(),
    ).toEqual(["", invoiceNumber]);
    await page.goto(`/financeiro/comprovantes?ano=${referenceYear}`);

    await expect(row.getByRole("cell").nth(3)).toHaveText(/85,00/);
    await expect(row.getByRole("cell").nth(4)).toHaveText(/40,00/);
    await expect(row.getByRole("button", { name: "Registrar nota emitida" })).toHaveCount(0);

    await page.goto("/financeiro");
    const accountsCard = page.getByRole("region", { name: "Contas" });
    const topStatCard = page.getByText("Saldo nas contas hoje", { exact: true }).locator("..");
    const [accountsWidth, topStatWidth] = await Promise.all([
      accountsCard.evaluate((element) => element.getBoundingClientRect().width),
      topStatCard.evaluate((element) => element.getBoundingClientRect().width),
    ]);
    expect(accountsWidth).toBeGreaterThanOrEqual(topStatWidth);
    const pendingCard = page.getByRole("region", { name: /Notas fiscais pendentes/ });
    const summaryRow = pendingCard.getByRole("link").filter({ hasText: groupName });
    await expect(summaryRow).toContainText("40,00");
    await expect(summaryRow).not.toContainText("85,00");
    await expect(summaryRow).toHaveAttribute(
      "href",
      new RegExp(`/financeiro/comprovantes\\?ano=${referenceYear}#nota-`),
    );
    await expect(pendingCard.getByRole("link", { name: "Controle" })).toHaveAttribute(
      "href",
      `/financeiro/comprovantes?ano=${referenceYear}`,
    );
  } finally {
    psql(`
      delete from public.revenue_invoice_groups where group_id = ${gid} and name = ${literal(groupName)};
      begin;
      select set_config('request.jwt.claims', json_build_object('sub', ${userId}, 'role', 'authenticated')::text, true) \\g /dev/null
      set local role authenticated;
      ${revenueEntryIds.map((id) => `select public.delete_ledger_entry(${literal(id)});`).join("\n")}
      commit;
      delete from public.categories where group_id = ${gid} and id in (${categories.map(literal).join(", ")});`);
  }
});
