// Reserva de espaços (aba da planilha): linhas = sábados do mês + dias com evento ou reserva; colunas = espaços.

import { addDays, addMonths, weekday } from "@/lib/tasks/dates";
import type { Booking, EventRow } from "@/lib/tasks/model";

/** Dias do mês que a grade mostra: os sábados, os dias de evento (cada dia do período) e os dias já reservados. */
export function bookingDays(
  month: string,
  events: Pick<EventRow, "startsOn" | "endsOn">[],
  bookings: Pick<Booking, "bookedOn">[],
) {
  const end = addMonths(month, 1);
  const inMonth = (d: string) => d >= month && d < end;
  const days = new Set<string>();
  for (let d = month; d < end; d = addDays(d, 1)) if (weekday(d) === 6) days.add(d);
  for (const e of events)
    for (let d = e.startsOn; d <= (e.endsOn ?? e.startsOn) && d < end; d = addDays(d, 1)) if (inMonth(d)) days.add(d);
  for (const b of bookings) if (inMonth(b.bookedOn)) days.add(b.bookedOn);
  return [...days].sort();
}

/** Horário da reserva: "14:30–15:45" ou "dia todo". */
export const bookingTime = (b: Pick<Booking, "startsAt" | "endsAt">) =>
  b.startsAt && b.endsAt ? `${b.startsAt}–${b.endsAt}` : "dia todo";

/** As reservas se sobrepõem (mesmo espaço e dia; sem horário = o dia todo). Mesma regra do banco. */
export function overlaps(a: Pick<Booking, "startsAt" | "endsAt">, b: Pick<Booking, "startsAt" | "endsAt">) {
  if (!a.startsAt || !b.startsAt || !a.endsAt || !b.endsAt) return true;
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}
