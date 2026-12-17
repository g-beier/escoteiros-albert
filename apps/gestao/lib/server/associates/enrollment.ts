import type { ControlStatus } from "@/lib/associates/controls";
import type {
  CheckMark,
  EnrollmentField,
  EnrollmentFlow,
  EnrollmentModality,
  EnrollmentOrigin,
  EnrollmentOutcome,
} from "@/lib/associates/enrollment";
import type { Registration, ScoutBranch } from "@/lib/associates/model";
import type { Db } from "@/lib/server/db";
import { one, rows, rpc, run, type Tx } from "@/lib/server/pg/db";
import { attachFamily, type FamilyInput } from "./relatives";

// Assistente do POP 01: andamento em `associate_enrollments` (leitura pela RLS do Associados; escrita só pelas funções
// auditadas enrollment_*). A gravação do cadastro cria o associado (ou o reingresso), os familiares, as situações do
// Controle de dados (só para o Editor, como na matriz) e a inscrição, numa transação.

export type EnrollmentMark = CheckMark & { byLabel: string | null };

export type Enrollment = {
  id: string;
  associateId: string;
  flow: EnrollmentFlow;
  modality: EnrollmentModality;
  origin: EnrollmentOrigin;
  marks: Record<string, EnrollmentMark>;
  medicalDueOn: string | null;
  welcomeOn: string | null;
  boardApprovedOn: string | null;
  note: string | null;
  startedAt: string;
  startedBy: string | null;
  finishedAt: string | null;
  outcome: EnrollmentOutcome | null;
};

type Row = {
  id: string;
  associate_id: string;
  flow: EnrollmentFlow;
  modality: EnrollmentModality;
  origin: EnrollmentOrigin;
  marks: Record<string, { at: string; by: string | null; note?: string | null; by_label: string | null }> | null;
  medical_due_on: string | null;
  welcome_on: string | null;
  board_approved_on: string | null;
  note: string | null;
  started_at: string;
  started_by: string | null;
  finished_at: string | null;
  outcome: EnrollmentOutcome | null;
};

const COLUMNS = (sql: Tx) => sql`
  e.id, e.associate_id, e.flow, e.modality, e.origin, e.medical_due_on::text, e.welcome_on::text,
  e.board_approved_on::text, e.note, e.started_at::text, e.finished_at::text, e.outcome,
  public.enrollment_actor_label(e.group_id, e.started_by) as started_by,
  (select jsonb_object_agg(t.k, t.v || jsonb_build_object('by_label',
      public.enrollment_actor_label(e.group_id, nullif(t.v->>'by', '')::uuid)))
    from jsonb_each(e.checks) t(k, v)) as marks`;

const toEnrollment = (row: Row): Enrollment => ({
  id: row.id,
  associateId: row.associate_id,
  flow: row.flow,
  modality: row.modality,
  origin: row.origin,
  marks: Object.fromEntries(
    Object.entries(row.marks ?? {}).map(([key, mark]) => [
      key,
      { at: mark.at, by: mark.by, note: mark.note ?? null, byLabel: mark.by_label },
    ]),
  ),
  medicalDueOn: row.medical_due_on,
  welcomeOn: row.welcome_on,
  boardApprovedOn: row.board_approved_on,
  note: row.note,
  startedAt: row.started_at,
  startedBy: row.started_by,
  finishedAt: row.finished_at,
  outcome: row.outcome,
});

export async function get(db: Db, groupId: string, id: string): Promise<Enrollment | null> {
  const row = await one<Row>(
    db,
    (sql) =>
      sql`select ${COLUMNS(sql)} from public.associate_enrollments e where e.group_id = ${groupId} and e.id = ${id}`,
  );
  return row ? toEnrollment(row) : null;
}

/** Inscrições de um associado, as em andamento primeiro, depois as mais recentes. */
export async function ofAssociate(db: Db, groupId: string, associateId: string): Promise<Enrollment[]> {
  const list = await rows<Row>(
    db,
    (sql) => sql`select ${COLUMNS(sql)} from public.associate_enrollments e
      where e.group_id = ${groupId} and e.associate_id = ${associateId}
      order by e.finished_at is null desc, e.started_at desc limit 20`,
  );
  return list.map(toEnrollment);
}

export type OpenEnrollment = Enrollment & {
  name: string;
  branch: ScoutBranch;
  birthDate: string | null;
  registration: Registration;
  provisionalDueOn: string | null;
};

/** Inscrições em andamento do grupo (Início e lista), da mais antiga para a mais nova. */
export async function open(db: Db, groupId: string): Promise<OpenEnrollment[]> {
  const list = await rows<
    Row & {
      name: string;
      branch: ScoutBranch;
      birth_date: string | null;
      registration: Registration;
      provisional_due_on: string | null;
    }
  >(
    db,
    (sql) => sql`select ${COLUMNS(sql)}, a.name, a.branch, a.birth_date::text, a.registration,
        case when a.registration = 'provisorio' then public.associate_provisional_due_on(a.id)::text end as provisional_due_on
      from public.associate_enrollments e join public.associates a on a.id = e.associate_id
      where e.group_id = ${groupId} and e.finished_at is null and a.active
      order by e.started_at limit 200`,
  );
  return list.map((row) => ({
    ...toEnrollment(row),
    name: row.name,
    branch: row.branch,
    birthDate: row.birth_date,
    registration: row.registration,
    provisionalDueOn: row.provisional_due_on,
  }));
}

/** Situação do Controle de dados a gravar, pelo nome do item (itens que não existem ou não valem são ignorados). */
export type ControlWrite = { item: string; status: ControlStatus; date: string; note: string | null };

async function writeControls(sql: Tx, groupId: string, associateId: string, writes: ControlWrite[]) {
  for (const write of writes) {
    // jovens (o assistente é só deles) têm o público "jovem", também no Pioneiro
    const [item] = await sql`
      select i.id from public.control_items i
      join public.control_item_audiences a on a.item_id = i.id and a.audience = 'jovem'
      where i.group_id = ${groupId} and i.active and lower(trim(i.name)) = lower(${write.item})
      order by i.position limit 1`;
    if (!item) continue;
    await sql`select public.control_status_set(${associateId}::uuid, ${item.id}::uuid,
      ${write.status}::public.control_status, ${write.date}::date, null::date, ${write.note}, null::integer)`;
  }
}

export type EnrollInput = {
  /** Retorno: o cadastro desligado que volta (senão, cadastro novo). */
  existingId: string | null;
  name: string;
  nickname: string | null;
  birthDate: string;
  joinedOn: string;
  branch: ScoutBranch;
  sectionId: string | null;
  patrolId: string | null;
  notes: string | null;
  registration: EnrollmentModality;
  origin: EnrollmentOrigin;
  family: FamilyInput[];
  checks: string[];
  checkNotes: Record<string, string>;
  fields: Partial<Record<EnrollmentField | "note", string | null>>;
  /** Só com permissão no Controle de dados (Editor). */
  controls: ControlWrite[];
};

/**
 * Grava a inscrição: cadastro novo (ou reingresso, com o registro e a divisão de agora), familiares, situações do
 * Controle de dados e o andamento. Devolve os ids do associado e da inscrição.
 */
export async function enroll(
  db: Db,
  groupId: string,
  input: EnrollInput,
): Promise<{ associateId: string; enrollmentId: string }> {
  return run(db, async (sql) => {
    let associateId: string;
    if (input.existingId) {
      associateId = input.existingId;
      const [person] = await sql`select promise_date::text, joined_on::text from public.associates
        where id = ${associateId} and group_id = ${groupId}`;
      // o registro muda antes do reingresso: a entrada de um provisório grava o prazo de 30 dias
      await sql`select public.associates_update(${associateId}::uuid, ${input.name}, ${input.birthDate}::date,
        ${person?.promise_date ?? null}::date, ${person?.joined_on ?? null}::date, ${input.notes},
        ${input.registration}::public.associate_registration, ${input.nickname},
        ${input.branch}::public.scout_branch, ${input.sectionId}::uuid, ${input.patrolId}::uuid)`;
      await sql`select public.associates_rejoin(${associateId}::uuid, ${input.joinedOn}::date, ${"Retorno (POP 01)"})`;
    } else {
      const [created] = await sql`
        select public.associates_create(${groupId}::uuid, ${input.name}, ${input.branch}::public.scout_branch,
          ${input.sectionId}::uuid, ${input.patrolId}::uuid, ${input.birthDate}::date, null::date,
          ${input.joinedOn}::date, ${input.notes}) as id`;
      associateId = created!.id as string;
      if (input.registration !== "provisorio" || input.nickname) {
        await sql`select public.associates_update(${associateId}::uuid, ${input.name}, ${input.birthDate}::date,
          null::date, ${input.joinedOn}::date, ${input.notes},
          ${input.registration}::public.associate_registration, ${input.nickname})`;
      }
    }
    await attachFamily(sql, associateId, input.family);
    await writeControls(sql, groupId, associateId, input.controls);
    const [started] = await sql`select public.enrollment_start(${associateId}::uuid, 'inscricao',
      ${input.registration}, ${input.origin}, ${input.checks}::text[], ${sql.json(input.fields)}) as id`;
    const enrollmentId = started!.id as string;
    for (const [key, note] of Object.entries(input.checkNotes))
      if (note) await sql`select public.enrollment_check(${enrollmentId}::uuid, ${key}, true, ${note})`;
    return { associateId, enrollmentId };
  });
}

/** Abre a efetivação de um provisório (perfil, Início ou ao concluir a inscrição provisória). */
export async function startEffectuation(
  db: Db,
  associateId: string,
  fields: Partial<Record<EnrollmentField, string | null>>,
  origin: EnrollmentOrigin = "novo",
): Promise<string> {
  return rpc(db, "enrollment_start", {
    p_associate_id: associateId,
    p_flow: "efetivacao",
    p_modality: "provisorio",
    p_origin: origin,
    p_checks: [],
    p_fields: fields,
  });
}

/** Assinala (ou desmarca) um item; com `controls`, grava também o Controle de dados (Editor), na mesma transação. */
export async function check(
  db: Db,
  input: {
    groupId: string;
    associateId: string;
    id: string;
    key: string;
    done: boolean;
    note: string | null;
    controls: ControlWrite[];
  },
): Promise<void> {
  await run(db, async (sql) => {
    await sql`select public.enrollment_check(${input.id}::uuid, ${input.key}, ${input.done}, ${input.note})`;
    if (input.done) await writeControls(sql, input.groupId, input.associateId, input.controls);
  });
}

export async function set(db: Db, id: string, fields: Partial<Record<EnrollmentField | "note", string | null>>) {
  await rpc(db, "enrollment_set", { p_id: id, p_fields: fields });
}

export async function makeDefinitive(db: Db, id: string) {
  await rpc(db, "enrollment_make_definitive", { p_id: id });
}

/**
 * Conclui (ou registra a desistência). `follow`: inscrição provisória concluída abre a efetivação, levando o prazo da
 * ficha médica, para o andamento continuar até o definitivo.
 */
export async function finish(
  db: Db,
  enrollment: Pick<Enrollment, "id" | "associateId" | "medicalDueOn" | "origin">,
  outcome: EnrollmentOutcome,
  follow: boolean,
): Promise<string | null> {
  return run(db, async (sql) => {
    await sql`select public.enrollment_finish(${enrollment.id}::uuid, ${outcome})`;
    if (!follow) return null;
    const [started] = await sql`select public.enrollment_start(${enrollment.associateId}::uuid, 'efetivacao',
      'provisorio', ${enrollment.origin}, ${[]}::text[],
      ${sql.json({ medical_due_on: enrollment.medicalDueOn })}) as id`;
    return (started?.id as string) ?? null;
  });
}

/** Cadastros do grupo para conferir duplicidade (nome e nascimento), ativos e desligados. */
export async function people(
  db: Db,
  groupId: string,
): Promise<{ id: string; name: string; birth_date: string | null; active: boolean; branch: ScoutBranch }[]> {
  return rows(
    db,
    (sql) => sql`select id, name, birth_date::text, active, branch from public.associates
      where group_id = ${groupId} order by name limit 5000`,
  );
}

/** Nomes em quarentena (exclusão pedida), só para avisar. */
export async function quarantinedNames(db: Db, groupId: string): Promise<string[]> {
  const list = await rows<{ name: string }>(
    db,
    (sql) => sql`select q as name from public.associates_quarantined_names(${groupId}::uuid) q`,
  );
  return list.map((row) => row.name);
}

/** Pagamento do registro anotado no passo Pagamento: receita e/ou dívida na rubrica do registro, para revisar. */
export async function registrationPayment(
  db: Db,
  input: { id: string; date: string; paymentMethodId: string | null; paidCents: number; owedCents: number },
): Promise<string | null> {
  return (await rpc(db, "enrollment_registration_payment", {
    p_id: input.id,
    p_entry_date: input.date,
    p_payment_method_id: input.paymentMethodId as string,
    p_paid_cents: input.paidCents,
    p_owed_cents: input.owedCents,
  })) as string | null;
}

/** O que já foi lançado do registro do associado desde que a inscrição abriu (só para leitores do Financeiro). */
export type RegistrationLaunch = {
  kind: "pago" | "divida";
  id: string;
  date: string;
  amountCents: number;
  /** Dívida: quanto falta. */
  openCents: number | null;
  toReview: boolean;
};

export async function registrationLaunches(
  db: Db,
  groupId: string,
  associateId: string,
  since: string,
): Promise<RegistrationLaunch[]> {
  return rows<RegistrationLaunch>(
    db,
    (sql) => sql`
    with income as (select income_category_id as id from public.registration_settings where group_id = ${groupId})
    select 'pago' as kind, e.id, e.entry_date::text as date, s.amount_cents::int as "amountCents",
      null::int as "openCents", e.review_status = 'para_revisar' as "toReview", e.created_at as at
    from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
    where e.group_id = ${groupId} and s.associate_id = ${associateId} and s.category_id = (select id from income)
      and e.created_at >= ${since}::timestamptz
    union all
    select 'divida', d.id, d.debt_date::text, d.amount_cents::int, (d.amount_cents - d.paid_cents)::int, false,
      d.updated_at
    from public.debt_rows(${groupId}) d
    where d.associate_id = ${associateId} and d.category_id = (select id from income)
      and d.updated_at >= ${since}::timestamptz
    order by at`,
  );
}
