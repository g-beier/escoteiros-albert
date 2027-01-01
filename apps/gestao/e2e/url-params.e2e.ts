import { expect, test } from "@playwright/test";
import { calendarReady, openCalendar } from "./support/calendar";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL } from "./support/env";
import { uniqueName } from "./support/entries";

// Parâmetros da URL: a lista de origem é lembrada na aba (sem `?voltar=`), avisos não ficam na URL e trocar o ano
// mantém os filtros. Associado criado direto no banco (nome único) e apagado no fim.
const person = uniqueName("Lembrada");
const group = `(select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)})`;
let id = "";
const debtor = uniqueName("Devedora");
const event = uniqueName("Evento recolhido");
/** Programa de Grupo criado aqui, só quando nenhum outro teste deixou um. */
let plan = "";

test.beforeAll(() => {
  id = psql(
    `insert into public.associates(group_id, name, branch) values (${group}, ${literal(person)}, 'adulto') returning id;`,
  );
  // jovem definitivo sem pagamento: mantém "Só com atrasos" habilitado
  psql(
    `insert into public.associates(group_id, name, branch, registration) values (${group}, ${literal(debtor)}, 'escoteiro', 'definitivo');`,
  );
  plan = psql(`
    insert into public.task_plans(group_id, year, title, starts_on)
    select g.id, extract(year from current_date), 'E2E parâmetros', date_trunc('year', current_date)::date
      from (select ${group} as id) g
     where not exists (select 1 from public.task_plans p where p.group_id = g.id)
    returning id;`);
  // um evento em cada um de dois órgãos: o Calendário tem linhas para recolher
  psql(`
    insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on)
    select p.group_id, p.id, o.id, ${literal(event)}, make_date(p.year, 6, 12)
      from (select * from public.task_plans where group_id = ${group} order by year desc limit 1) p,
           (select id from public.task_organizers where group_id = ${group} order by id limit 2) o;`);
});

test.afterAll(() => {
  psql(`delete from public.associates where id = ${literal(id)} or name = ${literal(debtor)};`);
  psql(`delete from public.task_events where group_id = ${group} and title = ${literal(event)};`);
  if (plan) psql(`delete from public.task_plans where id = ${literal(plan)};`);
});

test("o perfil volta para a lista de Associados com os filtros", async ({ page }) => {
  await page.goto(`/associados?situacao=todos&q=${encodeURIComponent(person)}&ordem=nome-desc`);
  const list = page.url();
  await page.getByRole("link", { name: person }).first().click();
  await expect(page).toHaveURL(new RegExp(`/associados/${id}$`));
  await page.goto(`/associados/${id}/editar`);
  const crumbs = page.getByRole("navigation", { name: /caminho|navegação estrutural|breadcrumb/i });
  await crumbs.getByRole("link", { name: "Associados", exact: true }).click();
  await expect(page).toHaveURL((url) => url.search !== "" && decodeURIComponent(url.search).includes("nome-desc"));
  expect(new URL(page.url()).searchParams.get("q")).toBe(new URL(list).searchParams.get("q"));
});

test("avisos saem da URL e não voltam ao recarregar", async ({ page }) => {
  for (const [path, clean, text] of [
    ["/associados?ramo=adulto&excluido=1", /\/associados\?ramo=adulto$/, "Cadastro excluído"],
    ["/rapido?feito=lancamento", /\/rapido$/, "Fica para revisar."],
    ["/?avisos=grupo&sem-acesso=financeiro", /\/\?avisos=grupo$/, "Você não tem acesso"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByText(text)).toBeVisible();
    await expect(page).toHaveURL(clean);
    await page.reload();
    await expect(page.getByRole("heading").first()).toBeAttached();
    await expect(page.getByText(text)).toHaveCount(0);
  }
});

test("Mensalidades: Só com atrasos fica na URL e resiste à troca de ano e à recarga", async ({ page }) => {
  await page.goto("/financeiro/mensalidades/controle?ano=2020&atrasados=1");
  const overdue = page.getByRole("button", { name: /Só com atrasos/ });
  await page.getByRole("combobox", { name: "Ano" }).click();
  await page.getByRole("option").filter({ hasNotText: "2020" }).first().click();
  await expect(page).toHaveURL(/\/controle\?atrasados=1$/);
  await expect(overdue).toHaveAttribute("aria-pressed", "true");
  // liga e desliga num ano passado: até março o ano atual não tem atraso e o botão fica desabilitado
  await page.goto("/financeiro/mensalidades/controle?ano=2020&atrasados=1");
  await overdue.click();
  await expect(page).toHaveURL(/\/controle\?ano=2020$/);
  await overdue.click();
  await expect(page).toHaveURL(/\/controle\?ano=2020&atrasados=1$/);
  await page.reload();
  await expect(overdue).toHaveAttribute("aria-pressed", "true");
});

test("/acoes/mes repassa o agrupamento por tipo", async ({ page }) => {
  await page.goto("/acoes/mes?agrupar=tipo");
  await expect(page).toHaveURL(/\/acoes\/mes\/\d{4}-\d{2}\?agrupar=tipo$/);
});

test("Calendário: recolher e ocultar a preparação ficam no aparelho, não na URL", async ({ page }) => {
  await openCalendar(page);
  const url = page.url();
  const all = page.getByRole("button", { name: "Recolher todos os órgãos" });
  await all.click();
  await page.getByRole("button", { name: "Mostrar todos os órgãos" }).waitFor();
  const preparation = page.getByRole("button", { name: "Ocultar preparação" });
  await preparation.click();
  await expect(preparation).toHaveAttribute("aria-pressed", "true");
  expect(page.url()).toBe(url);
  await page.reload();
  await calendarReady(page);
  await expect(preparation).toHaveAttribute("aria-pressed", "true");
  const region = page.getByRole("region", { name: "Calendário" });
  await expect(region.locator("[data-event-list]")).toHaveCount(0);
  // um órgão só
  const one = region.getByRole("button", { name: /^Mostrar / }).first();
  await one.click();
  await expect(region.locator("[data-event-list]")).toHaveCount(1);
  await expect(all).toBeVisible();
});

test("Acompanhamento: o agrupamento volta na próxima visita; o do link vale até escolher outro", async ({ page }) => {
  const grouping = page.getByRole("combobox", { name: "Agrupar por" });
  const choose = async (name: string) => {
    await grouping.click();
    await page.getByRole("option", { name, exact: true }).click();
    await expect(grouping).toContainText(name);
  };
  await page.goto("/acoes/mes");
  await expect(grouping).toContainText("Responsável");
  await choose("Tipo");
  await expect(page).not.toHaveURL(/agrupar=/);
  await page.goto("/acoes/mes");
  await expect(grouping).toContainText("Tipo");
  await page.goto("/acoes/mes?agrupar=responsavel");
  await expect(grouping).toContainText("Responsável");
  await choose("Tipo");
  await expect(page).not.toHaveURL(/agrupar=/);
});

test("Previsão e Mensalidades: o agrupamento volta na próxima visita", async ({ page }) => {
  const grouping = page.getByRole("combobox", { name: "Agrupar por" });
  for (const [path, name] of [
    ["/associados/formacao/previsao", "Curso"],
    ["/financeiro/mensalidades/controle", "Seção"],
  ]) {
    await page.goto(path);
    await grouping.click();
    await page.getByRole("option", { name, exact: true }).click();
    await expect(grouping).toContainText(name);
    await expect(page).not.toHaveURL(/agrupar=/);
    await page.reload();
    await expect(grouping).toContainText(name);
  }
  // seção recolhida também
  const section = page.locator("table button[aria-expanded]").first();
  await expect(section).toHaveAttribute("aria-expanded", "true");
  await section.click();
  await expect(section).toHaveAttribute("aria-expanded", "false");
  await page.reload();
  await expect(section).toHaveAttribute("aria-expanded", "false");
});
