import type { Db } from "@/lib/server/db";
import { one, rpc } from "@/lib/server/pg/db";
import type { BookingsData } from "@/lib/tasks/bookings";
import { compareSections } from "@/lib/associates/model";

// Reservas de espaço (/espacos). A leitura passa por função porque qualquer membro do grupo vê a tela, também sem as Ações.

export async function bookingsData(
  db: Db,
  groupId: string,
  range: { from: string; to: string },
): Promise<BookingsData> {
  const data = (await rpc(db, "task_bookings_data", {
    p_group_id: groupId,
    p_from: range.from,
    p_to: range.to,
  })) as BookingsData;
  return { ...data, sections: data.sections.sort(compareSections) };
}

export type BookingInput = {
  id: string | null;
  /** Nulo = fora da sede. */
  spaceId: string | null;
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

/** Pedidos de hoje em diante à espera de quem confirma reservas, e o dia do primeiro. */
export async function pendingBookings(db: Db, groupId: string, today: string) {
  const row = await one<{ total: number; day: string | null }>(
    db,
    (sql) => sql`select count(*)::int as total, min(booked_on) as day from public.task_space_bookings
      where group_id = ${groupId} and status = 'pedido' and booked_on >= ${today}`,
  );
  return { count: row?.total ?? 0, day: row?.day ?? null };
}
