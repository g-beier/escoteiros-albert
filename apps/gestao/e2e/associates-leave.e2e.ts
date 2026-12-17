import { expect, test, type Page } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";

// Assistente de desligamento (/associados/desligamento), como o administrador E2E: um jovem com a mãe (que sai junto)
// num item "remover no desligamento" com instrução e link; remove um acesso, deixa o outro para depois, retoma pelo
// aviso do perfil e conclui. Depois, dois de uma vez. Seção, item e pessoas próprios, apagados no fim.
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const sectionName = `${E2E_PREFIX} Alcateia desligamento ${stamp}`;
const item = `${E2E_PREFIX} Grupo desligamento ${stamp}`;
const hint = "Tirar do grupo pelo celular da secretaria";
const url = "https://chat.example.org/desligamento";
const [ana, bia, caio] = ["Ana", "Bia", "Caio"].map((first) => `${E2E_PREFIX} ${first} desligamento ${stamp}`);
const mother = `${E2E_PREFIX} Mãe desligamento ${stamp}`;
const ids: Record<string, string> = {};

const asAdmin = (sql: string) =>
  psql(`
  begin;
  select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
    from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
  set local role authenticated;
  ${sql}
  commit;`);

const statusOf = (who: string, relative = false) =>
  psql(
    `select s.status from public.control_statuses s join public.control_items i on i.id = s.item_id
      where i.name = ${literal(item)} and s.${relative ? "relative_id" : "associate_id"} = ${literal(ids[who]!)};`,
  );

test.beforeAll(() => {
  const gid = psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );
  const create = (name: string, key: string) =>
    `select public.associates_create(${literal(gid)}, ${literal(name)}, 'lobinho', :'secao', null, (current_date - interval '8 years')::date, null, (current_date - interval '1 year')::date, null) as ${key} \\gset`;
  const out = asAdmin(`
    select public.create_section(${literal(gid)}, 'lobinho', ${literal(sectionName)}) as secao \\gset
    select public.control_item_create(${literal(gid)}, ${literal(item)}, 'canal', 'comunicacao',
      '[{"audience":"jovem"},{"audience":"responsavel"}]', null, true, 'situacao', false, ${literal(hint)}, ${literal(url)}) as item \\gset
    ${create(ana, "ana")}
    ${create(bia, "bia")}
    ${create(caio, "caio")}
    select public.relatives_create(:'ana', ${literal(mother)}, 'mae', null, true, true, null) as mae \\gset
    select public.control_status_set(:'ana', :'item', 'ok', current_date, null, null);
    select public.control_status_set(:'bia', :'item', 'ok', current_date, null, null);
    select public.control_status_set(:'caio', :'item', 'convidado', current_date, null, null);
    select public.control_status_set_relative(:'mae', :'item', 'ok', current_date, null, 'grupo dos pais');
    select :'ana' || ',' || :'bia' || ',' || :'caio' || ',' || :'mae';`);
  const [a, b, c, m] = out.split("\n").filter(Boolean).at(-1)!.split(",");
  Object.assign(ids, { ana: a, bia: b, caio: c, mae: m });
});

test.afterAll(() => {
  psql(`
    delete from public.relatives where name = ${literal(mother)};
    delete from public.associates where name in (${[ana, bia, caio].map(literal).join(", ")});
    delete from public.control_items where name = ${literal(item)};
    delete from public.sections where name = ${literal(sectionName)};`);
});

const accessRow = (page: Page, person: string) =>
  page
    .getByRole("region", { name: new RegExp(`^${person}$`, "i") })
    .getByRole("listitem")
    .filter({ hasText: item });

/** Passa pelos três primeiros passos: data, Financeiro ("Ciente" quando pede) e confirmação. */
async function throughConfirm(page: Page, button: RegExp) {
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Pendências no Financeiro" })).toBeVisible();
  const aware = page.getByRole("checkbox", { name: /^Ciente/ });
  if (await aware.isVisible()) {
    await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
    await aware.check();
  }
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Confirmar o desligamento" })).toBeVisible();
  await page.getByRole("button", { name: button }).click();
}

test("um jovem e a mãe: remove um acesso, retoma pelo perfil e conclui", async ({ page }) => {
  await page.goto(`/associados/${ids.ana}`);
  await page.getByRole("link", { name: "Desligar" }).click();
  await expect(page).toHaveURL(new RegExp(`/associados/desligamento\\?id=${ids.ana}`));
  await expect(page.getByRole("heading", { name: new RegExp(`Desligar ${ana}`, "i") })).toBeVisible();
  // antes de desligar: o que vai ficar "a remover", no jovem e na mãe (que não acompanha outro jovem)
  await expect(
    page.getByRole("listitem").filter({ hasText: new RegExp(`${mother} \\(mãe de ${ana}\\)`, "i") }),
  ).toContainText(item);
  await page.getByLabel("Motivo (opcional)").fill("Mudou de cidade");

  await throughConfirm(page, /^Desligar$/);
  await expect(page.getByText("Associado desligado.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Remover acessos" })).toBeVisible();
  expect(statusOf("ana")).toBe("a_remover");
  expect(statusOf("mae", true)).toBe("a_remover");

  // instrução e link do item; marca o do jovem e deixa o da mãe para depois
  const own = accessRow(page, ana);
  await expect(own).toContainText(hint);
  await expect(own.getByRole("link", { name: /Abrir/ })).toHaveAttribute("href", url);
  await own.getByRole("button", { name: /removido$/ }).click();
  await expect(own.getByRole("button", { name: /removido$/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/1 de \d+ acessos removidos/)).toBeVisible();
  await expect.poll(() => statusOf("ana")).toBe("removido");
  await page.getByRole("button", { name: "Deixar o resto para depois" }).click();
  await expect(page.getByRole("heading", { name: "Desligamento com acessos a remover" })).toBeVisible();

  // retoma pelo aviso do perfil: abre direto na remoção
  await page.getByRole("link", { name: "Voltar ao perfil" }).click();
  await page.getByRole("link", { name: /acessos? a remover/ }).click();
  await expect(page.getByRole("heading", { name: "Remover acessos" })).toBeVisible();
  const pending = page.getByRole("button", { name: /: removido$/, pressed: false });
  while (await pending.count()) await pending.first().click();
  await expect(page.getByRole("button", { name: "Concluir" })).toBeVisible();
  await expect.poll(() => statusOf("mae", true)).toBe("removido");
  // a observação da célula continua
  expect(
    psql(`select note from public.control_statuses where relative_id = ${literal(ids.mae!)} and status = 'removido'
      and item_id = (select id from public.control_items where name = ${literal(item)});`),
  ).toBe("grupo dos pais");
  await page.getByRole("button", { name: "Concluir" }).click();
  await expect(page.getByRole("heading", { name: "Desligamento concluído" })).toBeVisible();
});

test("vários de uma vez: o mesmo assistente para os selecionados", async ({ page }) => {
  await page.goto(`/associados/desligamento?id=${ids.bia}&id=${ids.caio}`);
  await expect(page.getByRole("heading", { name: "Desligar 2 associados" })).toBeVisible();
  await throughConfirm(page, /^Desligar 2$/);
  await expect(page.getByText("2 associados desligados.")).toBeVisible();
  await expect(accessRow(page, bia)).toBeVisible();
  await expect(accessRow(page, caio)).toBeVisible();
  expect(
    psql(
      `select count(*) from public.associates where id in (${literal(ids.bia!)}, ${literal(ids.caio!)}) and not active;`,
    ),
  ).toBe("2");
});
