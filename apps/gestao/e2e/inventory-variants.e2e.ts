import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Lojinha do material (inventory_save_variants): ordem das variações (P, M, G) e um preço para todas, num diálogo só.
// Divisão, material e lotes criados direto no banco (nomes únicos) e apagados no fim; o administrador E2E é Editor.
test.describe.configure({ mode: "serial" });

const place = uniqueName("Prateleira da loja");
const shirt = uniqueName("Camiseta do grupo");
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const material = `(select id from public.inventory_materials where group_id = ${group} and name = ${literal(shirt)})`;

test.beforeAll(() => {
  psql(`
    insert into public.inventory_locations(group_id, name, position) values (${group}, ${literal(place)}, 9999);
    insert into public.inventory_materials(group_id, name, tracking) values (${group}, ${literal(shirt)}, 'lot');
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition, variant)
    select ${group}, ${material}, l.id, v.q, 'novo', v.name
    from public.inventory_locations l, (values ('M', 4), ('G', 3), ('P', 5)) v(name, q)
    where l.group_id = ${group} and l.name = ${literal(place)};
  `);
});

test.afterAll(() => {
  psql(`
    delete from public.inventory_movements where material_id = ${material};
    delete from public.inventory_lots where material_id = ${material};
    delete from public.inventory_materials where id = ${material};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(place)};
  `);
});

test("Lojinha do material: ordena as variações e põe todas à venda pelo mesmo preço", async ({ page }) => {
  await page.goto(`/inventario/materiais/${psql(`select ${material};`)}`);
  await page.getByRole("button", { name: "Lojinha…" }).click();
  const dialog = page.getByRole("dialog", { name: `Lojinha: ${shirt}` });
  const order = () =>
    dialog.getByRole("button", { name: /^Mover / }).evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")));
  // sem ordem gravada: pelo nome
  await expect.poll(order).toEqual(["Mover G", "Mover M", "Mover P"]);

  // pelo teclado na alça: P sobe duas vezes, depois M sobe uma
  await dialog.getByRole("button", { name: "Mover P" }).press("ArrowUp");
  await dialog.getByRole("button", { name: "Mover P" }).press("ArrowUp");
  await dialog.getByRole("button", { name: "Mover M" }).press("ArrowUp");
  await expect.poll(order).toEqual(["Mover P", "Mover M", "Mover G"]);

  await dialog.getByLabel("Mesmo preço para todas").pressSequentially("3500");
  await dialog.getByRole("button", { name: "Aplicar a todas" }).click();
  await expect(dialog.getByLabel("Preço de G")).toHaveValue("35,00");
  // G fica fora da venda
  await dialog.getByRole("checkbox", { name: "G à venda" }).click();
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Lojinha salva.")).toBeVisible();
  await expect(dialog).toBeHidden();

  expect(
    psql(
      `select string_agg(variant, ',' order by position) from public.inventory_material_variants where material_id = ${material};`,
    ),
  ).toBe("P,M,G");
  expect(
    psql(
      `select string_agg(variant || ':' || for_sale || ':' || coalesce(sale_price_cents::text, '-'), ',' order by variant) from public.inventory_lots where material_id = ${material} and quantity > 0;`,
    ),
  ).toBe("G:false:-,M:true:3500,P:true:3500");

  // reabrir mostra a ordem gravada e a venda
  await page.getByRole("button", { name: "Lojinha…" }).click();
  await expect.poll(order).toEqual(["Mover P", "Mover M", "Mover G"]);
  await expect(dialog.getByRole("checkbox", { name: "M à venda" })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "G à venda" })).not.toBeChecked();
  await dialog.getByRole("button", { name: "Cancelar" }).click();
});
