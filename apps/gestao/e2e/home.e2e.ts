import { expect, test } from "@playwright/test";
import { cleanupE2eGroup, literal, psql } from "./support/db";
import { E2E_ACCOUNTS, E2E_ADMIN_EMAIL } from "./support/env";
import { chooseOption, createEntry, uniqueName } from "./support/entries";

// Início geral (/) e Resumo do Financeiro (/financeiro): alertas dos dois módulos com link, cartões por módulo e
// saldo das contas. O lançamento do teste fica sem documento na pasta, então o alerta aparece com pelo menos 1.
test.afterAll(() => cleanupE2eGroup());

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

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Início" })).toBeAttached();
  const attention = page.getByRole("region", { name: "Precisa de atenção" });
  const docs = attention.getByRole("link", { name: /sem documento na pasta/ });
  await expect(docs).toContainText("Financeiro");
  await expect(page.getByRole("region", { name: "Financeiro" })).toContainText("Saldo nas contas hoje");
  await expect(page.getByRole("region", { name: "Inventário" })).toContainText("Materiais");
  await page.screenshot({ path: process.env.SHOT_HOME ?? "test-results/inicio.png", fullPage: true });

  await docs.click();
  await expect(page).toHaveURL(/\/financeiro\/lancamentos\/movimentacoes\?pasta=pendente/);
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();

  // o rótulo do módulo leva ao Resumo; o logo volta ao Início
  await page.getByRole("link", { name: "Grupo Escoteiro Albert Schweitzer — Início" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await page.getByRole("region", { name: "Financeiro" }).getByRole("link", { name: "Resumo", exact: true }).click();
  await expect(page).toHaveURL(/\/financeiro$/);
});

test("Resumo do Financeiro mostra o saldo de cada conta e leva aos lançamentos dela", async ({ page }) => {
  await page.goto("/financeiro");
  await expect(page.getByRole("navigation", { name: "Caminho" })).toContainText("Financeiro");
  const accounts = page.getByRole("region", { name: "Contas" });
  const account = accounts.getByRole("link", { name: new RegExp(`^${E2E_ACCOUNTS[0]} -?R\\$`) });
  await expect(account).toContainText("R$");
  await page.screenshot({ path: process.env.SHOT_FINANCE ?? "test-results/resumo-financeiro.png", fullPage: true });
  await account.click();
  await expect(page).toHaveURL(/\/financeiro\/lancamentos\/movimentacoes\?conta=[0-9a-f-]{36}&de=/);
});

test("Início registra entrega e passagem pelos avisos", async ({ page }) => {
  const name = uniqueName("Transição no Início");
  const id = psql(`
    with a as (
      insert into public.associates(group_id, name, branch, birth_date, promise_date, joined_on)
      select m.group_id, ${literal(name)}, 'escoteiro', (current_date - interval '15 years 4 months')::date,
        (current_date - interval '3 years 5 months')::date, (current_date - interval '3 years 5 months')::date
      from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)}
      returning id, group_id, joined_on
    )
    insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason)
    select group_id, id, joined_on, 'entrada', 'Cadastro' from a returning associate_id;
  `);

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/?avisos=grupo");
    const stars = page.getByRole("region", { name: "Estrelas de atividade a entregar" });
    await stars.getByRole("button", { name: `Ações de ${name}` }).click();
    await expect(page.getByRole("menuitem", { name: "Ver vida escoteira" })).toHaveAttribute(
      "href",
      `/associados/${id}/vida-escoteira`,
    );
    await page.getByRole("menuitem", { name: "Registrar entrega…" }).click();
    const delivery = page.getByRole("dialog", { name: /Entrega da/ });
    await expect(delivery).toContainText(name);
    await delivery.getByRole("button", { name: "Registrar entrega" }).click();
    await expect(page.getByText(/Certificado da \d+ª estrela entregue/)).toBeVisible();
    await expect(stars.getByRole("button", { name: `Ações de ${name}` })).toHaveCount(0);

    await page.setViewportSize({ width: 1440, height: 900 });
    const transitions = page.getByRole("region", { name: "Transição de ramo" });
    await expect(transitions.getByRole("button", { name: "Registrar passagem…" })).toHaveCount(0);
    const row = transitions.getByRole("listitem").filter({ hasText: name });
    const link = row.getByRole("link");
    const more = row.getByRole("button", { name: `Ações de ${name}` });
    const background = () => row.evaluate((element) => getComputedStyle(element).backgroundColor);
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
    await expect(transitions.getByRole("button", { name: `Ações de ${name}` })).toHaveCount(0);
    await expect(page).toHaveURL(/\/\?avisos=grupo$/);
  } finally {
    psql(`delete from public.associate_movements where associate_id = ${literal(id)};
      delete from public.associates where id = ${literal(id)};`);
  }
});

test("Vencimentos de registro usa as configurações do Financeiro e abre os controles", async ({ page }) => {
  const name = uniqueName("Registro");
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
      insert into public.associates (group_id, name, branch, joined_on)
      values (${literal(group)}, ${literal(name)}, 'escoteiro', current_date - 400)
      returning id, group_id
    )
    insert into public.control_statuses (group_id, associate_id, item_id, status, status_date, valid_until)
    select a.group_id, a.id, i.id, 'ok', current_date - 400, current_date - 1
    from a join public.control_items i on i.group_id = a.group_id and i.name = 'Validade do registro'
    returning associate_id;`);

  try {
    await page.goto("/financeiro/configuracoes/mensalidades");
    const settings = page.getByRole("region", { name: "Registro escoteiro" });
    await settings.getByLabel("Valor do registro").fill("83,50");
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

    expect(
      psql(`select monthly_cents from public.fee_year_settings where group_id = ${literal(group)}
      and year in (${yearRange}) order by year;`),
    ).toBe("6450\n6750");

    const openFromHome = async (label: string) => {
      await page.goto("/");
      const row = page
        .getByRole("region", { name: "Vencimentos de registro" })
        .getByRole("listitem")
        .filter({ hasText: name });
      await row.getByText(name, { exact: true }).click({ button: "right" });
      await page.getByRole("menuitem", { name: label, exact: true }).click();
    };

    for (const [label, direction, category] of [
      ["Registrar renovação", "Saída (despesa)", /^2[.]1[.]5.*Registros$/],
      ["Receber pagamento", "Entrada (receita)", /^1[.]2.*Registros$/],
    ] as const) {
      await openFromHome(label);
      await expect(page.getByRole("heading", { name: label })).toBeVisible();
      await expect(page.getByRole("radio", { name: direction })).toBeChecked();
      await expect(page.getByLabel(/^Valor total/)).toHaveValue("83,50");
      const split = page.getByRole("group", { name: "Rubrica 1" });
      await expect(split.getByRole("combobox", { name: "Rubrica" })).toHaveValue(category);
      await expect(split.getByRole("combobox", { name: "Associado (opcional)" })).toHaveValue(name);
    }

    await openFromHome("Criar dívida");
    const debt = page.getByRole("dialog", { name: "Nova dívida" });
    await expect(debt.getByRole("combobox", { name: "Associado" })).toHaveValue(name);
    await expect(debt.getByRole("combobox", { name: "Rubrica" })).toHaveValue("1.2 Registros");
    await expect(debt.getByLabel("Valor")).toHaveValue("83,50");

    await openFromHome("Atualizar ano-base");
    const baseYear = page.getByRole("dialog", { name: "Ano-base do registro" });
    await expect(baseYear).toContainText(name);
    await baseYear.getByLabel("Ano", { exact: true }).fill("2027");
    await baseYear.getByRole("button", { name: "Salvar situação" }).click();
    await expect(baseYear).toHaveCount(0);
    expect(
      psql(
        `select value_year from public.control_statuses where associate_id = ${literal(id)} and value_year is not null;`,
      ),
    ).toBe("2027");

    await openFromHome("Atualizar validade");
    const validity = page.getByRole("dialog", { name: "Validade do registro" });
    await expect(validity).toContainText(name);
    const future = psql("select (current_date + 365)::text;");
    await validity.getByLabel("Data", { exact: true }).fill(future);
    await validity.getByRole("button", { name: "Salvar situação" }).click();
    await expect(
      page.getByRole("region", { name: "Vencimentos de registro" }).getByText(name, { exact: true }),
    ).toHaveCount(0);
  } finally {
    psql(`
      delete from public.associates where id = ${literal(id)};
      delete from public.fee_year_settings where group_id = ${literal(group)} and year in (${yearRange});
      insert into public.fee_year_settings select * from jsonb_populate_recordset(null::public.fee_year_settings, ${literal(previousYears)}::jsonb);
      delete from public.registration_settings where group_id = ${literal(group)};
      ${previous ? `insert into public.registration_settings select * from jsonb_populate_record(null::public.registration_settings, ${literal(previous)}::jsonb);` : ""}
    `);
  }
});
