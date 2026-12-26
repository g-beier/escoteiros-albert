import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Busca geral do Início: menu suspenso preso ao campo, com associados, eventos, ações e materiais enquanto se digita; o teclado
// escolhe e abre o resultado.
const place = uniqueName("Armário busca");
const material = uniqueName("Bússola busca");
const eventTitle = uniqueName("Acampamento busca");
const taskTitle = uniqueName("Comprar lonas busca");
// o plano do ano só é criado (e apagado) se ainda não houver um
let plan = "";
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
  plan = psql(`insert into public.task_plans(group_id, year, title, starts_on)
    values (${group}, extract(year from current_date), 'E2E busca', date_trunc('year', current_date)::date)
    on conflict (group_id, year) do nothing returning id;`);
  psql(`
    with e as (
      insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on)
      select p.group_id, p.id, o.id, ${literal(eventTitle)}, current_date
      from public.task_plans p join public.task_organizers o on o.group_id = p.group_id and o.name = 'GEAS'
      where p.group_id = ${group} and p.year = extract(year from current_date)
      returning id, group_id, plan_id, title
    )
    insert into public.tasks(group_id, plan_id, event_id, kind, cadence, title, starts_on, due_on, due_kind)
    select group_id, plan_id, id, 'evento'::public.task_kind, 'mensal'::public.task_cadence, title,
      date_trunc('month', current_date)::date, null::date, 'dia' from e
    union all
    select group_id, plan_id, id, 'mes', 'unica', ${literal(taskTitle)}, null, current_date,
      'mes' from e;
  `);
});

test.afterAll(() => {
  psql(`
    delete from public.tasks where event_id in (select id from public.task_events where title = ${literal(eventTitle)});
    delete from public.task_events where title = ${literal(eventTitle)};
    ${plan ? `delete from public.task_plans where id = ${literal(plan)};` : ""}
    delete from public.inventory_lots where material_id in ${materials};
    delete from public.inventory_materials where id in ${materials};
    delete from public.inventory_locations where group_id = ${group} and name = ${literal(place)};
  `);
});

test("busca do Início: menu com o material, Enter abre o detalhe, Esc fecha", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Buscar", exact: true });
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

test("busca do Início: acha o evento uma vez só, com a data, e as ações de preparação", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Buscar", exact: true });
  const events = page.getByRole("group", { name: "Eventos" }).getByRole("option");
  await expect(async () => {
    await search.fill(eventTitle.toLowerCase());
    await expect(events).toHaveCount(1, { timeout: 2000 });
  }).toPass();
  await expect(events).toContainText(eventTitle);
  const actions = page.getByRole("group", { name: "Ações" }).getByRole("option");
  await expect(actions).toHaveCount(1);
  await expect(actions).toContainText(taskTitle);

  await actions.click();
  await expect(page).toHaveURL(/\/acoes\/[0-9a-f-]{36}$/);
  await page.goBack();
  await expect(async () => {
    await search.fill(eventTitle);
    await expect(events).toHaveCount(1, { timeout: 2000 });
  }).toPass();
  await search.press("Enter");
  await expect(page).toHaveURL(/\/acoes\/eventos\?ano=\d{4}#evento-/);
  await expect(page.getByText(eventTitle).first()).toBeVisible();
});

test("busca do Início: artigo da Central de Ajuda pelo resumo", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("combobox", { name: "Buscar", exact: true });
  const articles = page.getByRole("group", { name: "Central de Ajuda" }).getByRole("option");
  await expect(async () => {
    await search.fill("salao fora da sede");
    await expect(articles).toHaveCount(1, { timeout: 2000 });
  }).toPass();
  await expect(articles).toContainText("Como reservar um espaço da sede");
  await articles.click();
  await expect(page).toHaveURL(/\/ajuda\/acoes\/reservar-um-espaco$/);
});
