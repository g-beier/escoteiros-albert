import { expect, test } from "@playwright/test";
import { psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Unificar materiais repetidos (inventory_merge_materials) e cor da divisão (folha de conferência). Dados criados e
// apagados direto no banco; o administrador E2E é Editor do Inventário.
test.describe.configure({ mode: "serial" });

const division = uniqueName("Depósito");
const keep = uniqueName("Lona");
const dup = `${keep} repetida`;
const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const materialId = (name: string) =>
  psql(`select id from public.inventory_materials where group_id = ${group} and name = ${literal(name)};`);

test.beforeAll(() => {
  psql(`
    insert into public.inventory_locations(group_id, name) values (${group}, ${literal(division)});
    insert into public.inventory_materials(group_id, name, tracking) values (${group}, ${literal(keep)}, 'unit'), (${group}, ${literal(dup)}, 'unit');
    insert into public.inventory_units(group_id, material_id, location_id, condition)
      select ${group}, m.id, l.id, 'bom' from public.inventory_materials m, public.inventory_locations l
      where m.group_id = ${group} and m.name in (${literal(keep)}, ${literal(dup)}) and l.group_id = ${group} and l.name = ${literal(division)};
  `);
});

test.afterAll(() => {
  const materials = `(select id from public.inventory_materials where group_id = ${group} and name in (${literal(keep)}, ${literal(dup)}))`;
  psql(`
    delete from public.inventory_movements where material_id in ${materials};
    delete from public.inventory_units where material_id in ${materials};
    delete from public.inventory_materials where id in ${materials};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(division)};
  `);
});

test("nome repetido oferece unificar; as peças passam para o material que fica", async ({ page }) => {
  const keepId = materialId(keep);
  await page.goto(`/inventario/materiais/${materialId(dup)}/editar`);
  await page.getByLabel("Nome").fill(keep.toUpperCase());
  await page.getByRole("button", { name: "Salvar material" }).click();
  await expect(page.getByText(`Já existe o material “${keep}”.`)).toBeVisible();
  await page.getByRole("button", { name: `Unificar em “${keep}”` }).click();
  const confirm = page
    .getByRole("alertdialog")
    .or(page.getByRole("dialog").filter({ hasText: "Não dá para desfazer" }));
  await confirm.getByRole("button", { name: "Unificar" }).click();
  await expect(page).toHaveURL(new RegExp(`/inventario/materiais/${keepId}`));
  await expect(page.getByText(`“${dup}” unificado neste material.`)).toBeVisible();
  expect(psql(`select count(*) from public.inventory_units where material_id = ${literal(keepId)};`)).toBe("2");
  expect(materialId(dup)).toBe("");
  await expect(page.getByText(`Material unificado: “${dup}” passou para este`)).toBeVisible();
});

test("cor da divisão: escolhida no diálogo, aparece na lista", async ({ page }) => {
  await page.goto("/inventario/configuracoes/divisoes");
  await page.getByRole("button", { name: `Mais ações de ${division}` }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("label[title=Verde]").click();
  await dialog.getByRole("button", { name: "Salvar divisão" }).click();
  await expect(page.getByText("Divisão salva.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Cor Verde" })).toBeVisible();
  expect(
    psql(`select color from public.inventory_locations where group_id = ${group} and name = ${literal(division)};`),
  ).toBe("verde");
});

test("ações em lote: unificar os materiais marcados no que fica", async ({ page }) => {
  const a = uniqueName("Corda");
  const b = `${a} azul`;
  psql(`
    insert into public.inventory_materials(group_id, name, tracking) values (${group}, ${literal(a)}, 'lot'), (${group}, ${literal(b)}, 'lot');
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition)
      select ${group}, m.id, l.id, 2, 'bom' from public.inventory_materials m, public.inventory_locations l
      where m.group_id = ${group} and m.name in (${literal(a)}, ${literal(b)}) and l.group_id = ${group} and l.name = ${literal(division)};
  `);
  try {
    await page.goto(`/inventario/materiais?q=${encodeURIComponent(a)}`);
    await page.getByRole("checkbox", { name: `Selecionar ${a} em` }).check();
    await page.getByRole("checkbox", { name: `Selecionar ${b} em` }).check();
    const bar = page.getByRole("region", { name: "Ações com os materiais selecionados" });
    await bar.getByRole("button", { name: "Unificar…" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: `${a} por quantidade`, exact: true }).check();
    await dialog.getByRole("button", { name: `Unificar em “${a}”` }).click();
    await expect(page.getByText("1 material unificado.")).toBeVisible();
    expect(materialId(b)).toBe("");
    expect(psql(`select count(*) from public.inventory_lots where material_id = ${literal(materialId(a))};`)).toBe("2");
  } finally {
    const ids = `(select id from public.inventory_materials where group_id = ${group} and name in (${literal(a)}, ${literal(b)}))`;
    psql(`
      delete from public.inventory_movements where material_id in ${ids};
      delete from public.inventory_lots where material_id in ${ids};
      delete from public.inventory_materials where id in ${ids};
    `);
  }
});
