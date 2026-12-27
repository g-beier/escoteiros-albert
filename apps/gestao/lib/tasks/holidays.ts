// Feriados no Calendário: quais datas especiais já vêm marcadas como "Feriado" e que sábado cada uma deixa cinza.

import { brazilHolidays } from "@/lib/finance/fees";
import { addDays, weekday } from "@/lib/tasks/dates";

/** Feriados de Porto Alegre e do Rio Grande do Sul fora da lista nacional (Navegantes, Revolução Farroupilha). */
const LOCAL_HOLIDAYS = ["02-02", "09-20"];

/** Feriado nacional, estadual (RS) ou municipal (Porto Alegre): sugestão da marca "Feriado" de uma data especial. */
export const isKnownHoliday = (date: string) =>
  LOCAL_HOLIDAYS.includes(date.slice(5)) || brazilHolidays(Number(date.slice(0, 4))).has(date);

/** Dias do feriado (0 = domingo) até o sábado que ele afeta; quarta-feira não afeta nenhum. */
const TO_SATURDAY: Record<number, number> = { 5: 1, 6: 0, 0: -1, 1: -2, 2: -3, 4: 2 };

export type HolidaySaturday = {
  saturday: string;
  /** Feriado na terça ou na quinta (sujeito a ponte): cinza claro. De sexta a segunda, cinza escuro. */
  bridge: boolean;
};

export function holidaySaturday(date: string): HolidaySaturday | null {
  const day = weekday(date);
  const offset = TO_SATURDAY[day];
  return offset === undefined ? null : { saturday: addDays(date, offset), bridge: day === 2 || day === 4 };
}

export type Holiday = { title: string; startsOn: string; endsOn: string | null };

/** Um feriado de vários dias (Carnaval) conta dia a dia; o limite evita percorrer um período digitado errado. */
const MAX_DAYS = 15;

/** Sábados afetados por um feriado, do primeiro ao último dia dele; no mesmo sábado, o cinza escuro vence. */
export function holidaySaturdays({ startsOn, endsOn }: Omit<Holiday, "title">): HolidaySaturday[] {
  const out = new Map<string, HolidaySaturday>();
  for (let day = startsOn, n = 0; day <= (endsOn ?? startsOn) && n < MAX_DAYS; day = addDays(day, 1), n += 1) {
    const near = holidaySaturday(day);
    if (near && (!near.bridge || !out.has(near.saturday))) out.set(near.saturday, near);
  }
  return [...out.values()];
}

/** Os sábados cinzas do Calendário, com os nomes dos feriados de cada um. */
export function saturdaysNearHolidays(holidays: Holiday[]): Map<string, { bridge: boolean; names: string[] }> {
  const out = new Map<string, { bridge: boolean; names: string[] }>();
  for (const holiday of holidays)
    for (const { saturday, bridge } of holidaySaturdays(holiday)) {
      const current = out.get(saturday);
      out.set(saturday, {
        bridge: bridge && (current?.bridge ?? true),
        names: [...(current?.names ?? []), holiday.title],
      });
    }
  return out;
}
