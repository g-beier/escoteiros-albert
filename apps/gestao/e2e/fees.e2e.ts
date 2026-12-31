import { expect, test, type Page } from "@playwright/test";
import { cleanupE2eGroup, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, uniqueName } from "./support/entries";
import { FEE_SUGGESTIONS_ENABLED } from "../lib/features";

// Mensalidades › Controle (018–022): rubrica de mensalidade em Configurações, pagamento lançado com o associado
// vira sugestão, revisar e confirmar sugestões (e desfazer), marcar e limpar uma caixinha, isentar e remover a isenção.
// Usa um ano antigo (sem valor configurado: um mês por rateio) para não cruzar com outros testes.
const YEAR = 2002;
const associate = uniqueName("Mensalista");
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const cell = (page: Page, month: string) =>
  page.getByRole("button", { name: new RegExp(`^${associate}, ${month}: `, "i") });
const cellName = (month: string, status: string) => new RegExp(`^${associate}, ${month}: ${status}$`, "i");
async function searchAssociate(page: Page, month: string, status: string) {
  const search = page.getByRole("searchbox", { name: "Buscar associado" });
  await expect(async () => {
    await search.fill("");
    await search.fill(associate);
    await expect(cell(page, month)).toHaveAccessibleName(cellName(month, status), { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
}

test.beforeAll(() => {
  // definitivo: provisório não paga mensalidade e some da grade
  psql(`insert into public.associates(group_id, name, branch, registration)
    select m.group_id, ${literal(associate)}, 'escoteiro', 'definitivo' from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`);
});
test.afterAll(() => {
  cleanupE2eGroup();
  psql(`delete from public.associates where name = ${literal(associate)};`);
});

test("mensalidades: sugestão do lançamento, confirmar, marcar, limpar e isentar", async ({ page }) => {
  // Configurações › Mensalidades: a rubrica de mensalidade decide o que vira sugestão
  await page.goto("/financeiro/configuracoes/mensalidades");
  const settings = page.getByRole("region", { name: "Vencimento e rubrica da mensalidade" });
  await settings.getByRole("combobox", { name: "Rubrica de mensalidade" }).fill("Mensalidades");
  await page
    .getByRole("option", { name: /Mensalidades/ })
    .first()
    .click();
  const save = page.getByRole("button", { name: "Salvar alterações" });
  if (await save.isEnabled()) {
    await save.click();
    await expect(page.getByText("Configurações salvas.")).toBeVisible();
  }

  // pagamento de abril lançado na rubrica de mensalidade, com o associado (pelas funções auditadas)
  psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true) from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
    set local role authenticated;
    select public.create_ledger_entry(a.group_id, '${YEAR}-04-10', ${literal(uniqueName("Mensalidade abril"))},
      (select id from public.payment_methods where group_id = a.group_id and name = 'PIX'), null, false, 6000,
      jsonb_build_array(jsonb_build_object('category_id', (select category_id from public.fee_settings where group_id = a.group_id),
        'amount_cents', 6000, 'description', 'mensalidade', 'associate_id', a.id)),
      (select id from public.accounts where group_id = a.group_id and name = ${literal(E2E_ACCOUNTS[0])}))
    from public.associates a where a.name = ${literal(associate)};
    commit;
  `);

  await page.goto(`/financeiro/mensalidades/controle?ano=${YEAR}`);
  await searchAssociate(page, "abril", "pagamento a confirmar");

  // agrupar por responsável financeiro: jovem sem responsável cadastrado fica no grupo próprio, no fim
  await chooseOption(page, "Agrupar por", "Responsável");
  await expect(page.getByRole("button", { name: /^Sem responsável financeiro/ })).toBeVisible();
  await chooseOption(page, "Agrupar por", "Nada");
  await expect(page.getByRole("button", { name: /^Sem responsável financeiro/ })).toHaveCount(0);

  if (FEE_SUGGESTIONS_ENABLED) {
    // revisar antes de gravar: o diálogo mostra o pagamento e o mês; confirmar grava e o aviso oferece Desfazer
    await page.getByRole("button", { name: "Revisar sugestões (1)" }).click();
    const review = page.getByRole("dialog", { name: "Revisar sugestões" });
    await expect(review.getByRole("checkbox", { name: associate })).toBeChecked();
    await expect(review.getByRole("list", { name: "Meses que serão marcados" })).toContainText("Abr");
    await review.getByRole("button", { name: "Confirmar 1 mensalidade" }).click();
    await expect(page.getByText("1 mensalidade confirmada.")).toBeVisible();
    await expect(cell(page, "abril")).toHaveAccessibleName(cellName("abril", "pago"));
    await page.getByRole("button", { name: "Desfazer" }).click();
    await expect(page.getByText("1 mensalidade desfeita.")).toBeVisible();
    await expect(cell(page, "abril")).toHaveAccessibleName(cellName("abril", "pagamento a confirmar"));
    await page.getByRole("button", { name: "Revisar sugestões (1)" }).click();
    await review.getByRole("button", { name: "Confirmar 1 mensalidade" }).click();
    await expect(cell(page, "abril")).toHaveAccessibleName(cellName("abril", "pago"));
  } else {
    // botão em lote desligado (FEE_SUGGESTIONS_ENABLED): a sugestão se confirma na própria caixinha
    await expect(page.getByRole("button", { name: /^Revisar sugestões/ })).toHaveCount(0);
    await cell(page, "abril").click();
    await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Pago", exact: true }).click();
    await expect(page.getByText("Salvo!", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("group", { name: "Status" })).toHaveCount(0);
    await expect(cell(page, "abril")).toHaveAccessibleName(cellName("abril", "pago"));
  }

  // março: ano encerrado sem registro fica atrasado; marcar Não pago grava na hora e Limpar volta
  await expect(cell(page, "março")).toHaveAccessibleName(cellName("março", "atrasado"));
  await cell(page, "março").click();
  await page.getByRole("group", { name: "Status" }).getByRole("button", { name: "Não pago" }).click();
  await expect(page.getByText("Salvo!", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(cell(page, "março")).toHaveAccessibleName(cellName("março", "não pago"));
  await page.reload();
  await searchAssociate(page, "março", "não pago");
  await cell(page, "março").click();
  await page.getByRole("button", { name: "Limpar" }).click();
  await expect(cell(page, "março")).toHaveAccessibleName(cellName("março", "atrasado"));

  // com o valor do ano, o em aberto diz que já atrasou (o ano está encerrado)
  const group = `(select group_id from public.associates where name = ${literal(associate)})`;
  psql(`insert into public.fee_year_settings(group_id, year, monthly_cents) values (${group}, ${YEAR}, 6000);`);
  await page.reload();
  await searchAssociate(page, "março", "atrasado");
  await expect(page.getByRole("row", { name: new RegExp(associate, "i") })).toContainText(/540,00\s*atrasado/);
  psql(`delete from public.fee_year_settings where group_id = ${group} and year = ${YEAR};`);
  await page.reload();
  await searchAssociate(page, "março", "atrasado");

  // isentar tira da grade (só aparece com os ocultos); remover a isenção traz de volta
  // menu da linha: "Ver associado" abre o cadastro no Associados
  await page.getByRole("button", { name: new RegExp(`^Ações de ${associate}$`, "i") }).click();
  await expect(page.getByRole("menuitem", { name: "Ver associado" })).toHaveAttribute(
    "href",
    /^\/associados\/[0-9a-f-]{36}$/,
  );
  await page.getByRole("menuitem", { name: `Isentar em ${YEAR}…` }).click();
  await page.getByRole("dialog").getByLabel("Motivo").fill("Bolsa");
  await page.getByRole("dialog").getByRole("button", { name: "Isentar" }).click();
  await expect(page.getByText("Isenção registrada.")).toBeVisible();
  await expect(cell(page, "abril")).toHaveCount(0);
  await page.getByRole("button", { name: /^Mostrar ocultos/ }).click();
  await expect(page.getByRole("rowheader", { name: new RegExp(associate, "i") })).toContainText("isento: Bolsa");
  await page.getByRole("button", { name: new RegExp(`^Ações de ${associate}$`, "i") }).click();
  await page.getByRole("menuitem", { name: `Remover isenção de ${YEAR}` }).click();
  await expect(page.getByText("Isenção removida.")).toBeVisible();
  await expect(page.getByRole("rowheader", { name: new RegExp(associate, "i") })).not.toContainText("isento");
});
