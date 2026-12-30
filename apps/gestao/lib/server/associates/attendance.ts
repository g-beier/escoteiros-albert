import type {
  AdultMark,
  AdultMarkRow,
  AreaMember,
  AttendancePeriod,
  PersonHistory,
  Session,
  YouthMark,
  YouthMarkRow,
} from "@/lib/associates/attendance";
import type { Db } from "@/lib/server/db";
import type { Member } from "@/lib/server/session";
import { one, rows, rpc, run } from "@/lib/server/pg/db";

// Frequência (071): leituras de `attendance_*` (RLS: quem lê Associados); escritas só pelas funções auditadas
// attendance_* (`frequencia:lancar`).

export type YouthCellRef = { associate_id: string; section_id: string; day: string };
export type AdultCellRef = { session_id: string; associate_id: string };

/** Associados do grupo com o que a grade precisa da história: passagens e entradas/saídas. */
export async function histories(db: Db, groupId: string): Promise<PersonHistory[]> {
  return run(db, async (sql) => {
    const [people, moves, movements] = await Promise.all([
      sql`select id, name, nickname, branch, active, section_id, joined_on, left_on, transition_started_on
          from public.associate_profile_rows where group_id = ${groupId} order by name limit 10000`,
      sql`select m.associate_id, m.move_date, m.from_section_id, m.to_section_id, m.to_branch
          from public.associate_moves m where m.group_id = ${groupId} limit 100000`,
      sql`select m.associate_id, m.movement_date, m.kind
          from public.associate_movements m where m.group_id = ${groupId} limit 100000`,
    ]);
    const byPerson = new Map<string, PersonHistory>();
    for (const p of people)
      byPerson.set(p.id, { ...(p as unknown as Omit<PersonHistory, "moves" | "movements">), moves: [], movements: [] });
    for (const m of moves) byPerson.get(m.associate_id)?.moves.push(m as unknown as PersonHistory["moves"][number]);
    for (const m of movements)
      byPerson.get(m.associate_id)?.movements.push(m as unknown as PersonHistory["movements"][number]);
    return [...byPerson.values()];
  });
}

/** Marcas dos jovens e sábados sem atividade do ano. */
export async function youthYear(
  db: Db,
  groupId: string,
  year: number,
): Promise<{
  marks: YouthMarkRow[];
  offDays: { section_id: string; day: string }[];
  period: AttendancePeriod | null;
  /** OKs da DME no alerta de faltas: associado → último sábado visto. */
  acks: Map<string, string>;
}> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  return run(db, async (sql) => {
    const [marks, offDays, periods, acks] = await Promise.all([
      sql`select associate_id, section_id, day, mark, review_status from public.attendance_youth_marks
          where group_id = ${groupId} and day between ${from} and ${to} limit 200000`,
      sql`select section_id, day from public.attendance_section_off
          where group_id = ${groupId} and day between ${from} and ${to} limit 10000`,
      sql`select starts_on::text as "startsOn", ends_on::text as "endsOn" from public.attendance_periods
          where group_id = ${groupId} and year = ${year}`,
      sql`select associate_id, through_day::text as through_day from public.attendance_absence_acks
          where group_id = ${groupId} limit 10000`,
    ]);
    return {
      marks: [...marks] as unknown as YouthMarkRow[],
      offDays: [...offDays] as unknown as { section_id: string; day: string }[],
      period: (periods[0] as unknown as AttendancePeriod | undefined) ?? null,
      acks: new Map(acks.map((a) => [a.associate_id as string, a.through_day as string])),
    };
  });
}

/** Lançamentos de adultos do ano, as marcas deles e as áreas das Ações (para agrupar os dirigentes). */
export type UndatedSession = {
  id: string;
  label: string | null;
  event_id: string | null;
  provisional_day: string | null;
};
export type SessionEvent = { id: string; title: string; day: string | null; session_id: string | null };

export async function sessionEvents(db: Db, groupId: string, year: number): Promise<SessionEvent[]> {
  return rows(db, (sql) => sql`select * from public.attendance_session_events(${groupId}, ${year})`);
}

/** Eventos vinculados que o acesso atual pode alterar no Ações. */
/** Os eventos destes lançamentos que a pessoa pode mudar (`canEditEvent`). */
export async function editableSessionEvents(member: Member, sessionIds: string[]) {
  if (!member.can("acoes:criar") || !sessionIds.length) return [];
  return rows<{ session_id: string; event_id: string }>(
    member.db,
    (sql) => sql`
    select s.id as session_id, e.id as event_id
    from public.attendance_sessions s
    join public.task_events e on e.id = s.event_id and e.group_id = s.group_id
    join public.task_plans p on p.id = e.plan_id
    where s.group_id = ${member.groupId} and s.id = any(${sessionIds}::uuid[]) and p.status <> 'encerrado'
      and (${member.can("acoes:editar-eventos")} or p.status = 'rascunho' and (e.created_by = ${member.user.id}
        or exists (select 1 from public.tasks t where t.event_id = e.id and public.task_is_mine(t.id))))
  `,
  );
}

export async function linkSession(db: Db, groupId: string, eventId: string, sessionId: string | null) {
  return rpc(db, "attendance_session_link", { p_group_id: groupId, p_event_id: eventId, p_session_id: sessionId });
}

export async function adultYear(
  db: Db,
  groupId: string,
  year: number,
): Promise<{
  sessions: (Session & { event_id: string | null })[];
  undated: UndatedSession[];
  marks: AdultMarkRow[];
  areas: AreaMember[];
}> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  return run(db, async (sql) => {
    const [sessions, undated, marks, areas] = await Promise.all([
      sql`select id, day, label, position, event_id from public.attendance_sessions
          where group_id = ${groupId} and day between ${from} and ${to} order by day, position limit 2000`,
      sql`select * from public.attendance_provisional_sessions(${groupId}, ${year})`,
      sql`select m.session_id, m.associate_id, m.mark, m.note, m.review_status from public.attendance_adult_marks m
          join public.attendance_sessions s on s.id = m.session_id
          where m.group_id = ${groupId} and s.day between ${from} and ${to} limit 200000`,
      sql`select area_id, name, short, position, color, associate_id, members_from,
            section_id, member_position, to_json(member_order) as member_order
          from public.attendance_adult_areas(${groupId})`,
    ]);
    return {
      sessions: [...sessions] as unknown as (Session & { event_id: string | null })[],
      undated: [...undated] as unknown as UndatedSession[],
      marks: [...marks] as unknown as AdultMarkRow[],
      areas: [...areas] as unknown as AreaMember[],
    };
  });
}

export async function setYouth(db: Db, groupId: string, cells: YouthCellRef[], mark: YouthMark | null) {
  return rpc(db, "attendance_youth_set", { p_group_id: groupId, p_cells: cells, p_mark: mark });
}

export async function setAdult(db: Db, groupId: string, cells: AdultCellRef[], mark: AdultMark | null) {
  return rpc(db, "attendance_adult_set", { p_group_id: groupId, p_cells: cells, p_mark: mark });
}

/** Marcas atuais de células dos jovens (chamada do registro rápido: compara com o que a tela mostrou). */
export async function youthMarksAt(db: Db, groupId: string, sectionId: string, day: string, associateIds: string[]) {
  return run(db, async (sql) => {
    const rows = await sql`select associate_id, mark from public.attendance_youth_marks
      where group_id = ${groupId} and section_id = ${sectionId} and day = ${day}
        and associate_id = any(${associateIds}::uuid[])`;
    return new Map(rows.map((r) => [r.associate_id as string, r.mark as YouthMark]));
  });
}

/** Configuração da frequência: períodos de atividades por ano e o percentual a destacar nos adultos. */
export async function settings(
  db: Db,
  groupId: string,
): Promise<{ periods: (AttendancePeriod & { year: number })[]; adultHighlightPct: number | null }> {
  return run(db, async (sql) => {
    const [periods, rows] = await Promise.all([
      sql`select year, starts_on::text as "startsOn", ends_on::text as "endsOn" from public.attendance_periods
          where group_id = ${groupId} order by year`,
      sql`select adult_highlight_pct as pct from public.attendance_settings where group_id = ${groupId}`,
    ]);
    return {
      periods: [...periods] as unknown as (AttendancePeriod & { year: number })[],
      adultHighlightPct: (rows[0]?.pct as number | null | undefined) ?? null,
    };
  });
}

export async function setAdultNote(db: Db, groupId: string, cell: AdultCellRef, mark: AdultMark, note: string | null) {
  await rpc(db, "attendance_adult_note", {
    p_group_id: groupId,
    p_session_id: cell.session_id,
    p_associate_id: cell.associate_id,
    p_mark: mark,
    p_note: note,
  });
}
export async function setAdultHighlight(db: Db, groupId: string, pct: number | null) {
  await rpc(db, "attendance_settings_set", { p_group_id: groupId, p_adult_highlight_pct: pct });
}

/** Período de atividades dos jovens no ano (sem datas = o ano inteiro). */
export async function setPeriod(db: Db, groupId: string, year: number, period: AttendancePeriod | null) {
  await rpc(db, "attendance_period_set", {
    p_group_id: groupId,
    p_year: year,
    p_starts_on: period?.startsOn ?? null,
    p_ends_on: period?.endsOn ?? null,
  });
}

export async function setSectionOff(db: Db, sectionId: string, day: string, off: boolean) {
  await rpc(db, "attendance_section_off_set", { p_section_id: sectionId, p_day: day, p_off: off });
}

export async function saveSession(
  db: Db,
  groupId: string,
  id: string | null,
  day: string | null,
  label: string | null,
) {
  return rpc(db, "attendance_session_save", { p_group_id: groupId, p_id: id, p_day: day, p_label: label });
}

/** Um lançamento dos adultos, com o evento vinculado; `null` se não existe ou o acesso não o lê. */
export const session = (db: Db, groupId: string, id: string) =>
  one<{ day: string | null; label: string | null; event_id: string | null }>(
    db,
    (sql) => sql`select day, label, event_id from public.attendance_sessions
                 where id = ${id} and group_id = ${groupId}`,
  );

/** Põe o lançamento antes ou depois de outro da mesma data (as marcas vão junto). */
export async function moveSession(db: Db, groupId: string, id: string, target: string, place: "before" | "after") {
  await rpc(db, "attendance_session_move", { p_group_id: groupId, p_id: id, p_target: target, p_place: place });
}

export async function deleteSession(db: Db, id: string) {
  await rpc(db, "attendance_session_delete", { p_id: id });
}

export async function setReview(
  db: Db,
  groupId: string,
  youth: YouthCellRef[],
  adult: AdultCellRef[],
  status: "para_revisar" | "revisado",
) {
  return rpc(db, "attendance_review_set", { p_group_id: groupId, p_youth: youth, p_adult: adult, p_status: status });
}
