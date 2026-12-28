import { expect, test } from "@playwright/test";
import { deleteUsers, ensureUser, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";
import { pageAs } from "./support/members";

// Histórico por módulo (067): Configurações › Histórico em cada módulo; o item de controle arrastado para outra
// diretoria (066) aparece com a diretoria de origem e a de destino.
const item = uniqueName("Item histórico");
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;

// Comissão Fiscal: vê o Financeiro e as dívidas, sem os nomes de quem deve, e não revisa nem configura nada
const fiscal = `e2e.fiscal.${Date.now().toString(36)}@example.org`;
const debtor = uniqueName("Devedora histórico");

test.afterAll(async () => {
  await deleteUsers([fiscal]);
  psql(`
    delete from public.audit_events where group_id = ${group} and entity_id in (select id::text from public.associates where name = ${literal(debtor)});
    delete from public.associates where group_id = ${group} and name = ${literal(debtor)};
    delete from public.control_item_audiences where item_id in (select id from public.control_items where group_id = ${group} and name = ${literal(item)});
    delete from public.control_items where group_id = ${group} and name = ${literal(item)};
  `);
});

test("cada módulo tem a aba Histórico", async ({ page }) => {
  for (const path of [
    "/inventario/configuracoes/historico",
    "/associados/configuracoes/historico",
    "/acoes/configuracoes/historico",
    "/financeiro/configuracoes/historico",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Histórico" })).toBeVisible();
    await expect(page.getByLabel("Registro")).toBeVisible();
    await expect(page.getByRole("region", { name: "Alterações" })).toBeVisible();
  }
});

test("item de controle levado para outra diretoria aparece no histórico", async ({ page }) => {
  psql(`
    select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = ${literal(E2E_ADMIN_EMAIL)}))::text, false);
    select public.control_item_create(${group}, ${literal(item)}, 'canal', 'comunicacao', '[{"audience":"adulto"}]', null, false);
  `);
  await page.goto("/associados/configuracoes/itens");
  const row = page.getByRole("row").filter({ hasText: item });
  const handle = row.getByRole("button", { name: `Mover ${item}` });
  // último da Comunicação (última diretoria): ↑ até o topo e mais uma vez, para o fim da Financeira
  const total = Number(
    psql(`select count(*) from public.control_items where group_id = ${group} and directorate = 'comunicacao'`).trim(),
  );
  for (let i = 0; i < total; i++) {
    await expect(handle).not.toHaveAttribute("aria-disabled", "true");
    await handle.focus();
    await handle.press("ArrowUp");
  }
  await expect(handle).not.toHaveAttribute("aria-disabled", "true");
  await page.goto("/associados/configuracoes/historico?tipo=control_item");
  const entry = page.getByRole("listitem").filter({ hasText: item }).filter({ hasText: "Mudou de lugar" }).first();
  await expect(entry).toContainText("Comunicação");
  await expect(entry).toContainText("Financeira");
});

test("Comissão Fiscal lê o histórico do Financeiro sem o nome de quem deve", async ({ browser, page }) => {
  ensureUser(fiscal);
  psql(`
    insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
      select ${group}, id, 'none', 'none', 'none' from auth.users where email = ${literal(fiscal)};
    insert into public.membership_permissions(group_id, user_id, permission)
      select ${group}, u.id, p from auth.users u, unnest(array['financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'recibos:ver',
        'mensalidades:ver', 'dividas:ver', 'historico:ver']) p where u.email = ${literal(fiscal)} on conflict do nothing;
    with a as (insert into public.associates(group_id, name, branch) values (${group}, ${literal(debtor)}, 'adulto') returning id)
    insert into public.audit_events(group_id, action, entity_type, entity_id, details)
      select ${group}, 'fee.recorded', 'associate', id::text,
        '{"year":2002,"month":3,"before":null,"after":{"status":"nao_pago","note":"conversar com a família"}}' from a;`);
  const path = "/financeiro/configuracoes/historico?tipo=associate";
  await page.goto(path);
  const full = page.getByRole("listitem").filter({ hasText: debtor.toUpperCase() }).first();
  await expect(full).toContainText("conversar com a família");

  const auditor = await pageAs(browser, fiscal);
  await auditor.goto(path);
  await expect(auditor.getByRole("navigation", { name: "Configurações" }).getByRole("link")).toHaveText(["Histórico"]);
  const hidden = auditor.getByRole("listitem").filter({ hasText: "Nome oculto" }).first();
  await expect(hidden).toContainText("Registrou mensalidade");
  await expect(auditor.getByRole("region", { name: "Alterações" })).not.toContainText(debtor, { ignoreCase: true });
  expect(await auditor.content()).not.toMatch(new RegExp(`${debtor}|conversar com a família`, "i"));
  await auditor.context().close();
});
