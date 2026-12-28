import { expect, test, type Page } from "@playwright/test";
import { deleteUsers, ensureUser, literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";
import { pageAs } from "./support/members";

// Inventário por permissão (docs/permissoes.md, etapa 6): só ver, só movimentar, só preços da Lojinha, só configurar e
// quem revisa com o histórico. Nenhuma pessoa tem nível em módulo algum. Tudo é apagado no fim.
const stamp = Date.now().toString(36);
const email = (who: string) => `e2e.inv.${who}.${stamp}@example.org`;
const [see, move, sell, configure, review] = ["ver", "movimentar", "precos", "configurar", "revisar"].map(email);
const material = `${E2E_PREFIX} Lenço ${stamp}`;
const place = `${E2E_PREFIX} Sala ${stamp}`;
const PEOPLE: Record<string, string[]> = {
  [see]: ["inventario:ver"],
  [move]: ["inventario:ver", "inventario:movimentar"],
  [sell]: ["inventario:ver", "lojinha:definir-precos"],
  [configure]: ["inventario:ver", "inventario:configurar"],
  [review]: ["inventario:ver", "inventario:revisar-movimentacoes", "historico:ver"],
};
let id = "";

test.beforeAll(() => {
  const gid = psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );
  for (const [person, permissions] of Object.entries(PEOPLE)) {
    ensureUser(person);
    psql(`
      insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
        select ${literal(gid)}, id, 'none', 'none', 'none' from auth.users where email = ${literal(person)};
      insert into public.membership_permissions(group_id, user_id, permission)
        select ${literal(gid)}, u.id, p from auth.users u, unnest(array[${permissions.map(literal).join(", ")}]) p
        where u.email = ${literal(person)} on conflict do nothing;`);
  }
  id = psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true) is null
      from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
    set local role authenticated;
    select public.inventory_save_location(${literal(gid)}, null, null, ${literal(place)}, null) is null;
    select public.inventory_save_material(${literal(gid)}, null, null, ${literal(material)}, 'lot', false, null, null) is null;
    select public.inventory_add_lot(m.id, l.id, 10, 'bom', null, null, null, 'compra', null, null, null, 'M') is null
      from public.inventory_materials m, public.inventory_locations l
      where m.name = ${literal(material)} and l.name = ${literal(place)};
    select id from public.inventory_materials where name = ${literal(material)};
    commit;`)
    .split("\n")
    .at(-1)!
    .trim();
});

test.afterAll(async () => {
  psql(`
    delete from public.inventory_movements where material_id = ${literal(id)};
    delete from public.inventory_material_variants where material_id = ${literal(id)};
    delete from public.inventory_lots where material_id = ${literal(id)};
    delete from public.inventory_materials where id = ${literal(id)};
    delete from public.inventory_locations where name = ${literal(place)};`);
  await deleteUsers(Object.keys(PEOPLE));
});

const settings = (page: Page) => page.getByRole("link", { name: "Configurações" });
const openMaterial = (page: Page) => page.goto(`/inventario/materiais/${id}`);

test("só ver: a lista e a ficha, sem botões nem Configurações", async ({ browser }) => {
  const page = await pageAs(browser, see);
  await page.goto(`/inventario/materiais?q=${encodeURIComponent(material)}`);
  await expect(page.getByRole("link", { name: material })).toBeVisible();
  await expect(page.getByRole("link", { name: "Novo material" })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(settings(page)).toHaveCount(0);
  await openMaterial(page);
  await expect(page.getByRole("heading", { name: material })).toBeVisible();
  await expect(page.getByRole("button", { name: /Dar baixa|Adicionar lote|Lojinha/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Editar material" })).toHaveCount(0);
  expect((await page.goto("/inventario/configuracoes/divisoes"))?.status()).toBe(404);
  expect((await page.goto("/inventario/configuracoes/historico"))?.status()).toBe(404);
});

test("só movimentar: dá baixa, sem mudar o cadastro nem o preço", async ({ browser }) => {
  const page = await pageAs(browser, move);
  await openMaterial(page);
  await expect(page.getByText("fica para outra pessoa revisar")).toBeVisible();
  await expect(page.getByRole("button", { name: "Adicionar lote" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Dar baixa/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Lojinha…" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Editar material" })).toHaveCount(0);
  await page.goto("/inventario/materiais/novo");
  await expect(page).toHaveURL(/\/inventario\/materiais$/);
  await page.goto("/rapido");
  await expect(page.getByText("Retirada ou consumo de material")).toBeVisible();
  await expect(page.getByRole("link", { name: /Material novo/ })).toHaveCount(0);
});

test("só preços: põe a variação à venda, sem ordenar nem dar baixa", async ({ browser }) => {
  const page = await pageAs(browser, sell);
  await openMaterial(page);
  await expect(page.getByRole("button", { name: /Dar baixa|Adicionar lote/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Lojinha…" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox", { name: "M à venda" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Mover|Arrastar/ })).toHaveCount(0);
  await dialog.getByRole("checkbox", { name: "M à venda" }).click();
  await dialog.getByLabel("Preço de M").fill("25,00");
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Lojinha salva.")).toBeVisible();
  expect(
    psql(`select sale_price_cents from public.inventory_lots where material_id = ${literal(id)} and for_sale;`),
  ).toBe("2500");
});

test("só configurar: divisões e famílias, sem histórico nem movimentar", async ({ browser }) => {
  const page = await pageAs(browser, configure);
  await page.goto("/inventario/configuracoes");
  await expect(page).toHaveURL(/\/configuracoes\/divisoes$/);
  await expect(page.getByRole("navigation", { name: "Configurações" }).getByRole("link")).toHaveText([
    "Divisões",
    "Famílias",
  ]);
  await openMaterial(page);
  await expect(page.getByRole("button", { name: "Lojinha…" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Dar baixa|Adicionar lote/ })).toHaveCount(0);
});

test("revisar com histórico: a única aba é o Histórico; desfazer não aparece sem movimentar", async ({ browser }) => {
  const page = await pageAs(browser, review);
  await page.goto("/inventario/configuracoes");
  await expect(page).toHaveURL(/\/configuracoes\/historico$/);
  await expect(page.getByRole("navigation", { name: "Configurações" }).getByRole("link")).toHaveText(["Histórico"]);
  await page.goto("/inventario/movimentacoes");
  await expect(page.getByRole("heading", { name: "Movimentações" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Desfazer" })).toHaveCount(0);
});
