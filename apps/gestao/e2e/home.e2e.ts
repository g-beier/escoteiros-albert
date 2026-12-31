import { expect, test } from "@playwright/test";
import { cleanupE2eGroup, literal, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, createEntry, uniqueName } from "./support/entries";

// Início geral (/) e Resumo do Financeiro (/financeiro): alertas dos dois módulos com link, cartões por módulo e
// saldo das contas. O lançamento do teste fica sem documento na pasta, então o alerta aparece com pelo menos 1.
test.afterAll(() => cleanupE2eGroup());

test("Ações mantém o ajuste de avisos no cabeçalho do cartão", async ({ page }) => {
  const member = `user_id = (select id from auth.users where email = ${literal(E2E_ADMIN_EMAIL)})`;
  const own = `permission like 'acoes:%' and permission <> 'acoes:ver' and ${member}`;
  const previous = psql(`select string_agg(permission, ',') from public.membership_permissions where ${own};`).trim();
  const plan = psql(`
    insert into public.task_plans (group_id, year, title, starts_on)
    select group_id, extract(year from current_date), 'E2E avisos das Ações', date_trunc('year', current_date)::date
    from public.memberships where ${member}
    on conflict (group_id, year) do nothing
    returning id;`);
  try {
    psql(`delete from public.membership_permissions where ${own};`);
    await page.goto("/?avisos=grupo");
    const header = page.getByRole("region", { name: "Ações: próximos prazos" }).locator("header");
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(header.getByText(/próximos \d+ dias/)).toBeVisible();
      await expect(header.getByRole("link", { name: "Acompanhamento" })).toBeVisible();
      await header.getByRole("button", { name: "Ajustar os avisos das Ações" }).click();
      await expect(page.getByLabel("Dias à frente")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByLabel("Dias à frente")).toBeHidden();
    }
  } finally {
    psql(`insert into public.membership_permissions(group_id, user_id, permission)
      select group_id, user_id, unnest(string_to_array(${literal(previous)}, ',')) from public.memberships where ${member} on conflict do nothing;`);
    if (plan) psql(`delete from public.task_plans where id = ${literal(plan)};`);
  }
});

test("Início mostra o que precisa de atenção e um cartão por módulo", async ({ page }) => {
  const name = uniqueName("Início");
  await createEntry(page, {
    name,
    direction: "saida",
    total: "15,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "alerta do início",
  });

  await page.goto("/?avisos=grupo");
  await expect(page.getByRole("heading", { name: "Início" })).toBeAttached();
  const attention = page.getByRole("region", { name: "Precisa de atenção" });
  const docs = attention.getByRole("link", { name: /sem documento na pasta/ });
  await expect(
    attention.getByRole("list", { name: "Financeiro" }).getByRole("link", { name: /sem documento/ }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Financeiro" })).toContainText("Saldo nas contas hoje");
  await expect(page.getByRole("region", { name: "Inventário" })).toContainText("Materiais");
  await page.screenshot({ path: process.env.SHOT_HOME ?? "test-results/inicio.png", fullPage: true });

  await docs.click();
  await expect(page).toHaveURL(/\/financeiro\/lancamentos\/movimentacoes\?pasta=pendente/);
  await expect(page.getByRole("table").getByRole("link", { name, exact: true })).toBeVisible();

  // o rótulo do módulo leva ao Resumo; o logo volta ao Início
  await page.getByRole("link", { name: "Grupo Escoteiro Albert Schweitzer — Início" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await page.getByRole("button", { name: "Grupo todo", exact: true }).click();
  await page.getByRole("region", { name: "Financeiro" }).getByRole("link", { name: "Resumo", exact: true }).click();
  await expect(page).toHaveURL(/\/financeiro$/);
});

test("Resumo do Financeiro mostra o saldo de cada conta e leva aos lançamentos dela", async ({ page }) => {
  await page.goto("/financeiro");
  await expect(page.getByRole("navigation", { name: "Caminho" })).toContainText("Financeiro");
  const accounts = page.getByRole("region", { name: "Onde está o dinheiro" });
  const account = accounts.getByRole("link", { name: new RegExp(`^${E2E_ACCOUNTS[0]} -?R\\$`) });
  await expect(account).toContainText("R$");
  await page.screenshot({ path: process.env.SHOT_FINANCE ?? "test-results/resumo-financeiro.png", fullPage: true });
  await account.click();
  await expect(page).toHaveURL(/\/financeiro\/lancamentos\/movimentacoes\?conta=[0-9a-f-]{36}&de=/);
});

test("lista do Início mostra as primeiras linhas e abre o resto no lugar", async ({ page }) => {
  const prefix = uniqueName("Lista do Início");
  psql(`insert into public.associates(group_id, name, branch, birth_date)
    select m.group_id, ${literal(prefix)} || ' ' || n, 'escoteiro', (current_date - interval '12 years')::date
    from public.memberships m join auth.users u on u.id = m.user_id, generate_series(1, 6) n
    where u.email = ${literal(E2E_ADMIN_EMAIL)};`);
  try {
    await page.goto("/?avisos=grupo");
    const dates = page.getByRole("region", { name: "Aniversários e promessas" });
    // 5 linhas, ou mais quando a coluna tem sobra (lib/home-layout.ts)
    await expect(dates.getByRole("listitem").nth(4)).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(dates.getByRole("listitem")).toHaveCount(3);
    await dates.getByRole("button", { name: /^Mostrar todos/ }).click();
    await expect(dates.getByRole("listitem").filter({ hasText: new RegExp(prefix, "i") })).toHaveCount(6);
    await dates.getByRole("button", { name: "Mostrar menos" }).click();
    await expect(dates.getByRole("listitem")).toHaveCount(3);
  } finally {
    psql(`delete from public.associates where name like ${literal(`${prefix} %`)};`);
  }
});

test("Início registra entrega e passagem pelos avisos", async ({ page }) => {
  const name = uniqueName("Transição no Início");
  const displayedName = name.toLocaleUpperCase("pt-BR");
  const id = psql(`
    with a as (
      insert into public.associates(group_id, name, branch, birth_date, promise_date, joined_on)
      select m.group_id, ${literal(name)}, 'escoteiro', (current_date - interval '15 years 1 day')::date,
        (current_date - interval '3 years 5 months')::date, (current_date - interval '3 years 5 months')::date
      from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)}
      returning id, group_id, joined_on
    )
    insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason)
    select group_id, id, joined_on, 'entrada', 'Cadastro' from a returning associate_id;
  `);

  const [userId, groupId, previous] = psql(`
    select concat_ws('|', m.user_id, m.group_id, coalesce(m.associate_id::text, ''))
    from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};
  `).split("|");
  const dmeMember = psql(`
    insert into public.associates(group_id, name, branch)
    values (${literal(groupId)}, ${literal(uniqueName("Associado DME"))}, 'adulto') returning id;
  `);

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    psql(`update public.memberships set associate_id = ${literal(dmeMember)}
      where group_id = ${literal(groupId)} and user_id = ${literal(userId)};`);
    await page.goto("/");
    const stars = page.getByRole("region", { name: "Estrelas de atividade a entregar" });
    await expect(stars).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Transição de ramo" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Aniversários e promessas" })).toContainText(name, {
      ignoreCase: true,
    });

    psql(`insert into public.task_area_members(group_id, area_id, associate_id)
      select group_id, id, ${literal(dmeMember)} from public.task_areas
      where group_id = ${literal(groupId)} and short = 'DME';`);
    await page.reload();
    await expect(page.getByRole("region", { name: "Transição de ramo" })).toContainText(name, { ignoreCase: true });
    await stars.getByRole("button", { name: `Ações de ${displayedName}`, exact: true }).click();
    await expect(page.getByRole("menuitem", { name: "Ver vida escoteira" })).toHaveAttribute(
      "href",
      `/associados/${id}/vida-escoteira`,
    );
    await page.getByRole("menuitem", { name: "Registrar entrega…" }).click();
    const delivery = page.getByRole("dialog", { name: /Entrega da/ });
    await expect(delivery).toContainText(displayedName);
    await delivery.getByRole("button", { name: "Registrar entrega" }).click();
    await expect(page.getByText(/Certificado da \d+ª estrela entregue/)).toBeVisible();
    await expect(stars.getByRole("button", { name: `Ações de ${displayedName}`, exact: true })).toHaveCount(0);

    await page.setViewportSize({ width: 1440, height: 900 });
    const transitions = page.getByRole("region", { name: "Transição de ramo" });
    await expect(transitions.getByRole("button", { name: "Registrar passagem…" })).toHaveCount(0);
    const row = transitions.getByRole("listitem").filter({ hasText: name });
    const link = row.getByRole("link");
    const more = row.getByRole("button", { name: `Ações de ${displayedName}`, exact: true });
    const background = () => row.evaluate((element) => getComputedStyle(element).backgroundColor);
    // o ponteiro ficou onde foi o último clique, que pode ser em cima desta linha
    await page.mouse.move(0, 0);
    const normalBackground = await background();
    await link.hover();
    const hoverBackground = await background();
    expect(hoverBackground).not.toBe(normalBackground);
    await more.hover();
    expect(await background()).toBe(hoverBackground);

    await more.click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Registrar passagem…" })).toBeVisible();
    await page.keyboard.press("Escape");
    await link.click({ button: "right" });
    await page.getByRole("menuitem", { name: "Registrar passagem…" }).click();
    const passage = page.getByRole("dialog", { name: "Passagem" });
    await expect(passage).toContainText("Escoteiro → Sênior");
    await passage.getByRole("button", { name: "Registrar passagem" }).click();
    await expect(page.getByText("Passagem registrada.")).toBeVisible();
    await expect(transitions.getByRole("button", { name: `Ações de ${displayedName}`, exact: true })).toHaveCount(0);
    await expect(page).toHaveURL((url) => url.pathname === "/" && !url.search);
  } finally {
    psql(`
      update public.memberships set associate_id = ${previous ? literal(previous) : "null"}
      where group_id = ${literal(groupId)} and user_id = ${literal(userId)};
      delete from public.associates where id = ${literal(dmeMember)};
      delete from public.associate_movements where associate_id = ${literal(id)};
      delete from public.associates where id = ${literal(id)};`);
  }
});

test("cadastro provisório aparece em Vencimentos de registro até virar definitivo", async ({ page }) => {
  const name = uniqueName("Registro provisório");
  await page.goto("/associados/novo");
  await page.getByLabel("Nome").fill(name);
  await chooseOption(page, "Ramo, seção e equipe", "Escoteiro");
  await page.getByRole("button", { name: "Cadastrar associado" }).click();
  await expect(page).toHaveURL(/\/associados\/[0-9a-f-]{36}$/);
  const path = new URL(page.url()).pathname;
  const id = literal(path.split("/").at(-1)!);

  try {
    await expect(page.getByText("Prazo do registro provisório", { exact: true })).toBeVisible();
    await page.goto("/?avisos=grupo");
    const reminder = page
      .getByRole("region", { name: "Vencimentos de registro" })
      .getByRole("link")
      .filter({
        hasText: /Registro provisório ·/i,
      })
      .and(page.locator(`a[href="${path}"]`));
    await expect(reminder).toContainText("vence em 30 dias");
    await page.getByRole("button", { name: new RegExp(`^Ações de Registro provisório: ${name}$`, "i") }).click();
    for (const label of ["Registrar renovação", "Receber pagamento", "Criar dívida"]) {
      await expect(page.getByRole("menuitem", { name: label })).toBeVisible();
    }
    // O prazo fica em "Validade do registro" (nota "provisório"), editável no Controle de dados.
    psql(`update public.control_statuses s set valid_until = current_date - 1 from public.control_items i
      where i.id = s.item_id and s.associate_id = ${id} and i.name = 'Validade do registro' and s.note = 'provisório';`);
    await page.reload();
    await expect(reminder).toContainText("venceu ontem");
    psql(`update public.associates set registration = 'definitivo' where id = ${id};`);
    await page.reload();
    await expect(reminder).toHaveCount(0);
  } finally {
    psql(`delete from public.associates where id = ${id};`);
  }
});

test("Vencimentos de registro usa as configurações do Financeiro e abre os controles", async ({ page }) => {
  const name = uniqueName("Registro");
  const displayedName = name.toLocaleUpperCase("pt-BR");
  const group = psql(`
    select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
    where u.email = ${literal(E2E_ADMIN_EMAIL)};`);
  const previous = psql(`select to_jsonb(s) from public.registration_settings s where group_id = ${literal(group)};`);
  const selectedYear = Number(psql("select extract(year from now() at time zone 'America/Sao_Paulo')::int;"));
  const yearRange = `${selectedYear}, ${selectedYear + 1}`;
  const previousYears = psql(`select coalesce(jsonb_agg(s), '[]') from public.fee_year_settings s
    where group_id = ${literal(group)} and year in (${yearRange});`);
  const id = psql(`
    with a as (
      insert into public.associates (group_id, name, branch, joined_on, registration)
      values (${literal(group)}, ${literal(name)}, 'escoteiro', current_date - 400, 'definitivo')
      returning id, group_id
    )
    insert into public.control_statuses (group_id, associate_id, item_id, status, status_date, valid_until)
    select a.group_id, a.id, i.id, 'ok', current_date - 400, current_date - 1
    from a join public.control_items i on i.group_id = a.group_id and i.name = 'Validade do registro'
    returning associate_id;`);

  const movedItems = psql(`
    update public.control_items set directorate = 'financeira'
    where group_id = ${literal(group)} and directorate = 'administrativa'
      and name in ('Validade do registro', 'Ano-base do registro')
    returning id;`)
    .split("\n")
    .filter(Boolean);

  try {
    await page.goto("/financeiro/configuracoes/mensalidades");
    const settings = page.getByRole("region", { name: "Registro escoteiro" });
    await settings.getByLabel("Valor do registro definitivo e da renovação").fill("83,50");
    await settings.getByLabel("Valor do registro provisório").fill("25,00");
    for (const [label, code] of [
      ["Rubrica para pagar a renovação", "2.1.5"],
      ["Rubrica para receber pagamentos e anotar dívidas", "1.2"],
    ]) {
      await settings.getByRole("combobox", { name: label }).fill("Registros");
      await page.getByRole("option", { name: new RegExp(`^${code.replaceAll(".", "[.]")}.*Registros`) }).click();
    }
    const annual = page.getByRole("region", { name: "Valor e desconto por ano" });
    await annual.getByLabel("Valor mensal").fill("64,50");
    await chooseOption(page, "Ano", new RegExp(`^${selectedYear + 1}`), annual);
    await annual.getByLabel("Valor mensal").fill("67,50");
    await chooseOption(page, "Ano", new RegExp(`^${selectedYear}`), annual);
    await expect(annual.getByLabel("Valor mensal")).toHaveValue("64,50");

    await expect(page.getByRole("button", { name: /Salvar/ })).toHaveCount(1);
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page.getByText("Configurações salvas.")).toBeVisible();
    await page.reload();
    await expect(settings.getByLabel("Valor do registro definitivo e da renovação")).toHaveValue("83,50");
    await expect(settings.getByLabel("Valor do registro provisório")).toHaveValue("25,00");

    expect(
      psql(`select monthly_cents from public.fee_year_settings where group_id = ${literal(group)}
      and year in (${yearRange}) order by year;`),
    ).toBe("6450\n6750");

    const openFromHome = async (label: string) => {
      await page.goto("/?avisos=grupo");
      const row = page
        .getByRole("region", { name: "Vencimentos de registro" })
        .getByRole("listitem")
        .filter({ hasText: name });
      await row.getByText(displayedName, { exact: true }).click({ button: "right" });
      await page.getByRole("menuitem", { name: label, exact: true }).click();
    };

    for (const [label, direction, category] of [
      ["Registrar renovação", "Saída (despesa)", /^Registros · .*2[.]1[.]5$/],
      ["Receber pagamento", "Entrada (receita)", /^Registros · 1[.]2$/],
    ] as const) {
      await openFromHome(label);
      await expect(page.getByRole("heading", { name: label })).toBeVisible();
      await expect(page.getByRole("radio", { name: direction })).toBeChecked();
      await expect(page.getByLabel(/^Valor total/)).toHaveValue("83,50");
      const split = page.getByRole("group", { name: "Rubrica 1" });
      await expect(split.getByRole("combobox", { name: "Rubrica" })).toHaveValue(category);
      await expect(split.getByRole("combobox", { name: "Associado (opcional)" })).toHaveValue(
        new RegExp(`^${name}$`, "i"),
      );
    }

    await openFromHome("Criar dívida");
    const debt = page.getByRole("dialog", { name: "Nova dívida" });
    await expect(debt.getByRole("combobox", { name: "Associado" })).toHaveValue(new RegExp(`^${name}$`, "i"));
    await expect(debt.getByRole("combobox", { name: "Rubrica" })).toHaveValue("1.2 Registros");
    await expect(debt.getByLabel("Valor")).toHaveValue("83,50");

    await openFromHome("Atualizar ano-base");
    const baseYear = page.getByRole("dialog", { name: "Ano-base do registro" });
    await expect(baseYear).toContainText(name, { ignoreCase: true });
    await baseYear.getByLabel("Ano", { exact: true }).fill(String(selectedYear + 1));
    await baseYear.getByRole("button", { name: "Salvar situação" }).click();
    await expect(baseYear).toHaveCount(0);
    expect(
      psql(
        `select value_year from public.control_statuses where associate_id = ${literal(id)} and value_year is not null;`,
      ),
    ).toBe(String(selectedYear + 1));

    psql(`update public.control_statuses set valid_until = current_date + 12
      where associate_id = ${literal(id)} and valid_until is not null;`);
    await page.goto("/?avisos=grupo");
    const upcoming = page
      .getByRole("region", { name: "Vencimentos de registro" })
      .getByRole("listitem")
      .filter({ hasText: name });
    await expect(upcoming).toContainText("vence em 12 dias");

    await openFromHome("Atualizar validade");
    const validity = page.getByRole("dialog", { name: "Validade do registro" });
    await expect(validity).toContainText(name, { ignoreCase: true });
    const future = psql("select (current_date + 365)::text;");
    await validity.getByLabel("Data", { exact: true }).fill(future);
    await validity.getByRole("button", { name: "Salvar situação" }).click();
    await expect(
      page.getByRole("region", { name: "Vencimentos de registro" }).getByText(displayedName, { exact: true }),
    ).toHaveCount(0);
  } finally {
    psql(`
      delete from public.associates where id = ${literal(id)};
      ${movedItems.length ? `update public.control_items set directorate = 'administrativa' where id in (${movedItems.map(literal).join(", ")});` : ""}
      delete from public.fee_year_settings where group_id = ${literal(group)} and year in (${yearRange});
      insert into public.fee_year_settings select * from jsonb_populate_recordset(null::public.fee_year_settings, ${literal(previousYears)}::jsonb);
      delete from public.registration_settings where group_id = ${literal(group)};
      ${previous ? `insert into public.registration_settings select * from jsonb_populate_record(null::public.registration_settings, ${literal(previous)}::jsonb);` : ""}
    `);
  }
});

test("Início abre as pendências da DA com a diretoria filtrada", async ({ page }) => {
  const email = literal(E2E_ADMIN_EMAIL);
  const [membership, groupId, previous] = psql(`
    select concat_ws('|', m.user_id, m.group_id, coalesce(m.associate_id::text, ''))
    from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${email};
  `).split("|");
  const [previousDirectorates, previousModules] = psql(`
    select concat_ws('|', control_directorates::text, home_alert_modules::text) from public.task_areas
    where group_id = ${literal(groupId)} and short = 'DA';
  `).split("|");
  const id = psql(`
    insert into public.associates(group_id, name, branch)
    values (${literal(groupId)}, ${literal(uniqueName("Dirigente DA"))}, 'adulto') returning id;
  `);
  try {
    psql(`
      update public.memberships set associate_id = ${literal(id)}
      where group_id = ${literal(groupId)} and user_id = ${literal(membership)};
      insert into public.task_area_members(group_id, area_id, associate_id)
      select group_id, id, ${literal(id)} from public.task_areas
      where group_id = ${literal(groupId)} and short = 'DA';
    `);

    await page.goto("/");
    const attention = page.getByRole("region", { name: "Precisa de atenção" });
    await expect(page.getByRole("region", { name: "Financeiro", exact: true })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Inventário", exact: true })).toHaveCount(0);
    const pending = attention.getByRole("link", { name: /controle dos adultos.*Administrativa/ });
    await expect(pending).toHaveAttribute("href", /ocultar=metodos-educativos%2Cfinanceira%2Ccomunicacao/);
    await pending.click();
    await expect(page.getByRole("heading", { name: "Controle de dados" })).toBeVisible();
    await expect(page).toHaveURL(/publico=adultos&pendencias=1&ocultar=/);

    await page.goto("/?avisos=grupo");
    await expect(attention.getByRole("link", { name: /controle dos adultos/ })).toHaveAttribute(
      "href",
      "/associados/controle?publico=adultos&pendencias=1",
    );

    await page.goto("/acoes/configuracoes/areas");
    await page.getByRole("button", { name: "Editar Diretoria Administrativa", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Editar área" });
    const modules = dialog.getByRole("group", { name: "Avisos por área no Início" });
    await modules.getByRole("checkbox", { name: "Inventário", exact: true }).click();
    const directorates = dialog.getByRole("group", { name: "Controle de Dados no Início" });
    await expect(directorates.getByRole("checkbox", { name: "Administrativa", exact: true })).toBeChecked();
    await directorates.getByRole("checkbox", { name: "Financeira", exact: true }).click();
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(dialog).toBeHidden();

    await page.goto("/");
    await expect(page.getByRole("region", { name: "Inventário", exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "Financeiro", exact: true })).toHaveCount(0);
    await expect(
      attention.getByRole("link", { name: /controle dos adultos.*Administrativa, Financeira/ }),
    ).toHaveAttribute("href", /ocultar=metodos-educativos%2Ccomunicacao/);
  } finally {
    psql(`
      update public.memberships set associate_id = ${previous ? literal(previous) : "null"}
      where group_id = ${literal(groupId)} and user_id = ${literal(membership)};
      update public.task_areas set control_directorates = ${literal(previousDirectorates)}::public.directorate[],
        home_alert_modules = ${literal(previousModules)}::text[]
      where group_id = ${literal(groupId)} and short = 'DA';
      delete from public.associates where id = ${literal(id)};
    `);
  }
});

test("calendário do Início abre o dia marcado e o gráfico leva aos lançamentos do mês", async ({ page }) => {
  await createEntry(page, {
    name: uniqueName("Gráfico"),
    direction: "saida",
    total: "10,00",
    account: E2E_ACCOUNTS[0],
    category: "Telefone",
    description: "Gráfico do Início",
  });
  const name = uniqueName("Calendário").toUpperCase();
  // último dia do calendário: além do prazo da lista de aniversários
  const lastDay = "(current_date + 27 - extract(dow from current_date)::int)";
  const id = psql(`insert into public.associates(group_id, name, branch, birth_date)
    select m.group_id, ${literal(name)}, 'escoteiro', (${lastDay} - interval '12 years')::date
    from public.memberships m join auth.users u on u.id = m.user_id
    where u.email = ${literal(E2E_ADMIN_EMAIL)} returning id;`);
  try {
    await page.goto("/?avisos=grupo");
    const calendar = page.getByRole("region", { name: "Próximas semanas" });
    await expect(calendar.getByRole("listitem")).toHaveCount(28);
    const day = Number(psql(`select extract(day from ${lastDay});`));
    await calendar.getByRole("button", { name: new RegExp(`, ${day} de `) }).click();
    await page.getByRole("dialog").getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`/associados/${id}`));

    await page.goto("/?avisos=grupo");
    const chart = page.getByRole("region", { name: "Financeiro" }).getByRole("figure");
    await chart.getByRole("link", { name: /^Fevereiro: receitas/ }).click();
    await expect(page).toHaveURL(/de=\d{4}-02-01&ate=\d{4}-02-2[89]/);
  } finally {
    psql(`delete from public.associates where id = '${id}';`);
  }
});

test("Início mostra o próximo sábado, o evento no calendário e a frequência por seção", async ({ page }) => {
  const title = uniqueName("Acampamento");
  const space = uniqueName("Salão");
  const section = uniqueName("Alcateia frequência");
  const label = uniqueName("Sábado").toUpperCase();
  const groupId = psql(`select m.group_id from public.memberships m join auth.users u on u.id = m.user_id
    where u.email = ${literal(E2E_ADMIN_EMAIL)};`);
  const saturday = "(current_date + 6 - extract(dow from current_date)::int)";
  const plan = psql(`insert into public.task_plans(group_id, year, title, starts_on)
    values (${literal(groupId)}, extract(year from current_date), 'E2E Início', date_trunc('year', current_date)::date)
    on conflict (group_id, year) do nothing returning id;`);
  try {
    psql(`
      insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, location)
      select p.group_id, p.id, o.id, ${literal(title)}, ${saturday}, 'Sede de teste'
      from public.task_plans p join public.task_organizers o on o.group_id = p.group_id and o.name = 'GEAS'
      where p.group_id = ${literal(groupId)} and p.year = extract(year from current_date);
      with s as (insert into public.task_spaces(group_id, name) values (${literal(groupId)}, ${literal(space)}) returning id)
      insert into public.task_space_bookings(group_id, space_id, booked_on, status)
      select ${literal(groupId)}, id, ${saturday}, 'confirmado' from s;
      insert into public.attendance_sessions(group_id, day, label) values (${literal(groupId)}, ${saturday}, ${literal(label)});
    `);
    psql(`
      with s as (
        insert into public.sections(group_id, name, branch) values (${literal(groupId)}, ${literal(section)}, 'lobinho')
        returning id
      ), a as (
        insert into public.associates(group_id, name, branch, section_id, joined_on)
        select ${literal(groupId)}, ${literal(section)}, 'lobinho', id, '2020-01-01' from s returning id, section_id
      )
      insert into public.attendance_youth_marks(group_id, associate_id, section_id, day, mark)
      select ${literal(groupId)}, a.id, a.section_id, ${saturday} - 7 * n, case when n > 1 then 'ok' else 'f' end
      from a, generate_series(1, 4) n;
    `);
    await page.goto("/?avisos=grupo");
    const card = page.getByRole("region", { name: /^(Próximo sábado|Hoje, sábado)$/ });
    await expect(card.getByRole("link", { name: title })).toBeVisible();
    await expect(card).toContainText("Sede de teste");
    await expect(card).not.toContainText(space);
    await expect(card.getByRole("link", { name: /sem resposta/ }).first()).toHaveAttribute("href", "/presenca");

    const day = Number(psql(`select extract(day from ${saturday});`));
    const calendar = page.getByRole("region", { name: "Próximas semanas" });
    await expect(calendar.getByRole("link", { name: "Reservar espaços" })).toHaveAttribute("href", "/espacos");
    await calendar.getByRole("button", { name: new RegExp(`^sábado, ${day} de `) }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: title })).toBeVisible();
    // a previsão de presença é de cada um: não entra nos lembretes do grupo
    await expect(page.getByRole("dialog")).not.toContainText(label);
    await page.keyboard.press("Escape");

    // o cartão conta só os sábados do ano corrente: em janeiro, parte dos quatro ficou no ano anterior (falta só no último)
    const held = Number(
      psql(`select count(*) from generate_series(1, 4) n
        where extract(year from ${saturday} - 7 * n) = extract(year from current_date);`),
    );
    const presence = page.getByRole("region", { name: "Frequência por seção" });
    const presenceRow = presence.getByRole("listitem").filter({ hasText: section });
    if (held > 0) {
      await expect(presenceRow).toContainText(`${held - 1} de ${held}`);
      await expect(presenceRow).toContainText("último: 0 de 1");
    } else await expect(presenceRow).toHaveCount(0);

    // o evento do calendário abre a lista de Eventos com ele em destaque
    await calendar.getByRole("button", { name: new RegExp(`^sábado, ${day} de `) }).click();
    await page.getByRole("dialog").getByRole("link", { name: title }).click();
    await expect(page).toHaveURL(/\/acoes\/eventos\?ano=\d{4}#evento-/);
    const row = page.getByRole("row").filter({ hasText: title });
    await expect(row).toBeInViewport();
    await expect(row).toHaveAttribute("aria-current", "true");
  } finally {
    psql(`
      delete from public.attendance_sessions where group_id = ${literal(groupId)} and label = ${literal(label)};
      delete from public.associates where group_id = ${literal(groupId)} and name = ${literal(section)};
      delete from public.sections where group_id = ${literal(groupId)} and name = ${literal(section)};
      delete from public.task_space_bookings where space_id in
        (select id from public.task_spaces where group_id = ${literal(groupId)} and name = ${literal(space)});
      delete from public.task_spaces where group_id = ${literal(groupId)} and name = ${literal(space)};
      delete from public.task_events where group_id = ${literal(groupId)} and title = ${literal(title)};
      ${plan ? `delete from public.task_plans where id = ${literal(plan)};` : ""}
    `);
  }
});
