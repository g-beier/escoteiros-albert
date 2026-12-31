import { expect, test } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Fim do ano: decidir o que ficou em aberto, encerrar, ver o balanço e trazer o resto para o ano seguinte.
test("encerrar o ano com tudo decidido e trazer para o seguinte", async ({ page }) => {
  test.setTimeout(90_000);
  const group = literal(
    psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
      where u.email = ${literal(E2E_ADMIN_EMAIL)}`),
  );
  const year = 2097;
  const [carried, undone, dropped, routine, party] = [
    "Ação a levar",
    "Ação não feita",
    "Ação a cancelar",
    "Rotina do ano",
    "Festa do ano",
  ].map(uniqueName);
  const clean = `delete from public.task_plans where group_id = ${group} and year in (${year}, ${year + 1});`;
  psql(`${clean}
    insert into public.task_plans(group_id, year, title, starts_on, status) values
      (${group}, ${year}, 'E2E fim', '${year}-01-01', 'aprovado'), (${group}, ${year + 1}, 'E2E começo', '${year + 1}-01-01', 'rascunho');
    insert into public.group_plan_indicators(plan_id, group_id, code, area, text)
      select p.id, p.group_id, i.code, i.area, i.text from public.task_plans p
        join public.group_indicators i on i.group_id = p.group_id and i.code = '002' where p.group_id = ${group} and p.year = ${year};
    insert into public.tasks(group_id, plan_id, kind, cadence, title, due_kind, due_on)
      select p.group_id, p.id, 'mes', 'unica', t, 'mes', '${year}-03-31' from public.task_plans p,
        unnest(array[${[carried, undone, dropped].map((t) => literal(t!)).join(", ")}]) t
      where p.group_id = ${group} and p.year = ${year};
    insert into public.task_origins(task_id, group_id, indicator_code)
      select id, group_id, '002' from public.tasks where group_id = ${group} and title in (${literal(carried!)}, ${literal(undone!)});
    insert into public.tasks(group_id, plan_id, kind, cadence, title, months)
      select group_id, id, 'continua', 'continua', ${literal(routine!)}, '{3}' from public.task_plans where group_id = ${group} and year = ${year};
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on)
      select p.group_id, p.id, o.id, ${literal(party!)}, '${year}-05-11' from public.task_plans p
        join public.task_organizers o on o.group_id = p.group_id and o.name = 'GEAS' where p.group_id = ${group} and p.year = ${year};`);
  const row = (title: string) => page.getByRole("listitem").filter({ hasText: title });
  const decide = async (title: string, action: string, confirm = action) => {
    await page.getByRole("checkbox", { name: title }).click();
    await page.getByRole("button", { name: action, exact: true }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: confirm, exact: true }).click();
    await expect(row(title)).toHaveCount(0);
  };
  try {
    await page.goto(`/acoes/plano-de-grupo?plano=${year}`);
    await page
      .getByRole("button", { name: /Mais ações|Ações do plano/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Encerrar o ano…" }).click();
    await expect(page.getByRole("heading", { name: `Encerrar ${year}` })).toBeVisible();
    await expect(row(routine!)).toContainText("Falta mar");

    await decide(carried!, `Levar para ${year + 1}`);
    await decide(undone!, "Dar por não feitas");
    await decide(dropped!, "Cancelar ações");
    await decide(routine!, "Dar por não feitas");

    await page.getByRole("button", { name: "Encerrar o ano" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Encerrar o ano" }).click();
    await expect(page).toHaveURL(new RegExp(`balanco\\?plano=${year}`));
    await expect(page.getByText("4 ações: 3 não feitas · 1 cancelada")).toBeVisible();
    await expect(page.getByRole("region", { name: "Ações do indicador 002" })).toContainText("2 não feitas");

    // o ano novo: o que já foi não vem de novo; o resto se escolhe
    await page.goto(`/acoes/plano-de-grupo/trazer?plano=${year + 1}`);
    await expect(row(carried!)).toContainText(`Já está em ${year + 1}`);
    await expect(page.getByRole("checkbox", { name: carried! })).toBeDisabled();
    await page.getByRole("checkbox", { name: routine! }).click();
    await page.getByRole("checkbox", { name: party! }).click();
    // 2º sábado de maio, a definir até alguém mexer na data
    const date = page.getByLabel(`Data de ${party} em ${year + 1}`);
    await expect(date).toHaveValue(`${year + 1}-05-10`);
    await expect(page.getByRole("checkbox", { name: "Data a definir" })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Para revisar" })).toBeChecked();
    await date.fill(`${year + 1}-05-17`);
    await page.getByRole("button", { name: `Trazer para ${year + 1}` }).click();
    await expect(row(party!)).toContainText(`Já está em ${year + 1}`);
    expect(
      psql(`select string_agg(title || ' ' || starts_on, '') from public.task_events
        where group_id = ${group} and continues_id is not null and starts_on > '${year + 1}-01-01'`),
    ).toBe(`${party} ${year + 1}-05-17`);

    // o evento trazido entra para revisar; quem revisa aceita e pode sinalizar de novo, pelo menu
    await page.goto(`/acoes/eventos?ano=${year + 1}`);
    const event = page.getByRole("row", { name: new RegExp(party!) });
    const flag = event.getByText("Para revisar", { exact: true });
    const choose = async (item: string) => {
      await event.getByRole("button", { name: `Mais ações de ${party}` }).click();
      await page.getByRole("menuitem", { name: item, exact: true }).click();
    };
    await expect(flag).toBeVisible();
    await choose("Marcar como revisado");
    await expect(flag).toHaveCount(0);
    await choose("Sinalizar para revisar");
    await expect(flag).toBeVisible();
    // editar já marca como revisado, a menos que se desligue a caixinha
    for (const keep of [true, false]) {
      await choose("Editar evento…");
      const dialog = page.getByRole("dialog", { name: "Editar evento" });
      const reviewed = dialog.getByRole("checkbox", { name: "Marcar como revisado" });
      await expect(reviewed).toBeChecked();
      if (keep) await reviewed.click();
      await dialog.getByRole("button", { name: "Salvar alterações" }).click();
      await expect(dialog).toHaveCount(0);
      await expect(flag).toHaveCount(keep ? 1 : 0);
    }
  } finally {
    psql(clean);
  }
});
