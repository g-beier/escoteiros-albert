import { expect, test } from "@playwright/test";
import { openCalendar } from "./support/calendar";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Calendário: a régua dos meses se arrasta, e um evento cancelado volta pelo cartão dele.
const year = 2094;
const title = uniqueName("Vigília cancelada");
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const clean = () => psql(`delete from public.task_plans where group_id = ${group} and year = ${year};`);

test.beforeAll(() => {
  clean();
  psql(`
    insert into public.task_plans(group_id, year, title, starts_on, status)
      values (${group}, ${year}, 'E2E calendário', '${year}-01-01', 'aprovado');
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, outcome)
      select p.group_id, p.id, o.id, ${literal(title)}, '${year}-01-16', 'cancelado'
      from public.task_plans p join public.task_organizers o on o.group_id = p.group_id and o.name = 'GEAS'
      where p.group_id = ${group} and p.year = ${year};`);
});
test.afterAll(clean);

test("arrastar o trecho à vista anda pelo ano", async ({ page }) => {
  await openCalendar(page, `ano=${year}`);
  const scroller = page.locator("[data-page-scroller]");
  const view = page.getByRole("scrollbar", { name: "Trecho do ano à vista" });
  const scrolled = () => scroller.evaluate((element) => element.scrollLeft);
  await expect(view).toHaveAttribute("aria-valuetext", new RegExp(`novembro.*${year - 1}`, "i"));
  const box = (await view.boundingBox())!;
  const y = box.y + box.height / 2;

  await page.mouse.move(box.x + 20, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 320, y, { steps: 5 });
  await page.mouse.up();
  // o trecho acompanha o ponteiro
  await expect.poll(async () => Math.round((await view.boundingBox())!.x - box.x)).toBeGreaterThan(295);
  expect((await view.boundingBox())!.x - box.x).toBeLessThan(305);
  const dragged = await scrolled();
  await page.mouse.move(box.x + 500, y);
  expect(await scrolled()).toBe(dragged);

  await view.press("Home");
  expect(await scrolled()).toBe(0);
  await view.press("End");
  await expect(view).toHaveAttribute("aria-valuetext", /(outubro|novembro|dezembro)/i);
});

test("desfaz o cancelamento de um evento pelo cartão", async ({ page }) => {
  await openCalendar(page, `ano=${year}`);
  const event = page.getByRole("button", { name: new RegExp(`^${title}`) });
  await event.click();
  await page.getByRole("button", { name: "Desfazer o cancelamento" }).click();
  await expect(page.getByText("Evento de volta ao calendário.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Desfazer o cancelamento" })).toHaveCount(0);
  await event.click();
  await expect(page.getByRole("button", { name: "Editar", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Desfazer o cancelamento" })).toHaveCount(0);
  expect(psql(`select coalesce(outcome, '-') from public.task_events where title = ${literal(title)};`).trim()).toBe(
    "-",
  );
});
