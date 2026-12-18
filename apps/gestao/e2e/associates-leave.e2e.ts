import { expect, test, type Page } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";
import { confirmLeave } from "./support/leave";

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

/** O botão "Removido" de um acesso (o nome traz o item e a pessoa). */
const toggleOf = (page: Page, person: string) =>
  page.getByRole("button", { name: new RegExp(`: ${item} de ${person}$`, "i") });

const statusDateOf = (who: string, relative = false) =>
  psql(
    `select s.status || ' ' || coalesce(s.status_date::text, 'sem data') from public.control_statuses s
      join public.control_items i on i.id = s.item_id
      where i.name = ${literal(item)} and s.${relative ? "relative_id" : "associate_id"} = ${literal(ids[who]!)};`,
  );

test("um jovem e a mãe: remove por acesso, desmarca, retoma pelo perfil e conclui", async ({ page }) => {
  await page.goto(`/associados/${ids.ana}`);
  await page.getByRole("button", { name: "Mais ações" }).click();
  await page.getByRole("menuitem", { name: "Desligar" }).click();
  await expect(page).toHaveURL(new RegExp(`/associados/desligamento\\?id=${ids.ana}`));
  await expect(page.getByRole("heading", { name: new RegExp(`Desligar ${ana}`, "i") })).toBeVisible();
  // antes de desligar: o que vai ficar "a remover", no jovem e na mãe (que não acompanha outro jovem)
  await expect(
    page.getByRole("listitem").filter({ hasText: new RegExp(`${mother} \\(mãe de ${ana}\\)`, "i") }),
  ).toContainText(item);
  await expect(page.getByText("O responsável sai junto: não acompanham outro jovem do grupo.")).toBeVisible();
  // motivo comum preenche o campo
  await page.getByRole("button", { name: "Mudou de cidade" }).click();
  await expect(page.getByLabel("Motivo (opcional)")).toHaveValue("Mudou de cidade");
  await expect(page.getByLabel("Data do desligamento")).toHaveAttribute("min", /^\d{4}-\d{2}-\d{2}$/);

  // confirmação: quem sai junto e o que vai ficar para remover
  await page.getByRole("button", { name: "Continuar" }).click();
  const finance = page.getByRole("heading", { name: "Pendências no Financeiro" });
  const confirmHeading = page.getByRole("heading", { name: "Confirmar o desligamento" });
  await expect(finance.or(confirmHeading)).toBeVisible();
  if (await finance.isVisible()) {
    await page.getByRole("checkbox", { name: /^Ciente/ }).check();
    await page.getByRole("button", { name: "Continuar" }).click();
  }
  await expect(confirmHeading).toBeFocused();
  await expect(page.getByText("Saem junto")).toBeVisible();
  await expect(page.getByText(new RegExp(`^${mother} \\(mãe de ${ana}\\)$`, "i"))).toBeVisible();
  await page.getByRole("button", { name: /^Desligar$/ }).click();
  await expect(page.getByText(/^Desligamento registrado em/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Remover acessos" })).toBeFocused();
  expect(statusOf("ana")).toBe("a_remover");
  expect(statusOf("mae", true)).toBe("a_remover");

  // por acesso (padrão com mais de uma pessoa): instrução e link do item, uma linha por pessoa
  const section = page.getByRole("region", { name: item });
  await expect(section).toContainText(hint);
  await expect(section.getByRole("link", { name: /Abrir/ })).toHaveAttribute("href", url);
  await expect(section.getByRole("button", { name: "Marcar todos removidos" })).toBeVisible();
  await toggleOf(page, ana).click();
  await expect(toggleOf(page, ana)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/1 de 2\s+acessos removidos/)).toBeVisible();
  await expect.poll(() => statusOf("ana")).toBe("removido");
  // desmarcar volta a "a remover" com a data do desligamento, não sem data
  await toggleOf(page, ana).click();
  await expect.poll(() => statusDateOf("ana")).toMatch(/^a_remover \d{4}-\d{2}-\d{2}$/);
  await toggleOf(page, ana).click();
  await expect.poll(() => statusOf("ana")).toBe("removido");

  // por pessoa: a mesma coisa agrupada por quem sai
  await page.getByRole("button", { name: "Por pessoa" }).click();
  await expect(page.getByRole("region", { name: new RegExp(`^${mother} \\(mãe de ${ana}\\)$`, "i") })).toBeVisible();

  // retoma pelo aviso do perfil, que diz de quem é o acesso que falta
  await page.getByRole("link", { name: "Voltar ao perfil" }).click();
  await page.getByRole("link", { name: "1 acesso a remover (mãe)" }).click();
  await expect(page.getByRole("heading", { name: "Remover acessos" })).toBeVisible();
  await toggleOf(page, mother).click();
  await expect(page.getByText("Todos os acessos removidos.")).toBeVisible();
  await expect.poll(() => statusOf("mae", true)).toBe("removido");
  // a observação da célula continua
  expect(
    psql(`select note from public.control_statuses where relative_id = ${literal(ids.mae!)} and status = 'removido'
      and item_id = (select id from public.control_items where name = ${literal(item)});`),
  ).toBe("grupo dos pais");
});

test("vários de uma vez, e a retomada de todos os pendentes não some ao marcar", async ({ page }) => {
  await page.goto(`/associados/desligamento?id=${ids.bia}&id=${ids.caio}`);
  await expect(page.getByRole("heading", { name: "Desligar 2 associados" })).toBeVisible();
  await confirmLeave(page, /^Desligar 2$/);
  await expect(page.getByText(/\(2 pessoas\)/)).toBeVisible();
  await expect(toggleOf(page, bia)).toBeVisible();
  await expect(toggleOf(page, caio)).toBeVisible();
  expect(
    psql(
      `select count(*) from public.associates where id in (${literal(ids.bia!)}, ${literal(ids.caio!)}) and not active;`,
    ),
  ).toBe("2");

  // ?pendentes=1 fixa quem aparece (pode haver outros desligados no banco): marcar todos não tira ninguém da tela
  await page.goto("/associados/desligamento?pendentes=1");
  await expect(page).toHaveURL(/\/associados\/desligamento\?id=/);
  const section = page.getByRole("region", { name: item });
  await section.getByRole("button", { name: "Marcar todos removidos" }).click();
  await expect(toggleOf(page, bia)).toHaveAttribute("aria-pressed", "true");
  await expect(toggleOf(page, caio)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => statusOf("caio")).toBe("removido");
  await expect(toggleOf(page, bia)).toBeVisible();
  // na próxima retomada, eles já não aparecem
  await page.goto("/associados/desligamento?pendentes=1");
  await expect(page.getByRole("heading", { name: "Desligamento", exact: true })).toBeVisible();
  await expect(toggleOf(page, bia)).toHaveCount(0);
});
