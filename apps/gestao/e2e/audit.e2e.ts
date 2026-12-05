import { expect, test } from "@playwright/test";
import { psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Histórico por módulo (067): Configurações › Histórico em cada módulo; o item de controle arrastado para outra
// diretoria (066) aparece com a diretoria de origem e a de destino.
const item = uniqueName("Item histórico");
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;

test.afterAll(() => {
  psql(`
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
