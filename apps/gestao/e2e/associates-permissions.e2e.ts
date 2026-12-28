import { expect, test, type Page } from "@playwright/test";
import { deleteUsers, ensureUser, literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";
import { pageAs } from "./support/members";

// Associados por permissão (docs/permissoes.md, etapa 5): só a lista, só a própria seção, só a formação, só o controle e
// só as seções. Nenhuma pessoa tem nível em módulo algum. Nomes fictícios; tudo é apagado no fim.
const stamp = Date.now().toString(36);
const list = `e2e.assoc.lista.${stamp}@example.org`;
const own = `e2e.assoc.secao.${stamp}@example.org`;
const training = `e2e.assoc.formacao.${stamp}@example.org`;
const control = `e2e.assoc.controle.${stamp}@example.org`;
const leaving = `e2e.assoc.desliga.${stamp}@example.org`;
const settings = `e2e.assoc.config.${stamp}@example.org`;
const name = (who: string) => `${E2E_PREFIX} ${who} ${stamp}`;
const [mine, other, chief] = [name("Jovem Meu"), name("Jovem Outro"), name("Chefe")];
const section = name("Tropa");

const PEOPLE: Record<string, string[]> = {
  [list]: ["associados:ver-lista"],
  [own]: ["associados:ver-minha-secao"],
  [training]: ["formacao:ver"],
  [control]: ["associados:ver-lista", "controle:ver"],
  [leaving]: ["associados:ver-lista", "associados:ver-fichas", "associados:movimentar"],
  [settings]: ["associados:ver-lista", "associados:configurar"],
};
const ids: Record<string, string> = {};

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
  psql(
    `insert into public.sections(group_id, branch, name) values (${literal(gid)}, 'escoteiro', ${literal(section)});`,
  );
  const add = (who: string, branch: string, birth: string, place = "null") =>
    psql(`insert into public.associates(group_id, name, branch, registration, birth_date, section_id)
      values (${literal(gid)}, ${literal(who)}, ${literal(branch)}, 'definitivo', ${literal(birth)}, ${place}) returning id;`)
      .split("\n")[0]
      .trim();
  ids.mine = add(mine, "escoteiro", "2014-05-10", `(select id from public.sections where name = ${literal(section)})`);
  ids.other = add(other, "escoteiro", "2014-06-11");
  ids.chief = add(chief, "adulto", "1980-01-02");
  psql(`
    insert into public.associate_functions(group_id, associate_id, kind, section_id, started_on)
      select ${literal(gid)}, ${literal(ids.chief)}, 'escotista', id, current_date - 30 from public.sections where name = ${literal(section)};
    update public.memberships set associate_id = ${literal(ids.chief)}
      where user_id = (select id from auth.users where email = ${literal(own)});`);
});

test.afterAll(async () => {
  await deleteUsers(Object.keys(PEOPLE));
  psql(`
    delete from public.associates where name in (${[mine, other, chief].map(literal).join(", ")});
    delete from public.sections where name = ${literal(section)};`);
});

const menu = (page: Page) => page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link");
const search = (who: string) => `/associados?q=${encodeURIComponent(who)}`;

test("só a lista: nome e seção, sem nascimento nem ficha", async ({ browser }) => {
  const page = await pageAs(browser, list);
  await page.goto(search(mine));
  await expect(menu(page)).toHaveText(["Associados"]);
  await expect(page.getByRole("link", { name: mine, exact: false })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("10/05/2014");
  await expect(page.getByRole("button", { name: "Relatórios" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Novo associado" })).toHaveCount(0);
  await page.goto(`/associados/${ids.mine}`);
  await expect(page.getByText("Você vê só os dados da lista, sem a ficha.")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("10/05/2014");
  await expect(page.getByRole("heading", { name: "Passagens" })).toHaveCount(0);
  expect((await page.goto(`/associados/${ids.mine}/vida-escoteira`))?.status()).toBe(404);
  expect((await page.goto("/associados/configuracoes/secoes"))?.status()).toBe(404);
  expect((await page.request.get("/associados/relatorios/doc-10")).status()).toBe(403);
  await page.goto("/associados/controle");
  await expect(page).toHaveURL(/\/associados$/);
});

test("só a própria seção: os jovens dela, com a ficha e sem mudar nada", async ({ browser }) => {
  const page = await pageAs(browser, own);
  await page.goto("/associados");
  await expect(menu(page)).toHaveText(["Minha seção", "Vida escoteira"]);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Minha seção");
  await expect(page.getByRole("link", { name: mine, exact: false })).toBeVisible();
  await expect(page.locator("main")).toContainText("10/05/2014");
  await expect(page.locator("main")).not.toContainText(other, { ignoreCase: true });
  await page.goto(`/associados/${ids.mine}`);
  await expect(page.locator("main")).toContainText("10/05/2014");
  await expect(page.getByRole("link", { name: "Editar" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mais ações" })).toHaveCount(0);
  expect((await page.goto(`/associados/${ids.other}`))?.status()).toBe(404);
});

test("só movimentar: o desligamento abre e diz a quem perguntar o que a pessoa não vê", async ({ browser }) => {
  const page = await pageAs(browser, leaving);
  await page.goto(`/associados/desligamento?id=${ids.mine}`);
  await expect(page.getByRole("heading", { name: /^Desligar / })).toBeVisible();
  await expect(page.locator("main")).toContainText("Você não vê o Controle de dados.");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Você não vê o Financeiro.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Confirmar o desligamento" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Desligar", exact: true })).toBeEnabled();
});

test("só a formação: abre nela, sem a lista", async ({ browser }) => {
  const page = await pageAs(browser, training);
  await page.goto("/associados");
  await expect(page).toHaveURL(/\/associados\/formacao\/adultos/);
  await expect(menu(page)).toHaveText(["Formação"]);
  await expect(page.locator("main")).not.toContainText(mine, { ignoreCase: true });
});

test("só ver o controle: a matriz abre sem edição", async ({ browser }) => {
  const page = await pageAs(browser, control);
  await page.goto(`/associados/controle?q=${encodeURIComponent(mine)}`);
  await expect(menu(page)).toHaveText(["Associados", "Controle de dados"]);
  await expect(page.locator("main")).toContainText("você pode ver, mas não alterar");
  await page.goto("/");
  await expect(page.getByRole("heading").first()).toBeVisible();
});

test("só configurar: a engrenagem abre em Seções, única aba", async ({ browser }) => {
  const page = await pageAs(browser, settings);
  await page.goto("/associados/configuracoes");
  await expect(page).toHaveURL(/\/associados\/configuracoes\/secoes$/);
  await expect(page.getByRole("navigation", { name: "Configurações" }).getByRole("link")).toHaveText([
    "Seções e equipes",
  ]);
  expect((await page.goto("/associados/configuracoes/itens"))?.status()).toBe(404);
});
