import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Busca geral do Início: menu suspenso preso ao campo, com materiais (e associados) enquanto se digita; o teclado
// escolhe e abre o resultado.
const place = uniqueName("Armário busca");
const material = uniqueName("Bússola busca");
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const materials = `(select id from public.inventory_materials where group_id = ${group} and name = ${literal(material)})`;

test.beforeAll(() => {
  psql(`
    insert into public.inventory_locations(group_id, name, position) values (${group}, ${literal(place)}, 9999);
    insert into public.inventory_materials(group_id, name, tracking) values (${group}, ${literal(material)}, 'lot');
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition)
    select m.group_id, m.id, l.id, 2, 'bom' from public.inventory_materials m
    join public.inventory_locations l on l.group_id = m.group_id and l.name = ${literal(place)}
    where m.id in ${materials};
  `);
});

test.afterAll(() => {
  psql(`
    delete from public.inventory_lots where material_id in ${materials};
    delete from public.inventory_materials where id in ${materials};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(place)};
  `);
});

test("busca do Início: menu com o material, Enter abre o detalhe, Esc fecha", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("combobox", { name: /^Buscar/ });
  const option = page.getByRole("option", { name: new RegExp(material) });
  // digitar antes da hidratação perde o texto (campo controlado): tenta de novo até o menu aparecer
  await expect(async () => {
    await search.fill(material.slice(4));
    await expect(option).toBeVisible({ timeout: 2000 });
  }).toPass();
  await expect(option).toContainText("2 em estoque");
  await expect(search).toHaveAttribute("aria-expanded", "true");

  await search.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);

  await search.click();
  await expect(option).toBeVisible();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/inventario\/materiais\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: material })).toBeVisible();
});
