import { expect, test, type Page } from "@playwright/test";
import { ensureUser, literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";
import { pageAs } from "./support/members";

// Reserva de espaços (/espacos): dois escotistas sem papel nas Ações disputam um sábado; o administrador confirma o pedido.
// Seções, adultos, acessos e reservas próprios, apagados no fim.
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const people = ["lobo", "tropa"].map((key) => ({
  email: `e2e.espacos.${key}@example.org`,
  name: `${E2E_PREFIX} espacos ${key} ${stamp}`,
  section: `Seção ${key} ${stamp}`,
}));
const [lobo, tropa] = people;
let gid = "";
let saturday = "";
const FORM = "https://forms.gle/e2e-salao";
let previousForm = "";

const dialog = (page: Page) => page.getByRole("dialog");
const slot = (page: Page, space: string, time: string) =>
  page.getByRole("button", { name: `Reservar ${space} às ${time}`, exact: true });
const booked = () =>
  psql(`select coalesce(s.name, 'fora') || ' ' || coalesce(to_char(b.starts_at, 'HH24:MI') || '-' || to_char(b.ends_at, 'HH24:MI'), 'dia todo')
      || ' ' || b.status from public.task_space_bookings b left join public.task_spaces s on s.id = b.space_id
    where b.group_id = ${literal(gid)} and b.booked_on = ${literal(saturday)};`)
    .split("\n")
    .filter(Boolean)
    .sort();

test.beforeAll(() => {
  gid = psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );
  // um sábado distante: nenhum outro teste reserva nele
  saturday = psql("select current_date + 97 - extract(dow from current_date)::int;");
  const salon = `group_id = ${literal(gid)} and name = 'Salão'`;
  previousForm = psql(`select coalesce(request_url, '') from public.task_spaces where ${salon};`).trim();
  psql(`update public.task_spaces set request_url = ${literal(FORM)} where ${salon};`);
  for (const { email, name, section } of people) {
    ensureUser(email);
    psql(`
      insert into public.sections(group_id, name, branch) values (${literal(gid)}, ${literal(section)}, 'lobinho');
      insert into public.associates(group_id, name, branch, joined_on) values (${literal(gid)}, ${literal(name)}, 'adulto', '2020-01-01');
      insert into public.task_areas(group_id, name, short, section_id)
        select s.group_id, s.name, left(s.name, 16), s.id from public.sections s where s.name = ${literal(section)}
          and not exists (select 1 from public.task_areas a where a.section_id = s.id);
      insert into public.associate_functions(group_id, associate_id, kind, section_id, started_on)
        select a.group_id, a.id, 'escotista', s.id, '2020-01-01' from public.associates a, public.sections s
        where a.name = ${literal(name)} and s.name = ${literal(section)};
      insert into public.memberships(group_id, user_id) select ${literal(gid)}, id from auth.users where email = ${literal(email)}
        on conflict (group_id, user_id) do nothing;
      update public.memberships set associate_id = (select id from public.associates where name = ${literal(name)})
        where user_id = (select id from auth.users where email = ${literal(email)});`);
  }
});

test.afterAll(() => {
  psql(`
    update public.task_spaces set request_url = nullif(${literal(previousForm)}, '') where group_id = ${literal(gid)} and name = 'Salão';
    delete from public.task_space_bookings where group_id = ${literal(gid)} and booked_on = ${literal(saturday)};
    delete from public.memberships where user_id in (select id from auth.users where email in (${people.map((p) => literal(p.email)).join(", ")}));
    delete from public.associates where name in (${people.map((p) => literal(p.name)).join(", ")});
    delete from public.task_areas where section_id in (select id from public.sections where name in (${people.map((p) => literal(p.section)).join(", ")}));
    delete from public.sections where name in (${people.map((p) => literal(p.section)).join(", ")});`);
});

test("quem reserva primeiro fica com o horário", async ({ browser }) => {
  const first = await pageAs(browser, lobo.email);
  const second = await pageAs(browser, tropa.email);
  await first.goto("/");
  await first.getByRole("navigation", { name: "Ir para" }).getByRole("link", { name: "Reservar espaços" }).click();
  await expect(first).toHaveURL(/\/espacos$/);
  await first.goto(`/espacos?dia=${saturday}`);
  await second.goto(`/espacos?dia=${saturday}`);

  // arrastar escolhe a duração
  await slot(first, "Quadra", "14:00").hover();
  await first.mouse.down();
  await slot(first, "Quadra", "15:00").hover();
  await first.mouse.up();
  await expect(dialog(first).getByLabel("Início")).toContainText("14:00");
  await expect(dialog(first).getByLabel("Fim")).toContainText("15:30");
  await expect(dialog(first).getByLabel("Para")).toContainText(lobo.section);

  // o outro abriu o mesmo horário antes de a reserva aparecer para ele
  // (clique em cima do "+ 14:30", que some ao apertar)
  await slot(second, "Quadra", "14:30").click({ position: { x: 14, y: 18 } });
  await dialog(first).getByRole("button", { name: "Reservar" }).click();
  await expect(first.getByText("Espaço reservado.")).toBeVisible();
  await dialog(second).getByRole("button", { name: "Reservar" }).click();
  await expect(second.getByText("Esse horário já está reservado (14:00–15:30)")).toBeVisible();
  await second.keyboard.press("Escape");
  await expect(second.getByTitle(new RegExp(`^${lobo.section}, Quadra, 14:00–15:30`))).toBeVisible();
  await expect(slot(second, "Quadra", "14:30")).toHaveCount(0);
  // a de outra seção abre só para ver
  await second.getByRole("button", { name: new RegExp(`Abrir reserva: ${lobo.section}`) }).click();
  await expect(dialog(second)).toContainText("14:00–15:30");
  await expect(dialog(second).getByRole("button", { name: "Editar reserva" })).toHaveCount(0);
  expect(booked()).toEqual(["Quadra 14:00-15:30 confirmado"]);
});

test("teclado, fora da sede e pedido confirmado pelo Editor", async ({ browser, page }) => {
  const scouter = await pageAs(browser, tropa.email);
  await scouter.goto(`/espacos?dia=${saturday}`);
  await slot(scouter, "Salão", "16:00").focus();
  await scouter.keyboard.press("ArrowDown");
  await expect(slot(scouter, "Salão", "16:30")).toBeFocused();
  await scouter.keyboard.press("Enter");
  await expect(dialog(scouter).getByText("Este espaço é da Comunidade")).toBeVisible();
  await expect(dialog(scouter).getByRole("link", { name: "Abrir formulário do pedido" })).toHaveAttribute("href", FORM);
  // abre em outra aba; na volta, a reserva continua como estava
  await scouter.context().route("https://forms.gle/**", (route) => route.fulfill({ body: "formulário" }));
  const [form] = await Promise.all([
    scouter.waitForEvent("popup"),
    dialog(scouter).getByRole("link", { name: "Abrir formulário do pedido" }).click(),
  ]);
  await form.close();
  await expect(dialog(scouter).getByLabel("Início")).toContainText("16:30");
  // sem declarar que o pedido já foi feito, não reserva
  await dialog(scouter).getByRole("button", { name: "Reservar" }).click();
  await expect(dialog(scouter).getByText("Faça o pedido e marque esta caixa")).toBeVisible();
  expect(booked()).toEqual(["Quadra 14:00-15:30 confirmado"]);
  const sent = dialog(scouter).getByRole("checkbox", { name: /^Já preenchi o formulário: Salão, .*16:30–17:30$/ });
  await sent.click();
  await expect(sent).toBeChecked();
  await dialog(scouter).getByRole("button", { name: "Reservar" }).click();
  await expect(scouter.getByText("Horário guardado. Falta a resposta da Comunidade.")).toBeVisible();

  await scouter.getByRole("button", { name: "Marcar seção" }).click();
  await dialog(scouter).getByLabel("Onde vai ser").fill("Parque");
  await dialog(scouter).getByRole("button", { name: "Marcar" }).click();
  await expect(scouter.getByRole("region", { name: "Fora da sede" })).toContainText("Parque");
  expect(booked()).toEqual(["Quadra 14:00-15:30 confirmado", "Salão 16:30-17:30 pedido", "fora dia todo confirmado"]);

  await page.goto(`/espacos?dia=${saturday}`);
  await page.getByRole("button", { name: new RegExp(`Abrir reserva: ${tropa.section}, Salão`) }).click();
  await expect(dialog(page)).toContainText("Aguardando confirmação");
  await dialog(page).getByRole("button", { name: "Confirmar reserva" }).click();
  await expect(page.getByText("Reserva confirmada.")).toBeVisible();
  expect(booked()).toContain("Salão 16:30-17:30 confirmado");

  // a data abre os sábados do ano; o cadastro dos espaços fica na Administração
  await page.locator("h2").getByRole("button").click();
  await expect(
    dialog(page)
      .getByRole("link", { name: /, com reservas$/ })
      .first(),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Programação" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Parque" }).first()).toContainText("Salão");
});

test("editar muda o horário; cancelar libera, e dá para desfazer", async ({ browser }) => {
  const page = await pageAs(browser, lobo.email);
  await page.goto(`/espacos?dia=${saturday}`);
  await page.getByRole("button", { name: new RegExp(`Abrir reserva: ${lobo.section}, Quadra`) }).click();
  await dialog(page).getByRole("button", { name: "Editar reserva" }).click();
  await dialog(page).getByLabel("Início").click();
  await page.getByRole("option", { name: "17:00", exact: true }).click();
  await expect(dialog(page).getByLabel("Fim")).toContainText("18:30");
  await dialog(page).getByRole("button", { name: "Salvar" }).click();
  await expect(slot(page, "Quadra", "14:00")).toBeVisible();
  expect(booked()).toContain("Quadra 17:00-18:30 confirmado");

  await page.getByRole("button", { name: new RegExp(`Abrir reserva: ${lobo.section}, Quadra`) }).click();
  await dialog(page).getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(page.getByText("Reserva cancelada.")).toBeVisible();
  await expect(slot(page, "Quadra", "17:00")).toBeVisible();
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(slot(page, "Quadra", "17:00")).toHaveCount(0);
  expect(booked()).toContain("Quadra 17:00-18:30 confirmado");
});

test("os espaços são cadastrados na Administração, só pelo Editor das Ações", async ({ browser, page }) => {
  await page.goto("/espacos");
  await page.getByLabel(/: conta de /).click();
  const admin = page.getByRole("group", { name: "Administração" });
  await admin.getByRole("link", { name: "Espaços da sede" }).click();
  await expect(page).toHaveURL(/\/espacos\/configuracao$/);
  await expect(page.getByRole("heading", { name: "Espaços da sede" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Novo espaço" })).toBeVisible();
  // o endereço antigo continua valendo
  await page.goto("/acoes/configuracoes/espacos");
  await expect(page).toHaveURL(/\/espacos\/configuracao$/);
  const scouter = await pageAs(browser, lobo.email);
  expect((await scouter.goto("/espacos/configuracao"))?.status()).toBe(404);
});

test("espaço da Comunidade: até a reserva do Editor começa aguardando confirmação", async ({ page }) => {
  await page.goto(`/espacos?dia=${saturday}`);
  await slot(page, "Quadras do colégio", "13:00").click();
  const sent = dialog(page).getByRole("checkbox", { name: /^Já fiz o pedido: Quadras do colégio/ });
  await sent.click();
  // outro horário é outro pedido: a marca cai
  await dialog(page).getByLabel("Fim").click();
  await page.getByRole("option", { name: /^14:30/ }).click();
  await expect(dialog(page).getByRole("checkbox", { name: /^Já fiz o pedido.*13:00–14:30$/ })).not.toBeChecked();
  await sent.click();
  await dialog(page).getByRole("button", { name: "Reservar" }).click();
  await expect(page.getByText("Horário guardado. Falta a resposta da Comunidade.")).toBeVisible();
  expect(booked()).toContain("Quadras do colégio 13:00-14:30 pedido");
});
