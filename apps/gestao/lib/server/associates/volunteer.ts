import type { FunctionKind } from "@/lib/associates/controls";
import type { CheckMark } from "@/lib/associates/enrollment";
import {
  type VolunteerField,
  type VolunteerOrigin,
  type VolunteerOutcome,
  type VolunteerProgress,
} from "@/lib/associates/volunteer";
import { DataError, type Db } from "@/lib/server/db";
import { one, rows, rpc, run, type Tx } from "@/lib/server/pg/db";
import { writeControls, type ControlWrite } from "./enrollment";
import type { FunctionInput } from "./functions";

// Assistente do POP 03: andamento em `volunteer_admissions` (leitura pela RLS do Associados; escrita só pelas funções
// auditadas volunteer_*). O que também muda no cadastro, nas funções ou no Controle de dados vai na mesma transação.

export type VolunteerMark = CheckMark & { byLabel: string | null };

export type Volunteer = VolunteerProgress & {
  id: string;
  /** Nulo enquanto é candidato sem cadastro. */
  associateId: string | null;
  name: string;
  birthDate: string | null;
  intendedKind: FunctionKind | null;
  intendedTitle: string | null;
  marks: Record<string, VolunteerMark>;
  boardApprovedOn: string | null;
  supervisor: string | null;
  supervisorId: string | null;
  note: string | null;
  startedAt: string;
  startedBy: string | null;
  finishedAt: string | null;
  outcome: VolunteerOutcome | null;
};

type Row = {
  id: string;
  associate_id: string | null;
  name: string;
  birth_date: string | null;
  origin: VolunteerOrigin;
  intended_kind: FunctionKind | null;
  intended_title: string | null;
  interview_on: string;
  enrolled_on: string | null;
  marks: Record<string, { at: string; by: string | null; note?: string | null; by_label: string | null }> | null;
  medical_due_on: string | null;
  board_approved_on: string | null;
  function_id: string | null;
  supervisor_id: string | null;
  supervisor: string | null;
  trial_start: string | null;
  trial_end: string | null;
  note: string | null;
  started_at: string;
  started_by: string | null;
  finished_at: string | null;
  outcome: VolunteerOutcome | null;
};

const SELECT = (sql: Tx) => sql`
  select v.id, v.associate_id, coalesce(a.name, v.candidate_name) as name,
    a.birth_date::text as birth_date, v.origin, v.intended_kind, v.intended_title,
    v.interview_on::text, v.enrolled_on::text, v.medical_due_on::text, v.board_approved_on::text, v.function_id,
    v.supervisor_id, s.name as supervisor, v.trial_start::text, v.trial_end::text, v.note, v.started_at::text, v.finished_at::text, v.outcome,
    public.enrollment_actor_label(v.group_id, v.started_by) as started_by,
    (select jsonb_object_agg(t.k, t.v || jsonb_build_object('by_label',
        public.enrollment_actor_label(v.group_id, nullif(t.v->>'by', '')::uuid)))
      from jsonb_each(v.checks) t(k, v)) as marks
  from public.volunteer_admissions v
  left join public.associates a on a.id = v.associate_id
  left join public.associates s on s.id = v.supervisor_id`;

const toVolunteer = (row: Row): Volunteer => ({
  id: row.id,
  associateId: row.associate_id,
  name: row.name,
  birthDate: row.birth_date,
  origin: row.origin,
  intendedKind: row.intended_kind,
  intendedTitle: row.intended_title,
  interviewOn: row.interview_on,
  enrolledOn: row.enrolled_on,
  marks: Object.fromEntries(
    Object.entries(row.marks ?? {}).map(([key, mark]) => [
      key,
      { at: mark.at, by: mark.by, note: mark.note ?? null, byLabel: mark.by_label },
    ]),
  ),
  medicalDueOn: row.medical_due_on,
  boardApprovedOn: row.board_approved_on,
  functionId: row.function_id,
  supervisorId: row.supervisor_id,
  supervisor: row.supervisor,
  trialStart: row.trial_start,
  trialEnd: row.trial_end,
  note: row.note,
  startedAt: row.started_at,
  startedBy: row.started_by,
  finishedAt: row.finished_at,
  outcome: row.outcome,
});

export async function get(db: Db, groupId: string, id: string): Promise<Volunteer | null> {
  const row = await one<Row>(db, (sql) => sql`${SELECT(sql)} where v.group_id = ${groupId} and v.id = ${id}`);
  return row ? toVolunteer(row) : null;
}

/** Inscrições de um associado como voluntário, a em andamento primeiro. */
export async function ofAssociate(db: Db, groupId: string, associateId: string): Promise<Volunteer[]> {
  const list = await rows<Row>(
    db,
    (sql) => sql`${SELECT(sql)} where v.group_id = ${groupId} and v.associate_id = ${associateId}
      order by v.finished_at is null desc, v.started_at desc limit 20`,
  );
  return list.map(toVolunteer);
}

/** Em andamento no grupo; quem se desligou depois de cadastrado sai da lista. */
export async function open(db: Db, groupId: string): Promise<Volunteer[]> {
  const list = await rows<Row>(
    db,
    (sql) => sql`${SELECT(sql)} where v.group_id = ${groupId} and v.finished_at is null
      and (v.enrolled_on is null or a.active) order by v.interview_on, v.started_at limit 200`,
  );
  return list.map(toVolunteer);
}

export type StartInput = {
  associateId: string | null;
  name: string;
  origin: VolunteerOrigin;
  kind: FunctionKind | null;
  title: string | null;
  interviewOn: string;
  checks: string[];
};

export async function start(db: Db, groupId: string, input: StartInput): Promise<string> {
  return rpc(db, "volunteer_start", {
    p_group_id: groupId,
    p_associate_id: input.associateId as string,
    p_name: input.name,
    p_origin: input.origin,
    p_kind: input.kind as FunctionKind,
    p_title: input.title as string,
    p_interview_on: input.interviewOn,
    p_checks: input.checks,
  });
}

export async function check(
  db: Db,
  groupId: string,
  input: { volunteer: Volunteer; key: string; done: boolean; note: string | null; control: ControlWrite | null },
): Promise<void> {
  const { volunteer, control } = input;
  await run(db, async (sql) => {
    await sql`select public.volunteer_check(${volunteer.id}::uuid, ${input.key}, ${input.done}, ${input.note})`;
    if (input.done && control && volunteer.enrolledOn && volunteer.associateId)
      await writeControls(sql, groupId, volunteer.associateId, [control], "adulto");
  });
}

export async function set(db: Db, id: string, fields: Partial<Record<VolunteerField | "note", string | null>>) {
  await rpc(db, "volunteer_set", { p_id: id, p_fields: fields });
}

/** Passo Cadastro: cria o adulto, traz o desligado de volta ou passa o pioneiro ao ramo Adulto, e liga o andamento. */
export async function enroll(
  db: Db,
  groupId: string,
  volunteer: Volunteer,
  input: { name: string; birthDate: string; joinedOn: string },
): Promise<void> {
  await run(db, async (sql) => {
    let associateId = volunteer.associateId;
    if (associateId) {
      const [person] = await sql`select promise_date::text, joined_on::text, notes, nickname from public.associates
        where id = ${associateId} and group_id = ${groupId}`;
      if (!person) throw new DataError("Associado não encontrado.");
      // o registro muda antes do reingresso: a entrada de um provisório gravaria o prazo de 30 dias
      await sql`select public.associates_update(${associateId}::uuid, ${input.name}, ${input.birthDate}::date,
        ${person.promise_date}::date, ${person.joined_on}::date, ${person.notes},
        'definitivo'::public.associate_registration, ${person.nickname}, 'adulto'::public.scout_branch, null::uuid, null::uuid)`;
      if (volunteer.origin === "retorno")
        await sql`select public.associates_rejoin(${associateId}::uuid, ${input.joinedOn}::date, ${"Retorno (POP 03)"})`;
    } else {
      const [created] = await sql`
        select public.associates_create(${groupId}::uuid, ${input.name}, 'adulto'::public.scout_branch, null::uuid,
          null::uuid, ${input.birthDate}::date, null::date, ${input.joinedOn}::date, null) as id`;
      associateId = created!.id as string;
      await sql`select public.associates_update(${associateId}::uuid, ${input.name}, ${input.birthDate}::date,
        null::date, ${input.joinedOn}::date, null, 'definitivo'::public.associate_registration, null)`;
    }
    await sql`select public.volunteer_enroll(${volunteer.id}::uuid, ${associateId}::uuid)`;
  });
}

const addFunction = async (sql: Tx, associateId: string, input: FunctionInput): Promise<string> => {
  const [added] = await sql`select public.associates_add_function(p_associate_id => ${associateId}::uuid,
    p_kind => ${input.kind}::public.associate_function_kind, p_title => ${input.title}, p_started_on => ${input.startedOn}::date,
    p_section_id => ${input.sectionId}::uuid, p_elected => ${input.elected}) as id`;
  return added!.id as string;
};

export type TrialInput = {
  /** Função já cadastrada, ou a nova a criar; as duas nulas só com início futuro. */
  functionId: string | null;
  newFunction: FunctionInput | null;
  supervisorId: string;
  start: string;
  end: string;
  /** Itens "ATV" (com a validade) e "Início do estágio" do Controle de dados (só com `controle:editar`). */
  controls: ControlWrite[];
};

export async function trial(db: Db, groupId: string, volunteer: Volunteer, input: TrialInput): Promise<void> {
  const associateId = volunteer.associateId;
  if (!associateId) throw new DataError("Cadastre o voluntário no grupo antes de registrar a experiência.");
  await run(db, async (sql) => {
    const functionId = input.newFunction ? await addFunction(sql, associateId, input.newFunction) : input.functionId;
    await sql`select public.volunteer_trial(${volunteer.id}::uuid, ${functionId}::uuid, ${input.supervisorId}::uuid,
      ${input.start}::date, ${input.end}::date)`;
    await writeControls(sql, groupId, associateId, input.controls, "adulto");
  });
}

/** Conclui ou registra que não seguiu (candidato sem cadastro é apagado). */
export async function finish(db: Db, id: string, outcome: VolunteerOutcome): Promise<void> {
  await rpc(db, "volunteer_finish", { p_id: id, p_outcome: outcome });
}

export async function registrationPayment(
  db: Db,
  input: { id: string; date: string; paymentMethodId: string | null; paidCents: number; owedCents: number },
): Promise<void> {
  await rpc(db, "volunteer_registration_payment", {
    p_id: input.id,
    p_entry_date: input.date,
    p_payment_method_id: input.paymentMethodId as string,
    p_paid_cents: input.paidCents,
    p_owed_cents: input.owedCents,
  });
}
