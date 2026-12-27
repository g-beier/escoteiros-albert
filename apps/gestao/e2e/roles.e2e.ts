import { expect, test } from "@playwright/test";
import { deleteUsers, ensureUser, literal, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";
import { createEntry, entryRow, uniqueName } from "./support/entries";
import { pageAs } from "./support/members";

// Chefe (002, 003): sem acesso ao Financeiro nem ao Associados, Colaborador no Inventário, ligado a um associado adulto escotista
// de uma seção. Vê no Início só os jovens dessa seção (aniversários e estrelas de atividade), sem link para o cadastro,
// e os módulos sem acesso somem e devolvem para o Início. Nomes fictícios; tudo é apagado no fim.
const stamp = Date.now().toString(36);
const chief = `e2e.chefe.${stamp}@example.org`;
const contributor = `e2e.colaborador.${stamp}@example.org`;
const financeEditor = `e2e.editor.fin.${stamp}@example.org`;
const reader = `e2e.escotista.${stamp}@example.org`;
const scouter = `${E2E_PREFIX} Chefe ${stamp}`;
const scouterReader = `${E2E_PREFIX} Escotista ${stamp}`;
const youth = `${E2E_PREFIX} Jovem ${stamp}`;
const other = `${E2E_PREFIX} Outro ${stamp}`;
const youthName = youth.toLocaleUpperCase("pt-BR");
const otherName = other.toLocaleUpperCase("pt-BR");

/** SQL como o administrador E2E (as funções auditadas exigem um usuário). */
const asAdmin = (sql: string) =>
  psql(`
  begin;
  select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
    from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
  set local role authenticated;
  ${sql}
  commit;`);

const groupId = () =>
  psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );

test.beforeAll(() => {
  const gid = groupId();
  ensureUser(chief);
  psql(`insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
    select ${literal(gid)}, id, 'none', 'contributor', 'none' from auth.users where email = ${literal(chief)}
    on conflict (group_id, user_id) do update set finance_role = 'none', inventory_role = 'contributor', associates_role = 'none';`);
  ensureUser(contributor);
  psql(`insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
    select ${literal(gid)}, id, 'contributor', 'viewer', 'viewer' from auth.users where email = ${literal(contributor)}
    on conflict (group_id, user_id) do update set finance_role = 'contributor', inventory_role = 'viewer', associates_role = 'viewer';`);
  ensureUser(financeEditor);
  psql(`insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
    select ${literal(gid)}, id, 'editor', 'viewer', 'viewer' from auth.users where email = ${literal(financeEditor)}
    on conflict (group_id, user_id) do update set finance_role = 'editor', inventory_role = 'viewer', associates_role = 'viewer';`);
  ensureUser(reader);
  psql(`insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
    select ${literal(gid)}, id, 'none', 'none', 'viewer' from auth.users where email = ${literal(reader)}
    on conflict (group_id, user_id) do update set finance_role = 'none', inventory_role = 'none', associates_role = 'viewer';`);
  const chiefId = psql(`select id from auth.users where email = ${literal(chief)};`);
  const readerId = psql(`select id from auth.users where email = ${literal(reader)};`);
  // aniversário hoje: aparece em "Aniversários e promessas"; promessa há um ano e um mês (fora da janela das datas),
  // no grupo desde antes dela: a 1ª estrela venceu há 30 dias e aparece em "Estrelas de atividade a entregar"
  const promise = "(current_date - interval '1 year' - interval '30 days')::date";
  const joined = "(current_date - interval '1 year' - interval '40 days')::date";
  asAdmin(`
    select public.create_section(${literal(gid)}, 'escoteiro', ${literal(`${E2E_PREFIX} Tropa ${stamp}`)}) as tropa \\gset
    select public.create_section(${literal(gid)}, 'lobinho', ${literal(`${E2E_PREFIX} Alcateia ${stamp}`)}) as alcateia \\gset
    select public.associates_create(${literal(gid)}, ${literal(scouter)}, 'adulto', null, null, null, null, null, null) as chefe \\gset
    select public.associates_create(${literal(gid)}, ${literal(youth)}, 'escoteiro', :'tropa', null, (current_date - interval '12 years')::date, ${promise}, ${joined}, null);
    select public.associates_create(${literal(gid)}, ${literal(other)}, 'lobinho', :'alcateia', null, (current_date - interval '8 years')::date, ${promise}, ${joined}, null);
    select public.associates_add_function(:'chefe', 'escotista', null, current_date, :'tropa');
    select public.admin_link_member_associate(${literal(gid)}, ${literal(chiefId)}, :'chefe');
    select public.associates_create(${literal(gid)}, ${literal(scouterReader)}, 'adulto', null, null, null, null, null, null) as escotista \\gset
    select public.associates_add_function(:'escotista', 'escotista', null, current_date, :'tropa');
    select public.admin_link_member_associate(${literal(gid)}, ${literal(readerId)}, :'escotista');`);
});

test.afterAll(async () => {
  psql(
    `delete from public.ledger_entries where created_by in (select id from auth.users where email in (${literal(contributor)}, ${literal(financeEditor)}));`,
  );
  await deleteUsers([chief, contributor, financeEditor, reader]);
  psql(`
    delete from public.associates where name in (${[scouter, scouterReader, youth, other].map(literal).join(", ")});
    delete from public.sections where name like ${literal(`${E2E_PREFIX} % ${stamp}`)};`);
});

test("chefe vê só o Inventário e os avisos da própria seção", async ({ browser }) => {
  const page = await pageAs(browser, chief);
  const nav = page.getByRole("navigation", { name: "Módulos" });

  await test.step("Início sem Financeiro nem Associados", async () => {
    await page.getByRole("button", { name: /trocar de módulo/ }).click();
    await expect(nav.getByRole("link", { name: "Inventário" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Financeiro" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Associados" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("heading", { name: "Vencimentos de registro" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Financeiro" })).toHaveCount(0);
  });

  await test.step("aniversário só do jovem da seção do chefe, sem link para o cadastro", async () => {
    const dates = page.getByRole("region", { name: "Aniversários e promessas" });
    await expect(dates).toContainText(youthName);
    await expect(dates).not.toContainText(other, { ignoreCase: true });
    await expect(dates.getByRole("link", { name: new RegExp(youth, "i") })).toHaveCount(0);
  });

  await test.step("estrela de atividade fora de Meus avisos e limitada à seção no Grupo todo", async () => {
    const stars = page.getByRole("region", { name: "Estrelas de atividade a entregar" });
    await expect(stars).toHaveCount(0);
    await page.goto("/?avisos=grupo");
    await expect(stars).toContainText(youthName);
    await expect(stars).toContainText("1ª estrela");
    await expect(stars).not.toContainText(other, { ignoreCase: true });
    await expect(stars.getByRole("link")).toHaveCount(0);
  });

  await test.step("módulos sem acesso voltam para o Início, que explica o motivo", async () => {
    await page.goto("/financeiro/lancamentos/movimentacoes");
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(page.getByRole("alert").filter({ hasText: "Você não tem acesso ao Financeiro" })).toBeVisible();
    await page.goto("/associados");
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await expect(page.getByRole("alert").filter({ hasText: "Você não tem acesso ao Associados" })).toBeVisible();
    const report = await page.request.get("/associados/relatorios/doc-10");
    expect(report.status()).toBe(403);
  });

  await test.step("Inventário continua aberto", async () => {
    await page.goto("/inventario/materiais");
    await expect(page).toHaveURL(/\/inventario\/materiais/);
  });
  await page.context().close();
});

test("escotista com acesso ao Associados vê primeiro os avisos da própria seção", async ({ browser }) => {
  const page = await pageAs(browser, reader);
  const tabs = page.getByRole("navigation", { name: "Escopo dos avisos" });
  const dates = page.getByRole("region", { name: "Aniversários e promessas" });

  await test.step("padrão: só a seção, com link para o cadastro", async () => {
    await expect(tabs.getByRole("link", { name: "Meus avisos" })).toHaveAttribute("aria-current", "page");
    await expect(dates).toContainText(youthName);
    await expect(dates).not.toContainText(other, { ignoreCase: true });
    await expect(dates.getByRole("link", { name: new RegExp(youthName) })).toBeVisible();
  });

  await test.step("Grupo todo mostra as outras seções", async () => {
    await tabs.getByRole("link", { name: "Grupo todo" }).click();
    await expect(page).toHaveURL(/avisos=grupo/);
    await expect(dates).toContainText(youthName);
    await expect(dates).toContainText(otherName);
  });
  await page.context().close();
});

test("colaborador do Financeiro lança, mas o lançamento fica para revisar", async ({ browser }) => {
  const page = await pageAs(browser, contributor);
  const name = uniqueName("Colaborador");

  await test.step("sem Configurações nem revisão", async () => {
    await page.goto("/financeiro");
    await expect(page.getByRole("link", { name: "Novo lançamento" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Configurações" })).toHaveCount(0);
    await page.goto("/financeiro/configuracoes");
    await expect(page).toHaveURL((url) => url.pathname === "/financeiro");
  });

  await test.step("não importa nem exporta dados", async () => {
    await page.goto("/financeiro/lancamentos/movimentacoes");
    await expect(page.getByRole("link", { name: "Novo lançamento" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Exportar" })).toHaveCount(0);
    for (const path of [
      "/importar/exportar",
      "/importar/exportar/lancamentos",
      "/financeiro/exportar/realizado?ano=2026",
      "/financeiro/exportar/fluxo?de=2026-01-01&ate=2026-01-31",
    ])
      expect((await page.request.get(path)).status(), path).toBe(403);
    expect((await page.goto("/importar"))?.status()).toBe(404);
  });

  await test.step("lança e o lançamento entra para revisar", async () => {
    await createEntry(page, {
      name,
      direction: "saida",
      total: "7,00",
      account: E2E_ACCOUNTS[0],
      category: "Telefone",
      description: "e2e colaborador",
    });
    await page.goto(`/financeiro/lancamentos/movimentacoes?revisao=para_revisar&de=tudo&q=${encodeURIComponent(name)}`);
    await expect(entryRow(page, name)).toHaveCount(1);
    await entryRow(page, name).getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(/\/financeiro\/lancamentos\/[0-9a-f-]{36}/);
    await expect(page.getByRole("note")).toBeVisible();
    await expect(page.getByRole("button", { name: "Aceitar" })).toHaveCount(0);
  });
  await page.context().close();
});

test("editor do Financeiro: sem ações em lote nem importação de lançamentos; importa extratos", async ({ browser }) => {
  const page = await pageAs(browser, financeEditor);
  await page.goto("/financeiro/lancamentos/movimentacoes?de=tudo");
  await expect(page.getByRole("region", { name: "Movimentações" })).toBeVisible();
  // registro rápido no cabeçalho do módulo, como no Inventário (quem lança)
  await expect(page.getByRole("banner").getByRole("link", { name: "Registro rápido" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Selecionar/ })).toHaveCount(0);
  await createEntry(page, {
    name: uniqueName("Editor"),
    direction: "saida",
    total: "7,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "e2e editor",
  });
  await page.goto("/financeiro/lancamentos/detalhamento?de=tudo");
  await expect(page.getByRole("region", { name: "Detalhamento" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Selecionar/ }).nth(1)).toBeVisible();
  await page
    .getByRole("checkbox", { name: /^Selecionar/ })
    .nth(1)
    .click();
  const bulk = page.getByRole("region", { name: "Ações em lote" });
  await expect(bulk.getByRole("button", { name: "Documentos" })).toBeVisible();
  await expect(bulk.getByRole("button", { name: "Trocar rubrica" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Importar dados" })).toHaveCount(0);
  const response = await page.goto("/importar");
  expect(response?.status()).toBe(404);
  await page.goto("/financeiro/extrato/importar");
  await expect(page).toHaveURL(/\/financeiro\/extrato\/importar/);
  await expect(page.getByRole("heading", { name: "Extrato" })).toBeVisible();
  await page.context().close();
});
