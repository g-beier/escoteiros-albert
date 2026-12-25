import { addDays, weekday } from "@/lib/tasks/dates";

/** Semanas do calendário do Início: a de hoje e as três seguintes. */
export const CALENDAR_WEEKS = 4;

/** Primeiro e último dia do calendário do Início: o prazo de tudo o que ele mostra, seja qual for o do cartão próprio. */
export function calendarRange(today: string, weeks = CALENDAR_WEEKS) {
  const from = addDays(today, -weekday(today));
  return { from, to: addDays(from, weeks * 7 - 1) };
}

/** Como o item marca o dia: `agenda` (evento, prazo), contorno; `lembrete` (aniversário, promessa, vencimento), ponto. */
export type CalendarMark = "agenda" | "lembrete";

/**
 * O que marca um dia no calendário do Início: lembretes do grupo, nunca o que o próprio usuário tem a responder. Sem
 * `href`, é só texto (quem não abre a tela).
 */
export type CalendarItem = { date: string; mark: CalendarMark; kind: string; title: string; href?: string };
export type CalendarDay = { date: string; items: CalendarItem[] };

/** Dias do calendário, do domingo desta semana ao último sábado, cada um com os itens que caem nele. */
export function calendarDays(items: CalendarItem[], today: string, weeks = CALENDAR_WEEKS): CalendarDay[] {
  const { from } = calendarRange(today, weeks);
  const byDate = Map.groupBy(items, (item) => item.date);
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const date = addDays(from, index);
    return { date, items: byDate.get(date) ?? [] };
  });
}
