import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Duplicar evento: de uma reunião em janeiro às doze do ano, conferidas antes de criar, com o acompanhamento.
test("a reunião de janeiro vira doze, uma por mês, com o acompanhamento", async ({ page }) => {
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const year = 2093;
  const title = uniqueName("Reunião de Diretoria");
  const clean = `delete from public.tasks where group_id = ${group} and plan_id in
      (select id from public.task_plans where group_id = ${group} and year = ${year});
    delete from public.task_plans where group_id = ${group} and year = ${year};`;
  psql(`${clean}
    insert into public.task_plans(group_id, year, title, starts_on, status)
      values (${group}, ${year}, 'E2E plano', '${year - 1}-11-01', 'aprovado');
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, time_text, theme)
      select ${group}, p.id, o.id, ${literal(title)}, '${year}-01-13', '20h', 'Só desta'
      from public.task_plans p, public.task_organizers o
      where p.group_id = ${group} and p.year = ${year} and o.group_id = ${group} and o.name = 'GEAS';
    insert into public.tasks(group_id, plan_id, kind, cadence, title, event_id, starts_on, pending_fields)
      select group_id, plan_id, 'evento', 'mensal', 'Pauta da reunião', id, '${year}-01-01', '{responsavel}'
      from public.task_events where group_id = ${group} and title = ${literal(title)};`);
  const rows = page.getByRole("row").filter({ hasText: title });
  const dialog = page.getByRole("dialog", { name: `Duplicar “${title}”` });
  const dates = dialog.getByLabel(/^Data da cópia \d+$/);
  try {
    await page.goto(`/acoes/eventos?ano=${year}`);
    await rows.getByRole("button", { name: `Mais ações de ${title}` }).click();
    await page.getByRole("menuitem", { name: "Duplicar evento…" }).click();

    // sugere a do mês seguinte; "Todo mês" completa o ano
    await expect(dates).toHaveCount(1);
    await dialog.getByRole("button", { name: "Todo mês até dezembro" }).click();
    await expect(dates).toHaveCount(11);
    await expect(dates.first()).toHaveValue(new RegExp(`^${year}-02-`));
    await expect(dates.last()).toHaveValue(new RegExp(`^${year}-12-`));

    // data em que ele já existe: o erro aparece na linha e nada é criado
    const february = await dates.first().inputValue();
    await dates.first().fill(`${year}-01-13`);
    await dialog.getByRole("button", { name: "Criar 11 cópias" }).click();
    await expect(dialog.getByText("Já existe este evento nesta data.")).toBeVisible();
    await dates.first().fill(february);
    await dialog.getByRole("checkbox", { name: "Data da cópia 11 a definir" }).click();
    await dialog.getByRole("button", { name: "Criar 11 cópias" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("11 cópias criadas.")).toBeVisible();
    await expect(rows).toHaveCount(12);
    await expect(rows.getByText("Só desta")).toHaveCount(1);
    await expect(rows.getByTitle("Data a definir")).toHaveCount(1);
    expect(
      psql(`select count(*) from public.tasks t join public.task_events e on e.id = t.event_id
        where e.group_id = ${group} and e.title = ${literal(title)} and t.title = 'Pauta da reunião'
          and date_trunc('month', t.starts_on) = date_trunc('month', e.starts_on);`).trim(),
    ).toBe("12");
  } finally {
    psql(clean + `delete from public.task_events where group_id = ${group} and title = ${literal(title)};`);
  }
});
