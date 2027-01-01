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
  // três datas seguidas no mesmo ano, todas antes de 27/12: um teste adiante muda duas delas para 27 e 28/12
  const start =
    "(case when current_date + 3 < make_date(extract(year from current_date)::int, 12, 27) then current_date + 1 else make_date(extract(year from current_date)::int + 1, 1, 10) end)";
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
    delete from public.task_events where title = ${literal(`Evento ${labels[2]}`)};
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
  // a tela responde antes de gravar: o "Salvo" pode ser o da primeira resposta
  await expect.poll(() => answers(ana)).toEqual([`${labels[0]}=sim`, `${labels[1]}=nao`, `${labels[2]}=sim`]);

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
  await expect.poll(() => answers(ana).at(-1)).toBe(`${labels[2]}=nao:sem carona`);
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
  await expect.poll(() => answers(bruno)).toEqual(labels.map((label) => `${label}=sim`));
});

test("a busca acha o voluntário também pelo apelido", async ({ page }) => {
  const nickname = (value: string) =>
    psql(
      `update public.associates set nickname = ${value} where group_id = ${literal(gid)} and name = ${literal(bruno)};`,
    );
  nickname(literal("Zequé"));
  try {
    await page.goto(`/presenca?ano=${year}`);
    await page.getByRole("searchbox", { name: "Buscar voluntário" }).fill("zeque");
    await expect(cell(page, "Zequé", labels[0])).toBeVisible();
    await expect(cell(page, "Ana", labels[0])).toHaveCount(0);

    await page.goto(`/rapido/presenca?ano=${year}`);
    await page.getByLabel("Voluntário", { exact: true }).fill("zeque");
    await expect(page.getByRole("option")).toHaveCount(1);
    await expect(page.getByRole("option")).toContainText(new RegExp(bruno, "i"));
  } finally {
    nickname("null");
  }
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

test("celular: tocar numa célula da grade seleciona só ela, mesmo quando a barra muda de altura", async ({
  browser,
}) => {
  // observação longa: a barra acima da grade cresce ao tocar nela e empurra a grade sob o dedo
  psql(
    `insert into public.attendance_adult_forecasts(session_id, associate_id, mark, note)
       select s.id, a.id, 'sim', repeat('Chego mais tarde e saio mais cedo. ', 8)
         from public.attendance_sessions s, public.associates a
        where s.label = ${literal(labels[1])} and a.name = ${literal(bruno)}
     on conflict (session_id, associate_id) do update set note = excluded.note;`,
  );
  const page = await pageAs(browser, VOLUNTEER, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await page.goto(`/presenca?ano=${year}`);
  await page.waitForLoadState("networkidle");
  const selected = page.locator('[role=gridcell][aria-selected="true"]');
  for (const label of [labels[1], labels[0], labels[1], labels[2], labels[1]]) {
    const box = (await cell(page, "Bruno", label).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(200);
    await page.mouse.up();
    await expect(cell(page, "Bruno", label)).toHaveAttribute("aria-selected", "true");
    await expect(selected).toHaveCount(1, { timeout: 1500 });
    // a barra cresce embaixo: a grade não sai do lugar
    expect(Math.abs((await cell(page, "Bruno", label).boundingBox())!.y - box.y)).toBeLessThan(2);
  }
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
  // o foco entra na observação logo depois de ela aparecer: antes disso a tecla marcaria na grade
  await expect(page.getByRole("dialog").getByRole("button", { name: "SIM" })).toBeFocused();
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

test("– é marcado à mão, na grade e no celular", async ({ browser }) => {
  const page = await pageAs(browser, VOLUNTEER);
  await page.goto(`/presenca?ano=${year}`);
  await expect(page.getByRole("grid")).toBeFocused();
  await cell(page, "Ana", labels[0]).click();
  await page.keyboard.press("-");
  await expect(cell(page, "Ana", labels[0])).toHaveAccessibleName(/: Não se aplica/);
  await expect.poll(() => answers(ana)).toContain(`${labels[0]}=na`);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(`/rapido/presenca?ano=${year}`);
  const row = page.getByRole("listitem").filter({ hasText: labels[0] });
  await expect(row.getByRole("button", { name: "–", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await row.getByRole("button", { name: "SIM", exact: true }).click();
  await expect.poll(() => answers(ana)).toContain(`${labels[0]}=sim`);
  await page.context().close();
});

test("clique direito na data muda o dia; marcas, respostas e o evento vão junto", async ({ page }) => {
  const [plain, linked] = [labels[0], labels[2]];
  const dayOf = (label: string) =>
    psql(
      `select day from public.attendance_sessions where group_id = ${literal(gid)} and label = ${literal(label)};`,
    ).trim();
  // o terceiro lançamento passa a ser de um evento de dois dias, com uma presença já lançada em cada um dos dois
  psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
      from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
    set local role authenticated;
    select public.task_plan_save(${literal(gid)}, null, ${year}, null, make_date(${year}, 1, 1), null)
      where not exists (select 1 from public.task_plans where group_id = ${literal(gid)} and year = ${year});
    select public.attendance_session_link(${literal(gid)}, public.task_event_save(${literal(gid)}, null,
      (select id from public.task_plans where group_id = ${literal(gid)} and year = ${year}),
      (select id from public.task_organizers where group_id = ${literal(gid)} and not external limit 1),
      ${literal(`Evento ${linked}`)}, null, s.day, s.day + 1, '14h', 'Sede', null, null, null, null, '{}'), s.id)
      from public.attendance_sessions s where s.group_id = ${literal(gid)} and s.label = ${literal(linked)};
    select public.attendance_adult_set(${literal(gid)}, jsonb_agg(jsonb_build_object('session_id', s.id, 'associate_id', a.id)), 'sim')
      from public.attendance_sessions s, public.associates a
      where s.group_id = ${literal(gid)} and s.label in (${literal(plain)}, ${literal(linked)}) and a.name = ${literal(bruno)};
    commit;`);

  const change = async (label: string, day: string) => {
    await page.goto(`/associados/frequencia/adultos?ano=${year}`);
    await page.waitForLoadState("networkidle");
    await page.locator('th[data-cell^="s:"]').filter({ hasText: label }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Mudar a data…" }).click();
    const dialog = page.getByRole("dialog", { name: "Mudar a data" });
    await dialog.getByLabel("Nova data").fill(day);
    await dialog.getByRole("button", { name: "Mudar a data" }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => dayOf(label)).toBe(day);
  };
  await change(plain, `${year}-12-27`);
  // a linha foi para depois das outras: a seleção segue a atividade, sem passar para a vizinha
  await expect(cell(page, "Bruno", plain)).toHaveAttribute("aria-selected", "true");
  await expect(cell(page, "Bruno", linked)).toHaveAttribute("aria-selected", "false");
  await change(linked, `${year}-12-28`);

  expect(
    psql(`select starts_on || ' ' || ends_on || ' ' || time_text || ' ' || location from public.task_events
           where title = ${literal(`Evento ${linked}`)};`).trim(),
  ).toBe(`${year}-12-28 ${year}-12-29 14h Sede`);
  for (const label of [plain, linked])
    expect(
      psql(`select m.mark || ' ' || f.mark || ' ' || f.review_status from public.attendance_sessions s
              join public.attendance_adult_marks m on m.session_id = s.id
              join public.attendance_adult_forecasts f on f.session_id = s.id and f.associate_id = m.associate_id
             where s.label = ${literal(label)};`).trim(),
    ).toBe("sim sim para_revisar");

  // a previsão acompanha a data, mas não a muda
  await page.goto(`/presenca?ano=${year}`);
  await page.waitForLoadState("networkidle");
  await expect(cell(page, "Bruno", plain)).toHaveAttribute("aria-label", /27 dez/);
  const date = page.locator('th[data-cell^="s:"]').filter({ hasText: plain });
  await date.click();
  await expect(cell(page, "Bruno", plain)).toHaveAttribute("aria-selected", "true");
  await date.click({ button: "right" });
  await expect(page.getByText("Mudar a data…")).toHaveCount(0);
});

test("celular: toque longo na data abre as ações dela, não um menu vazio", async ({ browser }) => {
  const page = await pageAs(browser, E2E_ADMIN_EMAIL, {
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await page.goto(`/associados/frequencia/adultos?ano=${year}`);
  await page.waitForLoadState("networkidle");
  const cdp = await page.context().newCDPSession(page);
  for (const label of [labels[1], labels[0]]) {
    const box = (await page.locator('th[data-cell^="s:"]').filter({ hasText: label }).boundingBox())!;
    const touchPoints = [{ x: box.x + 30, y: box.y + 12 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints });
    await page.waitForTimeout(700);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.getByRole("menuitem", { name: "Mudar a data…" }).tap();
    const dialog = page.getByRole("dialog", { name: "Mudar a data" });
    await expect(dialog.getByText(label)).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).tap();
    await expect(dialog).toBeHidden();
  }
  await page.context().close();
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
