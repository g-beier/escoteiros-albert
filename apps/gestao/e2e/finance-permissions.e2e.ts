import { expect, test, type Page } from "@playwright/test";
import { deleteUsers, ensureUser, literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";
import { pageAs } from "./support/members";

// Financeiro por permissão (docs/permissoes.md, etapa 4): cada pessoa vê só o menu, as abas e os nomes que pode, e o
// endereço digitado à mão não abre o resto. Nenhuma tem nível em módulo algum. Nomes fictícios; tudo é apagado no fim.
const stamp = Date.now().toString(36);
const summary = `e2e.fin.resumo.${stamp}@example.org`;
const feeNames = `e2e.fin.mensalidades.nomes.${stamp}@example.org`;
const fees = `e2e.fin.mensalidades.${stamp}@example.org`;
const debts = `e2e.fin.dividas.${stamp}@example.org`;
const settings = `e2e.fin.config.${stamp}@example.org`;
const debtor = `${E2E_PREFIX} Devedor ${stamp}`;

const PEOPLE: Record<string, string[]> = {
  [summary]: ["financeiro:ver-resumo"],
  [fees]: ["mensalidades:ver"],
  [feeNames]: ["mensalidades:ver", "dividas:ver", "dividas:ver-nomes"],
  [debts]: ["dividas:ver"],
  [settings]: ["mensalidades:configurar"],
};

test.beforeAll(() => {
  const gid = psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );
  for (const [email, permissions] of Object.entries(PEOPLE)) {
    ensureUser(email);
    psql(`
      insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
        select ${literal(gid)}, id, 'none', 'none', 'none' from auth.users where email = ${literal(email)};
      insert into public.membership_permissions(group_id, user_id, permission)
        select ${literal(gid)}, u.id, p from auth.users u, unnest(array[${permissions.map(literal).join(", ")}]) p
        where u.email = ${literal(email)} on conflict do nothing;`);
  }
  psql(`
    insert into public.associates(group_id, name, branch, registration)
      values (${literal(gid)}, ${literal(debtor)}, 'escoteiro', 'definitivo') returning id \\gset
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
      from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
    set local role authenticated;
    select id as rubrica from public.categories where group_id = ${literal(gid)} and kind = 'receita' and active and code is not null
      and not sells_items and not transfer order by code desc limit 1 \\gset
    select public.create_debt_lines(${literal(gid)}, current_date, json_build_array(json_build_object('associate_id', :'id',
      'category_id', :'rubrica', 'description', ${literal(`Uniforme ${stamp}`)}, 'amount_cents', 4321, 'items', '[]'::json))::jsonb);
    commit;`);
});

test.afterAll(async () => {
  await deleteUsers(Object.keys(PEOPLE));
  psql(`
    delete from public.debts where associate_id in (select id from public.associates where name = ${literal(debtor)});
    delete from public.associates where name = ${literal(debtor)};`);
});

const sections = (page: Page) => page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link");
const refused = async (page: Page, path: string) =>
  expect((await page.goto(path))?.status(), `${path} não abre`).toBe(404);

test("só o resumo: totais sem pessoas nem lançamentos", async ({ browser }) => {
  const page = await pageAs(browser, summary);
  await page.goto("/financeiro");
  await expect(page.getByRole("heading", { name: /^Resumo de/ })).toBeVisible();
  await expect(sections(page)).toHaveText(["Resumo", "Realizado"]);
  await expect(page.getByRole("link", { name: "Configurações" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Últimos lançamentos" })).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText(debtor, { ignoreCase: true });
  await page.goto("/financeiro/lancamentos/realizado");
  await expect(page.getByRole("heading", { name: "Realizado" }).first()).toBeVisible();
  for (const path of [
    "/financeiro/lancamentos/movimentacoes",
    "/financeiro/extrato/conciliar",
    "/financeiro/mensalidades/controle",
    "/financeiro/mensalidades/devedores",
    "/financeiro/comprovantes",
    "/financeiro/configuracoes/contas",
    "/financeiro/configuracoes/historico",
  ])
    await refused(page, path);
});

test("só mensalidades: entra direto na grade, sem os nomes", async ({ browser }) => {
  const page = await pageAs(browser, fees);
  await page.goto("/financeiro");
  await expect(page).toHaveURL(/\/financeiro\/mensalidades\/controle$/);
  await expect(sections(page)).toHaveText(["Mensalidades"]);
  await expect(page.locator("main")).toContainText("mas não os nomes");
  await expect(page.getByRole("rowheader", { name: /^ASSOCIADO \d+/ }).first()).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Buscar associado" })).toHaveCount(0);
  // nem na tela nem nos dados que a página manda ao navegador
  const response = await page.goto("/financeiro/mensalidades/controle");
  expect((await response!.text()).toLowerCase()).not.toContain(debtor.toLowerCase());
  await refused(page, "/financeiro/mensalidades/devedores");
  await refused(page, "/financeiro/lancamentos/movimentacoes");
});

test("mensalidades e quem deve: a grade com os nomes", async ({ browser }) => {
  const page = await pageAs(browser, feeNames);
  await page.goto("/financeiro/mensalidades/controle");
  // a grade só desenha as linhas à vista: a busca traz a pessoa
  await page.getByRole("searchbox", { name: "Buscar associado" }).fill(debtor);
  await expect(page.locator("main")).toContainText(debtor, { ignoreCase: true });
});

test("dívidas sem nomes: vê o valor, não quem deve", async ({ browser }) => {
  const page = await pageAs(browser, debts);
  const response = await page.goto("/financeiro/mensalidades/devedores");
  await expect(sections(page)).toHaveText(["Devedores"]);
  await page
    .getByRole("button", { name: "Expandir todos" })
    .or(page.getByRole("button", { name: /^Devedor \d/ }))
    .first()
    .click();
  await expect(page.getByText(`Uniforme ${stamp}`)).toBeVisible();
  await expect(page.getByRole("button", { name: "Nova dívida" })).toHaveCount(0);
  // nem na tela nem nos dados que a página manda ao navegador
  expect((await response!.text()).toLowerCase()).not.toContain(debtor.toLowerCase());
});

test("só os valores das mensalidades: abre a aba que pode mudar", async ({ browser }) => {
  const page = await pageAs(browser, settings);
  await page.goto("/financeiro");
  await expect(page).toHaveURL(/\/financeiro\/configuracoes\/mensalidades$/);
  await expect(page.locator("main")).not.toContainText(debtor, { ignoreCase: true });
  await refused(page, "/financeiro/configuracoes/contas");
  await refused(page, "/financeiro/mensalidades/controle");
});
