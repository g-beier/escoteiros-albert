import { expect, test, type Page } from "@playwright/test";
import { ensureUser, literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";
import { pageAs } from "./support/members";

// Previsão de presença (/presenca e /rapido/presenca): respostas pelo teclado, pelos botões e no celular. Voluntários,
// atividades e acesso próprios, apagados no fim (as respostas vão junto, em cascata).
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const VOLUNTEER = "e2e.previsao@example.org";
const names = ["Ana", "Bruno", "Carla"].map((first) => `${first} ${E2E_PREFIX} previsao ${stamp}`);
const [ana, bruno] = names;
const labels = ["UM", "DOIS", "TRES"].map((label) => `${label} ${stamp}`.toUpperCase());
let gid = "";
let year = 0;

const answers = (name: string) =>
  psql(
    `select s.label || '=' || f.mark || coalesce(':' || f.note, '') from public.attendance_adult_forecasts f
       join public.attendance_sessions s on s.id = f.session_id join public.associates a on a.id = f.associate_id
      where a.name = ${literal(name)} order by s.day;`,
  )
    .split("\n")
    .filter(Boolean);

test.beforeAll(() => {
  ensureUser(VOLUNTEER);
  gid = psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );
  // três datas seguidas no mesmo ano, mesmo no fim de dezembro
  const start =
    "(case when extract(year from current_date + 3) = extract(year from current_date) then current_date + 1 else make_date(extract(year from current_date)::int + 1, 1, 10) end)";
  year = Number(psql(`select extract(year from ${start})::int;`));
  psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
      from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
    set local role authenticated;
    ${names.map((name) => `select public.associates_create(${literal(gid)}, ${literal(name)}, 'adulto', null, null, '1985-01-01', null, '2020-01-01', null);`).join("\n")}
    ${labels.map((label, i) => `select public.attendance_session_save(${literal(gid)}, null, ${start} + ${i}, ${literal(label)});`).join("\n")}
    reset role;
    insert into public.associate_functions(group_id, associate_id, kind, title, started_on)
      select group_id, id, 'dirigente', 'Teste', '2020-01-01' from public.associates where name in (${names.map(literal).join(", ")});
    insert into public.memberships(group_id, user_id) select ${literal(gid)}, id from auth.users where email = ${literal(VOLUNTEER)}
      on conflict (group_id, user_id) do nothing;
    update public.memberships set associate_id = (select id from public.associates where name = ${literal(ana)})
      where user_id = (select id from auth.users where email = ${literal(VOLUNTEER)});
    commit;`);
});

test.afterAll(() => {
  psql(`
    delete from public.memberships where user_id = (select id from auth.users where email = ${literal(VOLUNTEER)});
    delete from public.attendance_sessions where group_id = ${literal(gid)} and label in (${labels.map(literal).join(", ")});
    delete from public.associates where name in (${names.map(literal).join(", ")});`);
});

const cell = (page: Page, first: string, label: string) =>
  page.getByRole("gridcell", { name: new RegExp(`^${first}, .* ${label}:`, "i") });

test("voluntário responde a coluna inteira pelo teclado, sem clicar nem esperar a gravação", async ({ browser }) => {
  const page = await pageAs(browser, VOLUNTEER);
  await page.goto(`/presenca?ano=${year}`);
  await expect(page.getByRole("grid")).toBeFocused();
  await expect(cell(page, "Ana", labels[0])).toHaveAttribute("aria-selected", "true");

  await page.keyboard.type("sns");
  await expect(cell(page, "Ana", labels[2])).toHaveAccessibleName(/: Vai participar/);
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible();
  expect(answers(ana)).toEqual([`${labels[0]}=sim`, `${labels[1]}=nao`, `${labels[2]}=sim`]);

  // Delete limpa; a coluna de outra pessoa não aceita resposta
  await page.keyboard.press("Delete");
  await expect(cell(page, "Ana", labels[2])).toHaveAccessibleName(/: sem resposta/);
  await cell(page, "Bruno", labels[0]).click();
  await expect(page.getByText("você responde só a sua coluna")).toBeVisible();
  await page.keyboard.press("s");
  await expect.poll(() => answers(ana)).toEqual([`${labels[0]}=sim`, `${labels[1]}=nao`]);
  expect(answers(bruno)).toEqual([]);
  await page.context().close();
});

test("Enter abre a observação, N escolhe e Ctrl+Enter salva", async ({ browser }) => {
  const page = await pageAs(browser, VOLUNTEER);
  await page.goto(`/presenca?ano=${year}`);
  // a célula ativa já vem do servidor; o foco na grade diz que a página hidratou e o teclado responde
  await expect(page.getByRole("grid")).toBeFocused();
  // abre na próxima sem resposta
  await expect(cell(page, "Ana", labels[2])).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").getByRole("button", { name: "SIM" })).toBeFocused();
  await page.keyboard.press("n");
  await expect(page.getByRole("dialog").getByRole("button", { name: "NÃO" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Tab");
  await page.keyboard.type("sem carona");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("grid")).toBeFocused();
  expect(answers(ana).at(-1)).toBe(`${labels[2]}=nao:sem carona`);
  await page.context().close();
});

test("administrador busca, desce para a grade e responde várias de uma vez", async ({ page }) => {
  await page.goto(`/presenca?ano=${year}`);
  await page.getByRole("searchbox", { name: "Buscar voluntário" }).fill(bruno);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("grid")).toBeFocused();
  await cell(page, "Bruno", labels[0]).click();
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Shift+ArrowDown");
  await page
    .getByRole("group", { name: /Resposta para 3 células/ })
    .getByRole("button", { name: "SIM" })
    .click();
  await expect(page.getByText("Salvo", { exact: true })).toBeVisible();
  expect(answers(bruno)).toEqual(labels.map((label) => `${label}=sim`));
});

test("celular: um toque responde, outro na mesma resposta limpa", async ({ browser }) => {
  const page = await pageAs(browser, VOLUNTEER);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/rapido/presenca?ano=${year}`);
  const row = page.getByRole("listitem").filter({ hasText: labels[1] });
  const yes = row.getByRole("button", { name: "SIM", exact: true });
  await expect(row.getByRole("button", { name: "NÃO", exact: true })).toHaveAttribute("aria-pressed", "true");
  await yes.click();
  await expect(yes).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => answers(ana)).toContain(`${labels[1]}=sim`);
  await yes.click();
  await expect(yes).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => answers(ana).some((line) => line.startsWith(labels[1]))).toBe(false);
  await page.context().close();
});

test("frequência dos adultos: Enter anota onde o adulto estava; trocar a marca mantém e Delete limpa", async ({
  page,
}) => {
  const marks = () =>
    psql(
      `select m.mark || coalesce(':' || m.note, '') from public.attendance_adult_marks m
         join public.attendance_sessions s on s.id = m.session_id join public.associates a on a.id = m.associate_id
        where a.name = ${literal(bruno)} and s.label = ${literal(labels[0])};`,
    ).trim();
  await page.goto(`/associados/frequencia/adultos?ano=${year}`);
  await cell(page, "Bruno", labels[0]).click();
  await expect(page.getByText(/Todos SIM/)).toHaveCount(0);
  await page.keyboard.press("Enter");
  const note = page.getByRole("textbox", { name: "Observação" });
  await expect(note).toBeVisible();
  await page.keyboard.press("s");
  await note.fill("Apoio fora da sede");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(note).toBeHidden();
  await expect(cell(page, "Bruno", labels[0])).toHaveAccessibleName(/observação: Apoio fora da sede/);
  expect(marks()).toBe("sim:Apoio fora da sede");

  await cell(page, "Bruno", labels[0]).click();
  await page.keyboard.press("n");
  await expect.poll(marks).toBe("nao:Apoio fora da sede");
  await page.reload();
  await cell(page, "Bruno", labels[0]).click();
  await expect(page.getByRole("button", { name: /^Editar observação/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(note).toHaveValue("Apoio fora da sede");
  await page.keyboard.press("Escape");
  await cell(page, "Bruno", labels[0]).click();
  await page.keyboard.press("Delete");
  await expect.poll(marks).toBe("");
});

test("quem não tem seção nem área fica fora da previsão e não é cobrado no Início", async ({ browser, page }) => {
  const own = await pageAs(browser, VOLUNTEER);
  await own.goto("/");
  await expect(own.getByText(/sem resposta na previsão/)).toBeVisible();
  psql(
    `delete from public.associate_functions where associate_id = (select id from public.associates where name = ${literal(ana)});`,
  );
  await page.goto(`/presenca?ano=${year}`);
  await expect(cell(page, "Bruno", labels[0])).toBeVisible();
  await expect(cell(page, "Ana", labels[0])).toHaveCount(0);
  await expect(page.getByText("Outros adultos")).toHaveCount(0);
  await own.goto(`/presenca?ano=${year}`);
  await expect(own.getByText("A previsão lista os adultos de uma seção ou área.")).toBeVisible();
  await own.goto("/");
  await expect(own.getByRole("combobox").first()).toBeVisible();
  await expect(own.getByText(/sem resposta na previsão/)).toHaveCount(0);
  await own.context().close();
});
