// Datas das cópias de um evento (Duplicar evento). Puro.
import { addDays, addMonths, daysBetween, monthOf, weekday } from "@/lib/tasks/dates";

/** O máximo de `task_event_duplicate`. */
export const MAX_COPIES = 24;

/** O mesmo dia da semana na mesma posição do mês: "2ª terça". O 5º, que nem todo mês tem, vale como o último. */
export function samePosition(source: string, month: string): string {
  const position = Math.ceil(Number(source.slice(8, 10)) / 7);
  const first = addDays(month, (weekday(source) - weekday(month) + 7) % 7);
  const day = addDays(first, (position - 1) * 7);
  return monthOf(day) === month ? day : addDays(day, -7);
}

/**
 * Uma data por mês, do mês seguinte ao de `source` até dezembro do ano do plano, no mesmo dia da semana. Pula os meses
 * das datas já ocupadas (`taken`).
 */
export function monthlyDates(source: string, year: number, taken: readonly string[] = []): string[] {
  const used = new Set(taken.map(monthOf));
  const dates: string[] = [];
  for (let month = addMonths(monthOf(source), 1); month <= `${year}-12-01`; month = addMonths(month, 1))
    if (!used.has(month)) dates.push(samePosition(source, month));
  return dates;
}

/** Fim da cópia que começa em `day`, com a duração do evento. */
export const copyEnd = (event: { startsOn: string; endsOn: string | null }, day: string) =>
  event.endsOn && addDays(event.endsOn, daysBetween(event.startsOn, day));
