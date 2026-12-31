import { titleCasePt, upperCaseName } from "@geas/ui/lib/text";
import type { Db } from "@/lib/server/db";
import { isFillColor, type FillColor } from "@geas/ui/lib/fill-colors";
import { count, one, rows, rpc, where } from "@/lib/server/pg/db";
import { toParts, type PartRow } from "@/lib/server/tasks/events";
import {
  isAreaColor,
  isEventPendingField,
  isTaskPendingField,
  type CheckValue,
  type DueKind,
  type EventOutcome,
  type TaskOutcome,
  type TaskUnit,
  type Responsible,
  type TaskCadence,
  type TaskCheck,
  type TaskKind,
  type TaskOrigin,
  type TaskPendingField,
  type TaskRow,
  type TaskStage,
  type PlanStatus,
} from "@/lib/tasks/model";

// Ações e marcas de acompanhamento (032). Leitura pela visão `task_rows` (responsáveis já com nome curto, `mine`,
// `search_text`); escrita por `task_save`, `task_delete`, `task_check_set`.

type Raw = {
  id: string;
  plan_id: string;
  plan_year: number;
  plan_status: PlanStatus;
  kind: TaskKind;
  cadence: TaskCadence;
  title: string;
  short: string | null;
  event_id: string | null;
  event_title: string | null;
  event_short: string | null;
  event_theme: string | null;
  event_starts_on: string | null;
  event_ends_on: string | null;
  event_registration_until: string | null;
  event_organizer_id: string | null;
  starts_on: string | null;
  due_on: string | null;
  date_text: string | null;
  event_date_label: string | null;
  event_color: string | null;
  color: string | null;
  months: number[];
  remind_days: number | null;
  notes: string | null;
  position: number;
  created_by: string | null;
  responsibles: {
    associate_id: string | null;
    area_id: string | null;
    service?: boolean | null;
    label: string | null;
    name: string | null;
    color: string | null;
    section_id: string | null;
  }[];
  origins: { code: string | null; name: string | null; merged: string[] | null }[];
  section_ids: string[];
  unit: TaskUnit;
  group_line: boolean;
  stages: { id: string; label: string; starts_on: string; ends_on: string }[];
  due_kind: DueKind;
  people: { associate_id: string; name: string; nickname: string | null }[];
  mine: boolean;
  pending_fields: string[];
  event_pending_fields: string[];
  event_alternatives: { starts_on: string; ends_on: string | null }[];
  event_parts: PartRow[];
  review_status: string;
  outcome: TaskOutcome | null;
  outcome_note: string | null;
  outcome_on: string | null;
  event_outcome: EventOutcome | null;
  comments: number;
};

const toOrigin = (o: Raw["origins"][number]): TaskOrigin =>
  o.code ? { kind: "indicador", code: o.code, merged: o.merged ?? [] } : { kind: "outra", name: o.name ?? "" };

const toResponsible = (r: Raw["responsibles"][number]): Responsible => ({
  associateId: r.associate_id,
  areaId: r.area_id,
  service: !!r.service,
  label: r.associate_id ? titleCasePt(r.label ?? "?") : (r.label ?? "?"),
  name: r.associate_id ? upperCaseName(r.name ?? "?") : (r.name ?? "?"),
  color: isAreaColor(r.color) ? r.color : null,
  sectionId: r.section_id,
});

const toTask = (r: Raw): TaskRow => ({
  id: r.id,
  planId: r.plan_id,
  planYear: Number(r.plan_year),
  planStatus: r.plan_status,
  kind: r.kind,
  cadence: r.cadence,
  title: r.title,
  short: r.short,
  eventId: r.event_id,
  eventTitle: r.event_title,
  eventShort: r.event_short,
  eventTheme: r.event_theme,
  eventStartsOn: r.event_starts_on,
  eventEndsOn: r.event_ends_on,
  eventRegistrationUntil: r.event_registration_until,
  eventOrganizerId: r.event_organizer_id,
  startsOn: r.starts_on,
  dueOn: r.due_on,
  dateText: r.date_text,
  eventDateLabel: r.event_date_label,
  eventColor: isFillColor(r.event_color) ? r.event_color : null,
  color: isFillColor(r.color) ? r.color : null,
  months: (r.months ?? []).map(Number),
  remindDays: r.remind_days === null ? null : Number(r.remind_days),
  notes: r.notes,
  position: Number(r.position),
  createdBy: r.created_by,
  responsibles: (r.responsibles ?? []).map(toResponsible),
  origins: (r.origins ?? []).map(toOrigin),
  sectionIds: r.section_ids ?? [],
  unit: r.unit,
  groupLine: r.group_line,
  stages: (r.stages ?? []).map((st) => ({ id: st.id, label: st.label, startsOn: st.starts_on, endsOn: st.ends_on })),
  dueKind: r.due_kind,
  people: (r.people ?? []).map((p) => ({ associateId: p.associate_id, name: p.name, nickname: p.nickname })),
  mine: r.mine,
  pendingFields: (r.pending_fields ?? []).filter(isTaskPendingField),
  eventPendingFields: (r.event_pending_fields ?? []).filter(isEventPendingField),
  eventAlternatives: (r.event_alternatives ?? []).map((a) => ({ startsOn: a.starts_on, endsOn: a.ends_on })),
  eventParts: toParts(r.event_parts),
  toReview: r.review_status === "para_revisar",
  outcome: r.outcome,
  outcomeNote: r.outcome_note,
  outcomeOn: r.outcome_on,
  eventOutcome: r.event_outcome,
  comments: Number(r.comments),
});

/** Ações de um plano (ou de todos os planos do grupo), na ordem do cadastro. Busca: todas as palavras. */
export async function list(
  db: Db,
  groupId: string,
  filter: { planId?: string | null; planIds?: string[]; q?: string | null; ids?: string[]; eventIds?: string[] } = {},
): Promise<TaskRow[]> {
  const words = (filter.q ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const raw = await rows<Raw>(
    db,
    (sql) => sql`
    select id, plan_id, plan_year, plan_status, kind, cadence, title, short, event_id, event_title, event_short, event_theme, event_starts_on,
      event_ends_on, event_registration_until, event_organizer_id, starts_on, due_on, date_text, months, remind_days,
      notes, position, created_by, responsibles, origins, section_ids, unit, group_line, stages, due_kind, people, mine,
      pending_fields, event_pending_fields, event_alternatives, event_parts, review_status, event_date_label,
      event_color, color, outcome, outcome_note, outcome_on, event_outcome, comments
    from public.task_rows
    ${where(sql, [
      sql`group_id = ${groupId}`,
      filter.planId ? sql`plan_id = ${filter.planId}` : null,
      filter.planIds ? sql`plan_id = any(${filter.planIds}::uuid[])` : null,
      filter.ids ? sql`id = any(${filter.ids}::uuid[])` : null,
      filter.eventIds ? sql`event_id = any(${filter.eventIds}::uuid[])` : null,
      ...words.map((w) => sql`search_text like ${`%${w}%`}`),
    ])}
    order by position, created_at`,
  );
  return raw.map(toTask);
}

export async function get(db: Db, groupId: string, id: string): Promise<TaskRow | null> {
  const [task] = await list(db, groupId, { ids: [id] });
  return task ?? null;
}

/** Marcas de acompanhamento das ações (de um plano ou das ações pedidas). */
export async function checks(db: Db, groupId: string, filter: { planId?: string; taskIds?: string[] }) {
  const raw = await rows<{
    task_id: string;
    period: string | null;
    stage_id: string | null;
    section_id: string | null;
    associate_id: string | null;
    value: CheckValue | null;
    done_on: string | null;
    note: string | null;
    marked_on: string;
    id: string;
    planned: boolean;
    review_status: string;
  }>(
    db,
    (sql) => sql`
    select c.id, c.planned, c.review_status, c.task_id, c.period, c.stage_id, c.section_id, c.associate_id, c.value, c.done_on, c.note,
      (c.updated_at at time zone 'America/Sao_Paulo')::date::text as marked_on
    from public.task_checks c
    ${where(sql, [
      sql`c.group_id = ${groupId}`,
      filter.planId ? sql`c.task_id in (select id from public.tasks where plan_id = ${filter.planId})` : null,
      filter.taskIds ? sql`c.task_id = any(${filter.taskIds}::uuid[])` : null,
    ])}`,
  );
  return raw.map((c): TaskCheck => ({
    taskId: c.task_id,
    period: c.period,
    stageId: c.stage_id,
    sectionId: c.section_id,
    associateId: c.associate_id,
    value: c.value,
    doneOn: c.done_on,
    note: c.note,
    markedOn: c.marked_on,
    id: c.id,
    planned: c.planned,
    toReview: c.review_status === "para_revisar",
  }));
}

/** Ações, eventos e marcas por revisar nos planos em andamento (os mesmos do Início), sem carregar as listas. */
export async function countToReview(db: Db, groupId: string, today: string): Promise<number> {
  return count(
    db,
    (sql) => sql`
    with plans as (
      select id from public.task_plans
      where group_id = ${groupId} and status <> 'encerrado' and starts_on <= ${today}
        and year >= extract(year from ${today}::date))
    select (select count(*) from public.tasks where plan_id in (select id from plans) and review_status = 'para_revisar')
      + (select count(*) from public.task_events where plan_id in (select id from plans) and review_status = 'para_revisar')
      + (select count(*) from public.task_checks c join public.tasks t on t.id = c.task_id
          where t.plan_id in (select id from plans) and c.review_status = 'para_revisar')`,
  );
}

export type TaskInput = {
  id: string | null;
  planId: string;
  kind: TaskKind;
  cadence: TaskCadence;
  title: string;
  short: string;
  eventId: string | null;
  startsOn: string | null;
  dueOn: string | null;
  dateText: string;
  eventDateLabel?: string | null;
  months: number[];
  sectionIds: string[];
  unit: TaskUnit;
  groupLine: boolean;
  stages: TaskStage[];
  people: string[];
  dueKind: DueKind;
  remindDays: number | null;
  notes: string;
  responsibles: ({ associateId: string } | { areaId: string } | { service: true })[];
  origins: TaskOrigin[];
  /** Campos a definir; nulo mantém os de antes. */
  pendingFields: TaskPendingField[] | null;
};

export async function save(db: Db, groupId: string, task: TaskInput): Promise<string> {
  return rpc(db, "task_save", {
    p_group_id: groupId,
    p_task_id: task.id,
    p_plan_id: task.planId,
    p_kind: task.kind,
    p_cadence: task.cadence,
    p_title: task.title,
    p_short: task.short,
    p_event_id: task.eventId,
    p_starts_on: task.startsOn,
    p_due_on: task.dueOn,
    p_date_text: task.dateText,
    p_months: task.months,
    p_section_ids: task.sectionIds,
    p_remind_days: task.remindDays,
    p_notes: task.notes,
    p_responsibles: task.responsibles.map((r) =>
      "associateId" in r ? { associate_id: r.associateId } : "areaId" in r ? { area_id: r.areaId } : { service: true },
    ),
    p_origins: task.origins,
    p_unit: task.unit,
    p_group_line: task.groupLine,
    p_people: task.people,
    p_due_kind: task.dueKind,
    p_stages: task.stages.map((st) => ({ id: st.id, label: st.label, starts_on: st.startsOn, ends_on: st.endsOn })),
    p_pending_fields: task.pendingFields,
    p_event_date_label: task.eventDateLabel,
  });
}

/** Cor da ação do mês no Calendário (null = a do primeiro responsável). */
export const setColor = (db: Db, id: string, color: FillColor | null) =>
  rpc(db, "task_color_set", { p_id: id, p_color: color ?? "" });

/** Cancela a ação ou desfaz (null). */
export const setOutcome = (db: Db, id: string, outcome: TaskOutcome | null, note: string | null) =>
  rpc(db, "task_outcome_set", { p_task_id: id, p_outcome: outcome, p_note: note ?? undefined });

export const remove = (db: Db, id: string) => rpc(db, "task_delete", { p_task_id: id });

export async function setCheck(
  db: Db,
  check: {
    taskId: string;
    period: string | null;
    stageId: string | null;
    sectionId: string | null;
    associateId: string | null;
    value: CheckValue | null;
    doneOn: string | null;
    note: string | null;
    /** Veio da fila sem sinal: fica para revisar mesmo gravada por quem revisa (050). */
    quick?: boolean;
  },
) {
  await rpc(db, "task_check_set", {
    p_task_id: check.taskId,
    p_period: check.period,
    p_section_id: check.sectionId,
    p_value: check.value,
    p_done_on: check.doneOn,
    p_note: check.note,
    p_associate_id: check.associateId,
    p_stage_id: check.stageId,
    p_quick: check.quick ?? false,
  });
}

/** Revisa ações, eventos e marcas (050); devolve quantos mudaram. */
export async function review(db: Db, groupId: string, ids: { tasks: string[]; events: string[]; checks: string[] }) {
  return Number(
    await rpc(db, "tasks_review", {
      p_group_id: groupId,
      p_task_ids: ids.tasks,
      p_event_ids: ids.events,
      p_check_ids: ids.checks,
    }),
  );
}

/**
 * A marca gravada hoje numa caixa (ou null), com o período normalizado como `task_check_set` (mês; nulo na única e
 * nas etapas). Usada pelo envio da fila sem sinal para ver se a caixa mudou desde que foi marcada.
 */
export async function currentCheck(
  db: Db,
  key: {
    taskId: string;
    period: string | null;
    stageId: string | null;
    sectionId: string | null;
    associateId: string | null;
  },
) {
  const row = await one<{ value: CheckValue | null; done_on: string | null; note: string | null }>(
    db,
    (sql) => sql`
    select c.value, c.done_on::text as done_on, c.note
    from public.task_checks c
    join public.tasks t on t.id = c.task_id
    where c.task_id = ${key.taskId}
      and c.period is not distinct from (case when t.cadence in ('unica', 'etapas') then null
        else date_trunc('month', ${key.period}::date)::date end)
      and c.stage_id is not distinct from ${key.stageId}::uuid
      and c.section_id is not distinct from ${key.sectionId}::uuid
      and c.associate_id is not distinct from ${key.associateId}::uuid`,
  );
  return row ? { value: row.value, doneOn: row.done_on, note: row.note } : null;
}
