import { isFillColor, type FillColor } from "@geas/ui/lib/fill-colors";
import type { Db } from "@/lib/server/db";
import { addDays, daysBetween } from "@/lib/tasks/dates";
import type { Holiday } from "@/lib/tasks/holidays";
import { rows, rpc, run, where } from "@/lib/server/pg/db";
import {
  isEventPendingField,
  type Booking,
  type DateOption,
  type EventPart,
  isPartMode,
  type EventPendingField,
  type EventRow,
  type EventOutcome,
} from "@/lib/tasks/model";

// Eventos (do grupo e de outros órgãos) e reservas de espaço (032).

type Raw = {
  id: string;
  plan_id: string;
  plan_year: number;
  organizer_id: string;
  organizer_name: string;
  organizer_short: string | null;
  external: boolean;
  organizer_position: number;
  title: string;
  short: string | null;
  starts_on: string;
  ends_on: string | null;
  time_text: string | null;
  location: string | null;
  theme: string | null;
  super_saturday: boolean;
  registration_until: string | null;
  link: string | null;
  notes: string | null;
  created_by: string | null;
  section_ids: string[];
  pending_fields: string[];
  alternatives: { starts_on: string; ends_on: string | null }[];
  parts: PartRow[];
  review_status: string;
  outcome: EventOutcome | null;
  color: string | null;
  holiday: boolean;
};

export type PartRow = { mode: string; starts_on: string; ends_on: string | null; location: string };

export const toParts = (rows: PartRow[] | null): EventPart[] =>
  (rows ?? []).flatMap((p) =>
    isPartMode(p.mode) ? [{ mode: p.mode, startsOn: p.starts_on, endsOn: p.ends_on, location: p.location ?? "" }] : [],
  );

const toEvent = (e: Raw): EventRow => ({
  id: e.id,
  planId: e.plan_id,
  planYear: Number(e.plan_year),
  organizerId: e.organizer_id,
  organizerName: e.organizer_name,
  organizerShort: e.organizer_short,
  external: e.external,
  organizerPosition: Number(e.organizer_position),
  title: e.title,
  short: e.short,
  startsOn: e.starts_on,
  endsOn: e.ends_on,
  timeText: e.time_text,
  location: e.location,
  theme: e.theme,
  superSaturday: e.super_saturday,
  registrationUntil: e.registration_until,
  link: e.link,
  notes: e.notes,
  createdBy: e.created_by,
  sectionIds: e.section_ids ?? [],
  pendingFields: (e.pending_fields ?? []).filter(isEventPendingField),
  alternatives: (e.alternatives ?? []).map((a) => ({ startsOn: a.starts_on, endsOn: a.ends_on })),
  parts: toParts(e.parts),
  toReview: e.review_status === "para_revisar",
  outcome: e.outcome,
  color: isFillColor(e.color) ? e.color : null,
  holiday: e.holiday,
});

export async function list(
  db: Db,
  groupId: string,
  filter: { planId?: string | null; ids?: string[]; from?: string; to?: string } = {},
): Promise<EventRow[]> {
  const raw = await rows<Raw>(
    db,
    (sql) => sql`
    select * from public.task_event_rows
    ${where(sql, [
      sql`group_id = ${groupId}`,
      filter.planId ? sql`plan_id = ${filter.planId}` : null,
      filter.ids ? sql`id = any(${filter.ids}::uuid[])` : null,
      filter.from ? sql`coalesce(ends_on, starts_on) >= ${filter.from}` : null,
      filter.to ? sql`starts_on <= ${filter.to}` : null,
    ])}
    order by starts_on, organizer_position, title`,
  );
  return raw.map(toEvent);
}

export async function get(db: Db, groupId: string, id: string) {
  const [event] = await list(db, groupId, { ids: [id] });
  return event ?? null;
}

export type EventInput = {
  id: string | null;
  planId: string;
  organizerId: string;
  title: string;
  short: string;
  startsOn: string;
  endsOn: string | null;
  timeText: string;
  location: string;
  theme: string;
  registrationUntil: string | null;
  link: string;
  notes: string;
  sectionIds: string[];
};

/** O mesmo evento começando em `day`, com a mesma duração (sem partes nem alternativas); o resto fica como está. */
export const onDay = (event: EventRow, day: string): EventInput => ({
  id: event.id,
  planId: event.planId,
  organizerId: event.organizerId,
  title: event.title,
  short: event.short ?? "",
  startsOn: day,
  endsOn: event.endsOn && addDays(event.endsOn, daysBetween(event.startsOn, day)),
  timeText: event.timeText ?? "",
  location: event.location ?? "",
  theme: event.theme ?? "",
  registrationUntil: event.registrationUntil,
  link: event.link ?? "",
  notes: event.notes ?? "",
  sectionIds: event.sectionIds,
});

export async function save(db: Db, groupId: string, e: EventInput, pending: EventPendingField[]): Promise<string> {
  // A data inicial e seu estado "a definir" precisam chegar juntos à Frequência.
  return run(db, async (sql) => {
    const [event] = await sql<{ id: string }[]>`select public.task_event_save(
      ${groupId}, ${e.id}, ${e.planId}, ${e.organizerId}, ${e.title}, ${e.short},
      ${e.startsOn}, ${e.endsOn}, ${e.timeText}, ${e.location}, ${e.theme},
      ${e.registrationUntil}, ${e.link}, ${e.notes}, ${e.sectionIds}::uuid[]
    ) as id`;
    await sql`select public.task_pending_set('evento', ${event.id}, ${pending}::text[])`;
    return event.id;
  });
}

export const remove = (db: Db, id: string, deleteTaskIds: string[] = []) =>
  rpc(db, "task_event_delete", { p_event_id: id, p_delete_task_ids: deleteTaskIds });

/** Datas alternativas de um evento (substitui a lista; vazia = só a data do evento). */
export const setAlternatives = (db: Db, id: string, dates: DateOption[]) =>
  rpc(db, "task_event_alternatives_set", {
    p_event_id: id,
    p_dates: dates.map((d) => ({ starts_on: d.startsOn, ends_on: d.endsOn })),
  });

/** Partes EAD / Presencial de um evento (substitui a lista; vazia = sem partes). */
export const setParts = (db: Db, id: string, parts: EventPart[]) =>
  rpc(db, "task_event_parts_set", {
    p_event_id: id,
    p_parts: parts.map((p) => ({ mode: p.mode, starts_on: p.startsOn, ends_on: p.endsOn, location: p.location })),
  });

/** Cor do evento no Calendário (null = a do responsável). */
export const setColor = (db: Db, id: string, color: FillColor | null) =>
  rpc(db, "task_event_color_set", { p_id: id, p_color: color ?? "" });

/** Data especial marcada (ou não) como feriado. */
export const setHoliday = (db: Db, id: string, on: boolean) =>
  rpc(db, "task_event_holiday_set", { p_id: id, p_on: on });

/** Feriados do período em qualquer plano: a margem do Calendário mostra o fim do ano anterior. */
export async function holidays(db: Db, groupId: string, from: string, to: string): Promise<Holiday[]> {
  const list = await rows<{ title: string; starts_on: string; ends_on: string | null }>(
    db,
    (sql) => sql`
    select title, starts_on, ends_on from public.task_events
    where group_id = ${groupId} and holiday and starts_on <= ${to} and coalesce(ends_on, starts_on) >= ${from}
    order by starts_on`,
  );
  return list.map((h) => ({ title: h.title, startsOn: h.starts_on, endsOn: h.ends_on }));
}

// Reservas ------------------------------------------------------------------------------------------------------------

export async function bookings(db: Db, groupId: string, range: { from: string; to: string }): Promise<Booking[]> {
  const raw = await rows<{
    id: string;
    space_id: string;
    booked_on: string;
    starts_at: string | null;
    ends_at: string | null;
    event_id: string | null;
    section_id: string | null;
    area_id: string | null;
    status: "pedido" | "confirmado";
    notes: string | null;
    created_by: string | null;
  }>(
    db,
    (sql) => sql`
    select id, space_id, booked_on, to_char(starts_at, 'HH24:MI') as starts_at, to_char(ends_at, 'HH24:MI') as ends_at,
      event_id, section_id, area_id, status, notes, created_by
    from public.task_space_bookings
    where group_id = ${groupId} and booked_on between ${range.from} and ${range.to}
    order by booked_on, starts_at nulls first`,
  );
  return raw.map((b) => ({
    id: b.id,
    spaceId: b.space_id,
    bookedOn: b.booked_on,
    startsAt: b.starts_at,
    endsAt: b.ends_at,
    eventId: b.event_id,
    sectionId: b.section_id,
    areaId: b.area_id,
    status: b.status,
    notes: b.notes,
    createdBy: b.created_by,
  }));
}

export type BookingInput = {
  id: string | null;
  spaceId: string;
  bookedOn: string;
  startsAt: string | null;
  endsAt: string | null;
  eventId: string | null;
  sectionId: string | null;
  areaId: string | null;
  notes: string;
};

export async function saveBooking(db: Db, groupId: string, b: BookingInput) {
  return rpc(db, "task_booking_save", {
    p_group_id: groupId,
    p_booking_id: b.id,
    p_space_id: b.spaceId,
    p_booked_on: b.bookedOn,
    p_starts_at: b.startsAt,
    p_ends_at: b.endsAt,
    p_event_id: b.eventId,
    p_section_id: b.sectionId,
    p_area_id: b.areaId,
    p_notes: b.notes,
  });
}

export const setBookingStatus = (db: Db, id: string, status: "pedido" | "confirmado") =>
  rpc(db, "task_booking_set_status", { p_booking_id: id, p_status: status });
export const removeBooking = (db: Db, id: string) => rpc(db, "task_booking_delete", { p_booking_id: id });

/** Realização do evento depois da data (050): realizado, cancelado ou de volta a previsto. */
export async function setOutcome(db: Db, eventId: string, outcome: EventOutcome | null) {
  await rpc(db, "task_event_outcome_set", { p_event_id: eventId, p_outcome: outcome });
}
