import { expect, test } from "@playwright/test";
import { currentYear } from "./support/dates";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";

// "Para revisar" e "a confirmar" nas Ações (050): num plano antigo (só deste teste), um evento do grupo que passou sem
// realização e uma marca prevista cuja data passou, ambos gravados como de Colaborador (para revisar). O Editor
// confirma o evento ("Realizado"), confirma a marca na caixa ("Aconteceu") e revisa tudo em lote.
test.describe.configure({ mode: "serial" });

const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
const year = currentYear() - 3;
const EVENT = "E2E Evento a confirmar";
const TASK = "E2E Ação planejada";

const dropPlan = () => psql(`delete from public.task_plans where group_id = ${group} and year = ${year};`);
test.beforeAll(() => {
  dropPlan();
  psql(`
    insert into public.task_plans(group_id, year, title, starts_on) values (${group}, ${year}, 'E2E plano antigo', '${year}-01-01');
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, review_status)
      select p.group_id, p.id, o.id, ${literal(EVENT)}, '${year}-06-10', 'para_revisar'
      from public.task_plans p join public.task_organizers o on o.group_id = p.group_id and not o.external and not o.commemorative
      where p.group_id = ${group} and p.year = ${year} order by o.position limit 1;
    with t as (
      insert into public.tasks(group_id, plan_id, kind, cadence, title)
      select group_id, id, 'sem_data', 'unica', ${literal(TASK)} from public.task_plans where group_id = ${group} and year = ${year}
      returning id, group_id)
    insert into public.task_checks(task_id, group_id, done_on, planned, review_status)
      select id, group_id, '${year}-06-01', true, 'para_revisar' from t;
  `);
});
test.afterAll(dropPlan);

test("Editor confirma o que passou da data e revisa em lote", async ({ page }) => {
  await page.goto(`/acoes/revisar?ano=${year}`);
  const confirm = page.getByRole("region", { name: "A confirmar" });
  await expect(confirm.getByText(EVENT)).toBeVisible();
  await expect(confirm.getByText(TASK)).toBeVisible();
  const review = page.getByRole("region", { name: "Para revisar" });
  await expect(review.getByText(EVENT)).toBeVisible();
  await expect(review.getByText(TASK)).toBeVisible();

  await confirm
    .getByRole("group", { name: `Realização de ${EVENT}` })
    .getByRole("button", { name: "Realizado" })
    .click();
  await expect(page.getByText("Evento realizado.")).toBeVisible();
  await expect(confirm.getByText(EVENT)).toHaveCount(0);

  // a marca prevista se confirma na própria caixa
  await confirm.getByRole("link", { name: "Confirmar" }).click();
  await page.getByRole("button", { name: /prevista, a confirmar se aconteceu/ }).click();
  await page.getByRole("button", { name: "Aconteceu", exact: true }).click();
  await expect(page.getByRole("button", { name: /prevista/ })).toHaveCount(0);

  await page.goto(`/acoes/revisar?ano=${year}`);
  await expect(page.getByRole("region", { name: "A confirmar" })).toHaveCount(0);
  await page.getByText("Selecionar tudo").click();
  await page.getByRole("button", { name: /Aceitar/ }).click();
  await expect(page.getByText("Nada para revisar ou confirmar.")).toBeVisible();
});

test("editar uma ação para revisar já a aceita, a menos que se desligue a caixinha", async ({ page }) => {
  const own = `group_id = ${group} and title = ${literal(TASK)}`;
  const status = () => psql(`select review_status from public.tasks where ${own};`);
  psql(`update public.tasks set review_status = 'para_revisar', pending_fields = '{responsavel}' where ${own};`);
  await page.goto(`/acoes/${psql(`select id from public.tasks where ${own};`)}`);
  for (const keep of [true, false]) {
    await page.getByRole("button", { name: `Mais ações de ${TASK}` }).click();
    await page.getByRole("menuitem", { name: "Editar…", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Editar ação" });
    const reviewed = dialog.getByRole("checkbox", { name: "Marcar como revisado" });
    await expect(reviewed).toBeChecked();
    if (keep) await reviewed.click();
    await dialog.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(dialog).toHaveCount(0);
    expect(status()).toBe(keep ? "para_revisar" : "revisado");
  }
});
