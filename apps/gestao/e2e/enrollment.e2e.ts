import { expect, test, type Page } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";

// Assistente do POP 01 (/associados/inscricao), como o administrador E2E: inscrição provisória de um menor com a mãe
// (cadastro, familiar e Controle de dados gravados juntos), andamento retomável, conclusão que abre a efetivação, e a
// efetivação até o definitivo. Também: visitante não grava nada, seção lotada pede autorização, desligado vira retorno.
// Seções e pessoas próprias, apagadas no fim.
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const openSection = `${E2E_PREFIX} Alcateia inscrição ${stamp}`;
const fullSection = `${E2E_PREFIX} Alcateia cheia ${stamp}`;
const youth = `${E2E_PREFIX} Lia inscrição ${stamp}`;
const mother = `${E2E_PREFIX} Mãe inscrição ${stamp}`;
const visitor = `${E2E_PREFIX} Visitante ${stamp} Silva`;
const former = `${E2E_PREFIX} Rui retorno ${stamp}`;
const filler = `${E2E_PREFIX} Lotação ${stamp}`;
const eightYearsAgo = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 8);
  return d.toISOString().slice(0, 10);
};
const birth = eightYearsAgo();

const asAdmin = (sql: string) =>
  psql(`
  begin;
  select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
    from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
  set local role authenticated;
  ${sql}
  commit;`);

test.beforeAll(() => {
  const gid = psql(
    `select m.group_id from public.memberships m join auth.users u on u.id = m.user_id where u.email = ${literal(E2E_ADMIN_EMAIL)};`,
  );
  asAdmin(`
    select public.create_section(${literal(gid)}, 'lobinho', ${literal(openSection)}) as aberta \\gset
    select public.create_section(${literal(gid)}, 'lobinho', ${literal(fullSection)}) as cheia \\gset
    select public.associates_create(${literal(gid)}, ${literal(filler)} || ' ' || n, 'lobinho', :'cheia', null,
      (current_date - interval '8 years')::date, null, (current_date - interval '1 year')::date, null)
      from generate_series(1, 24) n;
    select public.associates_create(${literal(gid)}, ${literal(former)}, 'lobinho', :'aberta', null,
      (current_date - interval '9 years')::date, null, (current_date - interval '2 years')::date, null) as rui \\gset
    select public.associates_leave(:'rui', (current_date - interval '1 year')::date, 'Mudou de cidade');`);
});

test.afterAll(() => {
  psql(`
    delete from public.relatives where name = ${literal(mother)};
    delete from public.associates where name in (${[youth, visitor, former].map(literal).join(", ")})
      or name like ${literal(`${filler}%`)};
    delete from public.sections where name in (${literal(openSection)}, ${literal(fullSection)});`);
});

const associateId = (name: string) => psql(`select id from public.associates where name = ${literal(name)};`);
const controlOf = (id: string, item: string) =>
  psql(`select s.status from public.control_statuses s join public.control_items i on i.id = s.item_id
    where s.associate_id = ${literal(id)} and i.name = ${literal(item)};`);

async function triage(page: Page, name: string, section: string, modality = "Provisório") {
  await page.goto("/associados/inscricao/nova");
  await page.getByLabel("Nome completo").fill(name);
  await page.getByLabel("Nascimento").fill(birth);
  await page.getByRole("radio", { name: new RegExp(modality) }).check();
  if (modality !== "Visitante") await page.getByRole("radio", { name: new RegExp(section) }).check();
}

test("inscrição provisória de um menor: grava cadastro, mãe e Controle, retoma e abre a efetivação", async ({
  page,
}) => {
  await triage(page, youth, openSection);
  await expect(page.getByText(/ramo sugerido: Lobinho/)).toBeVisible();
  const next = page.getByRole("button", { name: "Continuar" });
  await expect(next).toBeDisabled();
  await page.getByRole("checkbox", { name: /Registro no Paxtu consultado/ }).check();
  await next.click();

  await expect(page.getByRole("heading", { name: "Responsável legal e autorização" })).toBeVisible();
  await page.getByRole("button", { name: "Adicionar familiar" }).click();
  // um só campo: lista de familiares e associados, ou um nome novo
  const relative = page.getByRole("group", { name: "Familiar 1" }).getByRole("combobox", { name: "Nome" });
  await relative.fill(mother);
  await page.getByRole("option", { name: new RegExp(`Cadastrar novo familiar: ${mother}`, "i") }).click();
  await expect(page.getByText("Novo familiar: será cadastrado com este nome.")).toBeVisible();
  await page.getByRole("checkbox", { name: /Autorização prévia escrita/ }).check();
  await page.getByRole("checkbox", { name: /Responsável legal confirmado/ }).check();
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page.getByRole("heading", { name: "Documentação antes de participar" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Doc 08/ }).check();
  await page.getByRole("checkbox", { name: /Doc 06c/ }).check();
  await page.getByRole("checkbox", { name: /Doc 06d/ }).check();
  await page.getByLabel("Escolhas e restrições (opcional)").fill("Sem uso de imagem");
  await page.getByRole("checkbox", { name: /Doc 07/ }).check();
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page.getByRole("heading", { name: "Seção e cadastro" })).toBeVisible();
  await page.getByRole("button", { name: "Gravar a inscrição" }).click();
  await expect(page).toHaveURL(/\/associados\/inscricao\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Orientação inicial e finanças" })).toBeVisible();

  const id = associateId(youth);
  expect(psql(`select registration from public.associates where id = ${literal(id)};`)).toBe("provisorio");
  expect(
    psql(`select l.legal || ',' || l.financial from public.relative_links l join public.relatives r on r.id = l.relative_id
      where l.associate_id = ${literal(id)} and r.name = ${literal(mother)};`),
  ).toBe("true,true");
  expect(controlOf(id, "Dados individuais no Paxtu")).toBe("ok");
  expect(controlOf(id, "Termo de consentimento")).toBe("ok");
  expect(controlOf(id, "Ficha médica impressa")).toBe("pendente");

  // assinala e retoma: o item fica com quem e quando
  await page.getByRole("checkbox", { name: /Carta de boas-vindas/ }).check();
  await expect
    .poll(() =>
      psql(
        `select count(*) from public.associate_enrollments where associate_id = ${literal(id)} and checks ? 'carta';`,
      ),
    )
    .toBe("1");
  await page.goto(`${page.url().split("?")[0]}?passo=orientacao`);
  await expect(page.getByRole("checkbox", { name: /Carta de boas-vindas/ })).toBeChecked();
  await expect(page.getByText(/^por .* em \d{2}\/\d{2}\/\d{4}/).first()).toBeVisible();

  // pagamento do registro anotado no passo; sem a rubrica do registro configurada, diz onde configurar
  await expect(page.getByText("Falta escolher a rubrica de receita do registro em")).toBeVisible();

  // Início lista a inscrição em andamento
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Inscrições em andamento" })).toBeVisible();
  await page
    .getByRole("link", { name: new RegExp(youth, "i") })
    .first()
    .click();
  await expect(page).toHaveURL(/\/associados\/inscricao\//);

  await page.goto(`${page.url().split("?")[0]}?passo=comunicacao`);
  // concluir é um passo próprio, depois dos itens do último passo, com o botão no rodapé
  await expect(page.getByRole("button", { name: /Concluir/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Revisar e concluir" }).click();
  await expect(page.getByRole("heading", { name: "Conclusão" })).toBeVisible();
  // itens de qualquer passo, inclusive de antes do cadastro, se marcam aqui mesmo
  const paxtu = page.getByRole("checkbox", { name: /Registro provisório efetivado no Paxtu/ });
  await paxtu.check();
  await expect(paxtu).toBeChecked();
  await expect(page.getByRole("button", { name: "Imprimir" })).toBeVisible();
  await page.getByRole("button", { name: "Concluir e abrir o registro definitivo" }).click();
  await expect(page).toHaveURL(new RegExp(`/associados/${id}$`));
  // a ficha mostra as duas etapas do POP 01: inscrição concluída, registro definitivo em andamento
  const stages = page.getByRole("region", { name: "Inscrição pelo POP 01" }).getByRole("listitem");
  await expect(stages.filter({ hasText: "Etapa 1: Inscrição" })).toContainText(/Concluída em/);
  await expect(stages.filter({ hasText: "Etapa 2: Registro definitivo" })).toContainText(/Em andamento desde/);
  // quem lê o Financeiro vê as mensalidades na ficha; provisório não paga
  const fees = page.getByRole("region", { name: /^Mensalidades \d{4}$/ });
  await expect(fees.getByText("Registro provisório: não paga mensalidade até o registro definitivo.")).toBeVisible();
  await expect(fees.getByRole("link", { name: "Abrir em Mensalidades" })).toBeVisible();
});

test("efetivação: tornar definitivo tira o prazo do provisório", async ({ page }) => {
  const id = associateId(youth);
  await page.goto(`/associados/${id}`);
  await page.getByRole("link", { name: "Continuar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Continuidade após o provisório" })).toBeVisible();
  await page.getByRole("checkbox", { name: /Continuidade confirmada/ }).check();

  // pagamento do registro anotado no passo: receita para revisar + dívida, sem ir ao Financeiro
  const group = psql(`select group_id from public.associates where id = ${literal(id)};`);
  const previous = psql(`select to_jsonb(s) from public.registration_settings s where group_id = ${literal(group)};`);
  const income = psql(
    `select id from public.categories where group_id = ${literal(group)} and kind = 'receita' and active and parent_id is not null order by code limit 1;`,
  );
  const method = psql(
    `select name from public.payment_methods where group_id = ${literal(group)} and active order by name limit 1;`,
  );
  psql(`insert into public.registration_settings(group_id, amount_cents, income_category_id)
    values (${literal(group)}, 5000, ${literal(income)})
    on conflict (group_id) do update set amount_cents = 5000, income_category_id = excluded.income_category_id;`);
  try {
    await page.goto(`${page.url().split("?")[0]}?passo=pagamento`);
    const box = page.getByRole("region", { name: "Pagamento do registro" });
    await expect(box.getByLabel("Valor pago")).toHaveValue("50,00");
    await box.getByLabel("Valor pago").fill("30,00");
    await expect(box.getByLabel("Fica devendo")).toHaveValue("20,00");
    await box.getByRole("combobox", { name: "Forma de pagamento" }).click();
    await page.getByRole("option", { name: method, exact: true }).click();
    await box.getByRole("button", { name: "Lançar para revisar" }).click();
    await expect(page.getByText("Pagamento lançado para revisar.")).toBeVisible();
    await expect(box.getByText("R$ 30,00 pagos")).toBeVisible();
    await expect(box.getByText("R$ 20,00 em dívida")).toBeVisible();
    expect(
      psql(`select string_agg(e.review_status::text, ',') from public.ledger_entries e
        join public.entry_splits s on s.entry_id = e.id where s.associate_id = ${literal(id)};`),
    ).toBe("para_revisar");
    // o item do passo fica assinalado, com o resumo como acordo
    await expect(page.getByRole("checkbox", { name: /Pagamento do registro feito/ })).toBeChecked();
    await expect(page.getByLabel(/Acordos/)).toHaveValue(/R\$\s30,00 pagos em .*; R\$\s20,00 em dívida/);
    // a renovação na UEB continua no Financeiro, que volta para este passo (não para o Início)
    await page.getByRole("link", { name: "Registrar renovação na UEB" }).click();
    await expect(page).toHaveURL(/\/financeiro\/lancamentos\/novo\?.*voltar=/);
    await page.getByRole("navigation", { name: "Caminho" }).getByRole("link", { name: "Inscrição" }).click();
    await expect(page).toHaveURL(/\/associados\/inscricao\/[0-9a-f-]{36}\?passo=pagamento$/);
  } finally {
    psql(`
      delete from public.debts where associate_id = ${literal(id)};
      delete from public.ledger_entries where id in (select entry_id from public.entry_splits where associate_id = ${literal(id)});
      delete from public.registration_settings where group_id = ${literal(group)};
      ${previous ? `insert into public.registration_settings select * from jsonb_populate_record(null::public.registration_settings, ${literal(previous)}::jsonb);` : ""}`);
  }

  await page.goto(`${page.url().split("?")[0]}?passo=admissao`);
  await page.getByRole("button", { name: "Tornar o registro definitivo" }).click();
  await page.getByRole("button", { name: "Tornar definitivo" }).click();
  await expect
    .poll(() => psql(`select registration from public.associates where id = ${literal(id)};`))
    .toBe("definitivo");
  await expect(page.getByText("Registro definitivo no cadastro.")).toBeVisible();
  // definitivo hoje: as mensalidades contam a partir deste mês
  expect(
    psql(
      `select definitive_on = (now() at time zone 'America/Sao_Paulo')::date from public.associates where id = ${literal(id)};`,
    ),
  ).toBe("t");
});

test("familiar já no grupo: escolher da lista fica escolhido e deixa avançar", async ({ page }) => {
  await triage(page, `${E2E_PREFIX} Irmão ${stamp} Costa`, openSection);
  await page.getByRole("checkbox", { name: /Registro no Paxtu consultado/ }).check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Responsável legal e autorização" })).toBeVisible();
  await page.getByRole("button", { name: "Adicionar familiar" }).click();
  const relative = page.getByRole("group", { name: "Familiar 1" }).getByRole("combobox", { name: "Nome" });
  await relative.fill(`${filler} 1`);
  await page.getByRole("option", { name: new RegExp(`^${filler} 1 `, "i") }).click();
  await expect(relative).toHaveValue(new RegExp(`^${filler} 1`, "i"));
  await expect(page.getByText("Associado do grupo: fica ligado ao cadastro dele.")).toBeVisible();
  await page.getByRole("checkbox", { name: /Autorização prévia escrita/ }).check();
  await page.getByRole("checkbox", { name: /Responsável legal confirmado/ }).check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByRole("heading", { name: "Documentação antes de participar" })).toBeVisible();
});

test("visitante só orienta: nada gravado", async ({ page }) => {
  await triage(page, visitor, openSection, "Visitante");
  await page.getByRole("button", { name: "Seguir como visitante" }).click();
  await expect(page.getByRole("heading", { name: new RegExp("^Visita de", "i") })).toBeVisible();
  await page.getByRole("checkbox", { name: /Formulário de visita preenchido no Paxtu/ }).check();
  await page.getByRole("link", { name: "Concluir" }).click();
  await expect(page).toHaveURL(/\/associados$/);
  expect(psql(`select count(*) from public.associates where name = ${literal(visitor)};`)).toBe("0");
});

test("seção lotada pede autorização; desligado vira retorno", async ({ page }) => {
  await triage(page, `${E2E_PREFIX} Novo ${stamp} Souza`, fullSection);
  await page.getByRole("checkbox", { name: /Registro no Paxtu consultado/ }).check();
  await expect(page.getByText(/24\/24 · lotada/).first()).toBeVisible();
  const next = page.getByRole("button", { name: "Continuar" });
  await expect(next).toBeDisabled();
  await page.getByRole("checkbox", { name: "A Diretoria autorizou exceder o limite" }).check();
  await page.getByLabel("Quem autorizou e por quê").fill("Diretoria em reunião");
  await expect(next).toBeEnabled();

  await page.getByLabel("Nome completo").fill(former);
  await page
    .getByLabel("Nascimento")
    .fill(psql(`select birth_date from public.associates where name = ${literal(former)};`));
  await expect(page.getByText(/já foi do grupo/)).toBeVisible();
  await page.getByRole("button", { name: "É a mesma pessoa: retorno" }).click();
  await expect(page.getByRole("radio", { name: /Retorno ao grupo/ })).toBeChecked();
});
