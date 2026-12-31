import { expect, test, type Page } from "@playwright/test";
import { literal, psql } from "./support/db";
import { E2E_ADMIN_EMAIL, E2E_PREFIX } from "./support/env";

// Assistente do POP 03 (/associados/voluntarios), como o administrador E2E: da entrevista de um candidato ao cadastro e ao
// começo da experiência; candidato que não segue é apagado. Pessoas próprias, apagadas no fim.
test.describe.configure({ mode: "serial" });

const stamp = Date.now().toString(36);
const candidate = `${E2E_PREFIX} Vera voluntária ${stamp}`;
const dropout = `${E2E_PREFIX} Davi desiste ${stamp}`;
const tutor = `${E2E_PREFIX} Tutor voluntário ${stamp}`;
const pioneer = `${E2E_PREFIX} Pio pioneiro ${stamp}`;
const former = `${E2E_PREFIX} Rita retorno ${stamp}`;
const day = (days: number) => psql(`select (current_date + ${days})::date;`);

test.beforeAll(() => {
  psql(`
    begin;
    select set_config('request.jwt.claims', json_build_object('sub', u.id, 'role', 'authenticated')::text, true)
      from auth.users u where u.email = ${literal(E2E_ADMIN_EMAIL)};
    set local role authenticated;
    select public.associates_create((select m.group_id from public.memberships m where m.user_id = auth.uid()),
      ${literal(tutor)}, 'adulto', null, null, null, null, null, null);
    select public.associates_create((select m.group_id from public.memberships m where m.user_id = auth.uid()),
      ${literal(pioneer)}, 'pioneiro', null, null, (current_date - interval '20 years')::date, null,
      (current_date - interval '3 years')::date, null);
    select public.associates_create((select m.group_id from public.memberships m where m.user_id = auth.uid()),
      ${literal(former)}, 'adulto', null, null, (current_date - interval '40 years')::date, null,
      (current_date - interval '3 years')::date, null) as rita \\gset
    select public.associates_leave(:'rita', (current_date - interval '1 year')::date, 'Mudou de cidade');
    commit;`);
});

test.afterAll(() => {
  psql(`
    delete from public.volunteer_admissions where candidate_name in (${literal(candidate)}, ${literal(dropout)});
    delete from public.associates where name in (${[candidate, tutor, pioneer, former].map(literal).join(", ")});`);
});

test("da entrevista ao começo da experiência: cadastro, função, APF, ATV no Controle e conclusão", async ({ page }) => {
  await page.goto("/associados");
  await page.getByRole("button", { name: "Inscrever…" }).click();
  await expect(page.getByRole("menuitem", { name: "Jovem" })).toHaveAttribute("href", "/associados/inscricao/nova");
  await page.getByRole("menuitem", { name: "Voluntário" }).click();
  await expect(page).toHaveURL(/\/associados\/voluntarios\/nova$/);
  await page.getByLabel("Nome completo").fill(candidate);
  await page.getByRole("combobox", { name: /Função pretendida/ }).click();
  await page
    .getByRole("option", { name: /Diretor/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Guardar e continuar" }).click();
  await expect(page).toHaveURL(/\/associados\/voluntarios\/[0-9a-f-]{36}\?passo=materiais$/);
  const id = page.url().match(/voluntarios\/([0-9a-f-]{36})/)![1]!;
  const row = (column: string) => psql(`select ${column} from public.volunteer_admissions where id = ${literal(id)};`);
  const title = (name: string) => page.getByRole("heading", { name, level: 2 });
  const next = () => page.getByRole("button", { name: "Continuar", exact: true }).click();
  const mark = async (name: RegExp, key: string) => {
    await page.getByRole("checkbox", { name }).check();
    await expect.poll(() => row(`checks ? '${key}'`)).toBe("t");
  };

  await next();
  await expect(title("Seleção e requisitos prévios")).toBeVisible();
  await next();
  await expect(page.getByText("Antes de cadastrar, falta na Seleção:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cadastrar no grupo" })).toBeDisabled();
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await mark(/Decisão de ingresso favorável/, "v_ingresso");
  await page.getByLabel("Referência da decisão (opcional)").fill("Reunião de Diretoria");
  await page.getByLabel("Referência da decisão (opcional)").blur();
  await expect.poll(() => row("checks->'v_ingresso'->>'note'")).toBe("Reunião de Diretoria");
  const joined = day(-5);
  await page.getByLabel(/Data da decisão/).fill(joined);
  await expect.poll(() => row("board_approved_on")).toBe(joined);
  await mark(/Identidade e documentação/, "v_documentos");
  await mark(/Declaração de idoneidade/, "v_idoneidade");
  await mark(/Aprovação no curso de proteção/, "v_curso");
  await next();
  await page.getByLabel("Nascimento").fill(psql("select (current_date - interval '17 years')::date;"));
  await page.getByRole("button", { name: "Cadastrar no grupo" }).click();
  await expect(page.getByText(/ao menos 18 anos/)).toBeVisible();
  await page.getByLabel("Nascimento").fill("1990-05-10");
  await page.getByRole("button", { name: "Cadastrar no grupo" }).click();
  await expect(title("Registro e documentos")).toBeVisible();
  expect(
    psql(
      `select branch || ',' || registration || ',' || active || ',' || joined_on from public.associates where name = ${literal(candidate)};`,
    ),
  ).toBe(`adulto,definitivo,true,${joined}`);

  await mark(/Doc 06d/, "v_doc06d");
  await mark(/Aceites da UEB/, "v_aceites");
  await mark(/Registro efetivado no Paxtu/, "v_efetivado");
  await next();
  await expect(title("Pagamento do registro ou isenção")).toBeVisible();
  await next();
  await next();
  await expect(title("ATV e início da experiência")).toBeVisible();
  await mark(/ATV de experiência assinado/, "v_atv");
  await page.getByRole("combobox", { name: "Quem acompanha (APF)" }).fill(tutor);
  await page.getByRole("option", { name: new RegExp(tutor, "i") }).click();
  // término sugerido, três meses depois; "Continuar" grava, sem outro botão
  const end = psql("select (current_date + interval '3 months')::date;");
  await expect(page.getByLabel("Término")).toHaveValue(end);
  await next();
  await expect(title("Formação, Promessa e apoio")).toBeVisible();
  expect(row("trial_end")).toBe(end);
  expect(
    psql(`select s.status || ',' || s.valid_until from public.control_statuses s
      join public.control_items i on i.id = s.item_id join public.associates a on a.id = s.associate_id
      where a.name = ${literal(candidate)} and i.name = 'ATV';`),
  ).toBe(`ok,${end}`);
  expect(stage(candidate)).toBe(`pendente,${day(0)}`);
  expect(
    psql(`select t.name from public.training_profiles p join public.associates a on a.id = p.associate_id
      join public.associates t on t.id = p.advisor_id where a.name = ${literal(candidate)};`),
  ).toBe(tutor);

  // perto do término, o Início avisa que o ATV vence
  psql(`update public.control_statuses s set valid_until = current_date + 10 from public.control_items i, public.associates a
    where i.id = s.item_id and a.id = s.associate_id and i.name = 'ATV' and a.name = ${literal(candidate)};`);
  await page.goto("/?avisos=grupo");
  const expiries = page.getByRole("region", { name: "Vencimentos" });
  await expect(expiries.getByRole("link", { name: new RegExp(`${candidate}.*ATV`, "i") })).toBeVisible();
  await page.goto(`/associados/voluntarios/${id}?passo=formacao`);

  // voltar e continuar sem mudar nada não grava de novo
  const trials = () =>
    psql(
      `select count(*) from public.audit_events where action = 'enrollment.volunteer_trial' and details->>'admission_id' = ${literal(id)};`,
    );
  await page.getByRole("button", { name: "Voltar", exact: true }).click();
  await next();
  await expect(title("Formação, Promessa e apoio")).toBeVisible();
  expect(trials()).toBe("1");

  // retomável pela lista
  await page.goto("/associados/voluntarios/nova");
  await expect(page.getByRole("link", { name: new RegExp(candidate, "i") })).toBeVisible();
  await page.goto(`/associados/voluntarios/${id}?passo=conclusao`);
  await page.getByRole("button", { name: "Concluir", exact: true }).click();
  await expect(page).toHaveURL(/\/associados\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Inscrição de voluntário" })).toBeVisible();
  expect(row("outcome")).toBe("concluida");
});

test("candidato que não segue é apagado, com confirmação", async ({ page }) => {
  await page.goto("/associados/voluntarios/nova");
  await page.getByLabel("Nome completo").fill(dropout);
  await page.getByRole("button", { name: "Guardar e continuar" }).click();
  await page.getByRole("button", { name: "Não vai seguir" }).click();
  await page.getByRole("button", { name: "Excluir candidato" }).click();
  await expect(page).toHaveURL(/\/associados$/);
  expect(psql(`select count(*) from public.volunteer_admissions where candidate_name = ${literal(dropout)};`)).toBe(
    "0",
  );
});

/** Itens obrigatórios assinalados direto no banco: a tela deles é conferida no primeiro teste. */
const markRequired = (id: string) =>
  psql(`update public.volunteer_admissions set board_approved_on = current_date, checks = (select jsonb_object_agg(k, jsonb_build_object('at', now()))
    from unnest('{v_ingresso,v_documentos,v_idoneidade,v_curso,v_registro_anterior,v_doc06d,v_aceites,v_efetivado,v_atv}'::text[]) k)
    where id = ${literal(id)};`);

/** Item "Início do estágio" do Controle: situação e data. */
const stage = (name: string) =>
  psql(`select s.status || ',' || s.status_date from public.control_statuses s
    join public.control_items i on i.id = s.item_id join public.associates a on a.id = s.associate_id
    where a.name = ${literal(name)} and i.name = 'Início do estágio';`);

async function startExisting(page: Page, situation: RegExp, name: string) {
  await page.goto("/associados/voluntarios/nova");
  await page.getByRole("radio", { name: situation }).check();
  await page.getByRole("combobox", { name: "Cadastro no grupo" }).fill(name);
  await page.getByRole("option", { name: new RegExp(name, "i") }).click();
  await page.getByRole("combobox", { name: /Função pretendida/ }).click();
  await page
    .getByRole("option", { name: /Diretor/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Guardar e continuar" }).click();
  await expect(page).toHaveURL(/voluntarios\/[0-9a-f-]{36}\?passo=materiais$/);
  const id = page.url().match(/voluntarios\/([0-9a-f-]{36})/)![1]!;
  markRequired(id);
  await page.goto(`/associados/voluntarios/${id}?passo=cadastro`);
  await page.getByRole("button", { name: "Cadastrar no grupo" }).click();
  await expect(page.getByRole("heading", { name: "Registro e documentos" })).toBeVisible();
  return id;
}

test("retorno volta com o mesmo cadastro", async ({ page }) => {
  await startExisting(page, /Retorno ao grupo/, former);
  expect(
    psql(`select count(*) || ',' || bool_and(active) || ',' || min(registration::text) from public.associates
      where name = ${literal(former)};`),
  ).toBe("1,true,definitivo");
});

test("pioneiro passa a adulto; início marcado para depois só registra a função no dia", async ({ page }) => {
  const id = await startExisting(page, /Pioneiro do grupo/, pioneer);
  expect(psql(`select branch || ',' || active from public.associates where name = ${literal(pioneer)};`)).toBe(
    "adulto,true",
  );
  const formation = page.getByRole("heading", { name: "Formação, Promessa e apoio" });
  const hasFunction = () =>
    psql(`select function_id is not null from public.volunteer_admissions where id = ${literal(id)};`);
  await page.goto(`/associados/voluntarios/${id}?passo=experiencia`);
  await page.getByRole("combobox", { name: "Quem acompanha (APF)" }).fill(tutor);
  await page.getByRole("option", { name: new RegExp(tutor, "i") }).click();
  const later = day(40);
  await page.getByLabel("Início", { exact: true }).fill(later);
  await expect(page.getByLabel("Término")).toHaveValue(psql("select (current_date + 40 + interval '3 months')::date;"));
  await expect(page.getByText(/A função é registrada quando a experiência começar/)).toBeVisible();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(formation).toBeVisible();
  expect(stage(pioneer)).toBe(`pendente,${later}`);
  expect(hasFunction()).toBe("f");
  await page.goto(`/associados/voluntarios/${id}?passo=conclusao`);
  await expect(page.getByRole("button", { name: "Concluir", exact: true })).toBeDisabled();

  // chega o dia: reabre na experiência e a função entra com a data de início
  psql(`update public.volunteer_admissions set trial_start = current_date where id = ${literal(id)};`);
  await page.goto(`/associados/voluntarios/${id}?passo=experiencia`);
  await expect(page.getByText(/A experiência começou/)).toBeVisible();
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect(formation).toBeVisible();
  expect(hasFunction()).toBe("t");
  expect(stage(pioneer)).toBe(`pendente,${day(0)}`);
});
