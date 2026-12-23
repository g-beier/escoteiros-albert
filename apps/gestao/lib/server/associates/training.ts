import { presencePercent } from "@/lib/associates/attendance";
import {
  isActionKind,
  isCourseCategory,
  isParticipationStatus,
  isTrainingLine,
  sortLines,
  sortNeeds,
  trainingAlerts,
  type CoursePerson,
  type ParticipationStatus,
  type TrainingAction,
  type TrainingAdult,
  type TrainingAlerts,
  type TrainingCourse,
  type TrainingLine,
  type TrainingNeed,
} from "@/lib/associates/training";
import type { ScoutBranch } from "@/lib/associates/model";
import type { Db } from "@/lib/server/db";
import { rows, rpc, run } from "@/lib/server/pg/db";
import * as attendance from "./attendance";

// Plano de formação de adultos (Doc 19): leitura das tabelas training_* (RLS do Associados) e, para os cursos, da função
// training_year, que dá os eventos de Ações a quem só lê o Associados. Escritas pelas funções auditadas training_*.

type RawLine = { associate_id: string; line: string; branch: ScoutBranch | null; completed: number; course: number };
type RawNeed = Omit<TrainingNeed, "doneOn"> & { associate_id: string; done_on: string | null };

/** Todos os adultos do grupo (o plano mostra os de `inPlan`; os demais servem de APF e para incluir). */
export async function adults(db: Db, groupId: string, today: string): Promise<TrainingAdult[]> {
  return run(db, async (sql) => {
    const [people, lines, needs] = await Promise.all([
      sql`select a.id, a.name, nullif(a.nickname, '') as nickname, a.active,
            exists (select 1 from public.associate_functions f where f.associate_id = a.id
              and f.kind in ('escotista', 'dirigente') and (f.started_on is null or f.started_on <= ${today})
              and (f.ended_on is null or f.ended_on > ${today})) as acting,
            p.associate_id is not null as registered, p.advisor_id, p.notes
          from public.associates a left join public.training_profiles p on p.associate_id = a.id
          where a.group_id = ${groupId} and a.branch = 'adulto' order by a.name limit 10000`,
      sql`select associate_id, line, branch, completed, course from public.training_lines
          where group_id = ${groupId} order by position limit 100000`,
      sql`select id, associate_id, line, branch, level, title, done, done_on::text as done_on from public.training_needs
          where group_id = ${groupId} order by position limit 100000`,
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
    for (const { associate_id, done_on, ...need } of needs as unknown as RawNeed[])
      byId.get(associate_id)?.needs.push({ ...need, doneOn: done_on });
    return [...byId.values()].map((a) => ({ ...a, lines: sortLines(a.lines), needs: sortNeeds(a.needs) }));
  });
}

type RawCourse = {
  id: string;
  title: string;
  starts_on: string;
  ends_on: string | null;
  location: string | null;
  registration_until: string | null;
  date_pending: boolean;
  outcome: string | null;
  alternatives: { starts_on: string; ends_on: string | null }[];
  category: string;
  line: TrainingCourse["line"];
  branch: ScoutBranch | null;
  price_cents: number | null;
  people: (Omit<CoursePerson, "associateId" | "status"> & { associate_id: string; status: string })[];
};
const asStatus = (value: string): ParticipationStatus => (isParticipationStatus(value) ? value : "previsto");

export async function courses(db: Db, groupId: string, year: number): Promise<TrainingCourse[]> {
  const raw = (await rpc(db, "training_year", { p_group_id: groupId, p_year: year })) as unknown as RawCourse[];
  return raw.flatMap((c) =>
    isCourseCategory(c.category)
      ? [
          {
            id: c.id,
            title: c.title,
            category: c.category,
            line: c.line,
            branch: c.branch,
            startsOn: c.starts_on,
            endsOn: c.ends_on,
            location: c.location,
            registrationUntil: c.registration_until,
            datePending: c.date_pending,
            alternatives: c.alternatives.map((a) => ({ startsOn: a.starts_on, endsOn: a.ends_on })),
            canceled: c.outcome === "cancelado",
            priceCents: c.price_cents,
            people: c.people.map(({ associate_id, status, ...p }) => ({
              ...p,
              associateId: associate_id,
              status: asStatus(status),
            })),
          },
        ]
      : [],
  );
}

type RawAction = Omit<TrainingAction, "associateId" | "kind" | "status"> & {
  associate_id: string;
  kind: string;
  status: string;
};
/** Ações individuais do ano; `until`: também as previstas de anos anteriores (as vencidas do Início). */
export async function actions(
  db: Db,
  groupId: string,
  year: number,
  { until = false }: { until?: boolean } = {},
): Promise<TrainingAction[]> {
  const raw = await rows<RawAction>(
    db,
    (sql) => sql`
    select x.id, x.associate_id, a.name, nullif(a.nickname, '') as nickname, x.kind, x.title, x.line, x.branch, x.level,
      x.year, x.month, x.status, x.reason
    from public.training_actions x join public.associates a on a.id = x.associate_id
    where x.group_id = ${groupId}
      and (x.year = ${year} or (${until}::boolean and x.year < ${year} and x.status = 'previsto'))
    order by x.month nulls last, a.name, x.created_at limit 10000`,
  );
  return raw.map(({ associate_id, kind, status, ...rest }) => ({
    ...rest,
    associateId: associate_id,
    kind: isActionKind(kind) ? kind : "outra",
    status: asStatus(status),
  }));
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

/** Pendências do Início (DME): cursos do ano e do anterior, para a virada não esconder o que faltou confirmar. */
export async function alerts(db: Db, groupId: string, today: string): Promise<TrainingAlerts> {
  const year = Number(today.slice(0, 4));
  const [people, now, before, late] = await Promise.all([
    adults(db, groupId, today),
    courses(db, groupId, year),
    courses(db, groupId, year - 1),
    actions(db, groupId, year, { until: true }),
  ]);
  return trainingAlerts(people, [...before, ...now], late, today);
}

export type NeedInput = Pick<TrainingNeed, "line" | "branch" | "level" | "title" | "done" | "doneOn">;
export type AdultInput = { advisorId: string | null; notes: string | null; lines: TrainingLine[]; needs: NeedInput[] };

export async function saveAdult(db: Db, associateId: string, input: AdultInput) {
  await rpc(db, "training_adult_save", {
    p_associate_id: associateId,
    p_advisor_id: input.advisorId as string,
    p_notes: input.notes as string,
    p_lines: input.lines.map(({ line, branch, completed, course }) => ({ line, branch, completed, course })),
    p_needs: input.needs.map((n) => ({
      line: n.line,
      branch: n.branch,
      level: n.level,
      title: n.title,
      done: n.done,
      done_on: n.done ? n.doneOn : null,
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

export type ActionInput = Pick<
  TrainingAction,
  "associateId" | "kind" | "title" | "line" | "branch" | "level" | "year" | "month"
> & { id: string | null };
export const saveAction = (db: Db, a: ActionInput) =>
  rpc(db, "training_action_save", {
    p_id: a.id as string,
    p_associate_id: a.associateId,
    p_kind: a.kind,
    p_title: a.title,
    p_line: a.line as string,
    p_branch: a.branch as string,
    p_level: a.level as number,
    p_year: a.year,
    p_month: a.month as number,
  });
export const setActionStatus = (db: Db, id: string, status: ParticipationStatus, reason: string | null) =>
  rpc(db, "training_action_status_set", { p_id: id, p_status: status, p_reason: reason as string });
export const removeAction = (db: Db, id: string) => rpc(db, "training_action_delete", { p_id: id });
