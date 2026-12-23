import { presencePercent } from "@/lib/associates/attendance";
import {
  isParticipationStatus,
  isTrainingLine,
  sortLines,
  sortNeeds,
  trainingAlerts,
  type CoursePerson,
  type ParticipationStatus,
  type PlanAdult,
  type TrainingAdult,
  type TrainingAlerts,
  type TrainingCourse,
  type TrainingLine,
  type TrainingMark,
  type TrainingNeed,
} from "@/lib/associates/training";
import type { ScoutBranch } from "@/lib/associates/model";
import { DataError, type Db } from "@/lib/server/db";
import { one, rpc, run } from "@/lib/server/pg/db";
import * as attendance from "./attendance";

// Plano de formação de adultos (Doc 19): leitura das tabelas training_* (RLS do Associados) e, para os cursos, da função
// training_year, que dá os eventos de Ações a quem só lê o Associados. Escritas pelas funções auditadas training_*.

type RawLine = { associate_id: string; line: string; branch: ScoutBranch | null; completed: number; course: number };
type RawNeed = Omit<TrainingNeed, "doneOn" | "courses"> & {
  done_on: string | null;
  events: { id: string; reviewed: boolean }[];
};
const asNeed = ({ done_on, events, ...need }: RawNeed): TrainingNeed => ({
  ...need,
  doneOn: done_on,
  courses: events.map((e) => ({ eventId: e.id, reviewed: e.reviewed })),
});

/** Todos os adultos do grupo (o plano mostra os de `inPlan`; os demais servem de APF e para incluir). */
export async function adults(db: Db, groupId: string, today: string): Promise<TrainingAdult[]> {
  return run(db, async (sql) => {
    const [people, lines, needs] = await Promise.all([
      sql`select a.id, a.name, nullif(a.nickname, '') as nickname, a.active,
            exists (select 1 from public.associate_functions f where f.associate_id = a.id
              and f.kind in ('escotista', 'dirigente') and (f.started_on is null or f.started_on <= ${today})
              and (f.ended_on is null or f.ended_on > ${today})) as acting,
            p.associate_id is not null as registered, p.advisor_id, p.notes,
            coalesce(p.updated_at::text, '') as version
          from public.associates a left join public.training_profiles p on p.associate_id = a.id
          where a.group_id = ${groupId} and a.branch = 'adulto' order by a.name limit 10000`,
      sql`select associate_id, line, branch, completed, course from public.training_lines
          where group_id = ${groupId} order by position limit 100000`,
      sql`select n.id, n.associate_id, n.line, n.branch, n.level, n.title, n.done, n.done_on::text as done_on,
            n.month::text as month, coalesce((select jsonb_agg(jsonb_build_object('id', x.event_id, 'reviewed', x.reviewed) order by x.position)
              from public.training_need_events x where x.need_id = n.id), '[]'::jsonb) as events
          from public.training_needs n where n.group_id = ${groupId} order by n.position limit 100000`,
    ]);
    const byId = new Map<string, TrainingAdult>();
    for (const p of people)
      byId.set(p.id, {
        id: p.id,
        name: p.name,
        nickname: p.nickname,
        active: p.active,
        acting: p.acting,
        registered: p.registered,
        advisorId: p.advisor_id,
        notes: p.notes,
        version: p.version,
        lines: [],
        needs: [],
      });
    for (const l of lines as unknown as RawLine[])
      if (isTrainingLine(l.line))
        byId.get(l.associate_id)?.lines.push({
          line: l.line,
          branch: l.branch,
          completed: l.completed,
          course: l.course,
        });
    for (const { associate_id, ...need } of needs as unknown as (RawNeed & { associate_id: string })[])
      byId.get(associate_id)?.needs.push(asNeed(need));
    return [...byId.values()].map((a) => ({ ...a, lines: sortLines(a.lines), needs: sortNeeds(a.needs) }));
  });
}

type RawCourse = {
  id: string;
  title: string;
  short: string | null;
  starts_on: string;
  ends_on: string | null;
  location: string | null;
  registration_until: string | null;
  date_pending: boolean;
  outcome: string | null;
  tracked: boolean;
  alternatives: { starts_on: string; ends_on: string | null }[];
  price_cents?: number | null;
  people: (Pick<CoursePerson, "name" | "nickname" | "listed"> & {
    associate_id: string;
    status: string;
    reason?: string | null;
    funded?: boolean;
  })[];
};
const asStatus = (value: string): ParticipationStatus => (isParticipationStatus(value) ? value : "previsto");

const asCourses = (raw: RawCourse[]): TrainingCourse[] =>
  raw.map((c) => ({
    id: c.id,
    title: c.title,
    short: c.short,
    startsOn: c.starts_on,
    endsOn: c.ends_on,
    location: c.location,
    registrationUntil: c.registration_until,
    datePending: c.date_pending,
    alternatives: c.alternatives.map((a) => ({ startsOn: a.starts_on, endsOn: a.ends_on })),
    canceled: c.outcome === "cancelado",
    tracked: c.tracked,
    priceCents: c.price_cents ?? null,
    people: c.people.map(({ associate_id, status, reason, funded, ...p }) => ({
      ...p,
      associateId: associate_id,
      status: asStatus(status),
      reason: reason ?? null,
      funded: funded ?? false,
    })),
  }));

/** Os cursos de um ano, ou de todos (a previsão precisa das opções e do que ficou em aberto de outros anos). */
export async function courses(db: Db, groupId: string, year: number | null = null): Promise<TrainingCourse[]> {
  return asCourses(
    (await rpc(db, "training_year", { p_group_id: groupId, p_year: year as number })) as unknown as RawCourse[],
  );
}

type RawBoard = {
  people: (Pick<PlanAdult, "id" | "name" | "nickname" | "lines"> & { needs: RawNeed[] })[];
  courses: RawCourse[];
} | null;
/** O que o cartão "Plano de formação" do mês das Ações mostra, também a quem não lê o Associados. */
export async function board(db: Db, groupId: string): Promise<{ adults: PlanAdult[]; courses: TrainingCourse[] }> {
  const raw = (await rpc(db, "training_board", { p_group_id: groupId })) as unknown as RawBoard;
  return {
    adults: (raw?.people ?? []).map((a) => ({
      ...a,
      lines: a.lines.filter((l) => isTrainingLine(l.line)),
      needs: a.needs.map(asNeed),
    })),
    courses: asCourses(raw?.courses ?? []),
  };
}

/** Percentual de presença de cada adulto no ano e o percentual das Configurações › Frequência. */
export async function adultPresence(
  db: Db,
  groupId: string,
  year: number,
): Promise<{ percents: Map<string, number>; threshold: number | null }> {
  const [data, settings] = await Promise.all([
    attendance.adultYear(db, groupId, year),
    attendance.settings(db, groupId),
  ]);
  const marks = new Map<string, (typeof data.marks)[number]["mark"][]>();
  for (const m of data.marks) marks.set(m.associate_id, [...(marks.get(m.associate_id) ?? []), m.mark]);
  const percents = new Map<string, number>();
  for (const [id, list] of marks) {
    const percent = presencePercent(list);
    if (percent !== null) percents.set(id, percent);
  }
  return { percents, threshold: settings.adultHighlightPct };
}

/** Pendências do Início (DME), de todos os anos: a virada não esconde o que ficou sem marca. */
export async function alerts(db: Db, groupId: string, today: string): Promise<TrainingAlerts> {
  const [people, all] = await Promise.all([adults(db, groupId, today), courses(db, groupId)]);
  return trainingAlerts(people, all, today);
}

export type NeedInput = Pick<
  TrainingNeed,
  "id" | "line" | "branch" | "level" | "title" | "done" | "doneOn" | "month"
> & {
  eventIds: string[];
};
export type AdultInput = {
  advisorId: string | null;
  notes: string | null;
  lines: TrainingLine[];
  needs: NeedInput[];
  /** `version` do plano que a pessoa abriu: se mudou desde então, a gravação é recusada. */
  version: string;
};

export async function saveAdult(db: Db, associateId: string, input: AdultInput) {
  await rpc(db, "training_adult_save", {
    p_associate_id: associateId,
    p_advisor_id: input.advisorId as string,
    p_notes: input.notes as string,
    p_lines: input.lines.map(({ line, branch, completed, course }) => ({ line, branch, completed, course })),
    p_version: input.version,
    p_needs: input.needs.map((n) => ({
      id: n.id,
      line: n.line,
      branch: n.branch,
      level: n.level,
      title: n.title,
      done: n.done,
      done_on: n.done ? n.doneOn : null,
      month: n.month,
      events: n.eventIds,
    })),
  });
}
export const removeAdult = (db: Db, associateId: string) =>
  rpc(db, "training_adult_remove", { p_associate_id: associateId });

export const setParticipation = (
  db: Db,
  input: {
    eventId: string;
    associateId: string;
    status: ParticipationStatus;
    reason: string | null;
    funded: boolean;
  },
) =>
  rpc(db, "training_participation_set", {
    p_event_id: input.eventId,
    p_associate_id: input.associateId,
    p_status: input.status,
    p_reason: input.reason as string,
    p_funded: input.funded,
  });

export const setPrice = (db: Db, eventId: string, cents: number | null) =>
  rpc(db, "training_course_price_set", { p_event_id: eventId, p_price_cents: cents as number });

/** Situação, motivo e custeio gravados de uma pessoa num curso (sem registro = previsto). */
async function participation(db: Db, eventId: string, associateId: string) {
  const row = await one<{ status: string; reason: string | null; funded: boolean }>(
    db,
    (sql) => sql`select status, reason, funded from public.training_participations
      where event_id = ${eventId} and associate_id = ${associateId}`,
  );
  return { status: asStatus(row?.status ?? ""), reason: row?.reason ?? null, funded: row?.funded ?? false };
}
/** Muda só a situação (o custeio é o gravado) ou só o custeio (a situação é a gravada). */
export async function setStatus(
  db: Db,
  input: { eventId: string; associateId: string; status: ParticipationStatus; reason: string | null },
) {
  const { funded } = await participation(db, input.eventId, input.associateId);
  await setParticipation(db, { ...input, funded });
}
export async function setFunded(db: Db, eventId: string, associateId: string, funded: boolean) {
  const { status, reason } = await participation(db, eventId, associateId);
  await setParticipation(db, { eventId, associateId, status, reason, funded });
}

async function needNow(db: Db, needId: string) {
  const need = await one<{ done: boolean; month: string | null; events: string[] }>(
    db,
    (sql) => sql`select n.done, n.month::text as month,
        array(select x.event_id::text from public.training_need_events x where x.need_id = n.id order by x.position) as events
      from public.training_needs n where n.id = ${needId}`,
  );
  if (!need) throw new DataError("Esta necessidade não existe mais. Recarregue a página.");
  return need;
}
/** O que está gravado agora na caixa de uma marca, no formato de `value` e `base` (ver `rowMark`). */
export async function currentMark(db: Db, mark: TrainingMark): Promise<string> {
  if (mark.kind === "curso") return (await participation(db, mark.eventId, mark.associateId)).status;
  const need = await needNow(db, mark.needId);
  return mark.kind === "necessidade" ? (need.done ? "1" : "") : need.events.join(",");
}
export async function setMark(db: Db, mark: TrainingMark) {
  if (mark.kind === "curso") {
    if (!isParticipationStatus(mark.value) || mark.value === "nao_realizado") throw new DataError("Situação inválida.");
    await setStatus(db, { ...mark, status: mark.value, reason: null });
  } else if (mark.kind === "necessidade")
    await rpc(db, "training_need_mark", { p_need_id: mark.needId, p_done: mark.value === "1" });
  else await planNeed(db, mark.needId, mark.value.split(",").filter(Boolean), (await needNow(db, mark.needId)).month);
}
export const planNeed = (db: Db, needId: string, eventIds: string[], month: string | null) =>
  rpc(db, "training_need_plan", { p_need_id: needId, p_event_ids: eventIds, p_month: month as string });
export const reviewNeed = (db: Db, needId: string, eventId: string) =>
  rpc(db, "training_need_reviewed", { p_need_id: needId, p_event_id: eventId });
