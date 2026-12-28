// Reserva de espaços da sede (/espacos): só sábados, em horários de meia hora. Reserva sem espaço = "Fora da sede".

import { addDays, weekday } from "@/lib/tasks/dates";
import { areaFill, sectionFill } from "@/lib/tasks/labels";
import type { AreaColor, Booking, Space } from "@/lib/tasks/model";

export const OFFSITE_LABEL = "Fora da sede";

/** Faixa da grade; uma reserva fora dela amplia a grade daquele dia. */
const DAY_START = 13 * 60;
const DAY_END = 19 * 60;
export const SLOT_MINUTES = 30;
/** Sábados na lista "Programação". */
export const SCHEDULE_WEEKS = 8;

type Times = Pick<Booking, "startsAt" | "endsAt">;

export type BookingSection = { id: string; name: string; branch: string; active: boolean; mine: boolean };
export type BookingArea = { id: string; name: string; short: string; color: AreaColor | null; mine: boolean };
export type BookingEvent = {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string | null;
  timeText: string | null;
};
export type BookingsData = {
  spaces: Space[];
  sections: BookingSection[];
  areas: BookingArea[];
  bookings: Booking[];
  events: BookingEvent[];
};

/** Reserva como as telas mostram: de quem é, a cor e se a pessoa pode mexer nela. */
export type BookingView = Booking & { who: string; fill: string; space: string; canEdit: boolean };
export type BookingOwner = { value: string; label: string; fill: string };

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Horário da reserva: "14:30–15:45" ou "dia todo". */
export const bookingTime = (b: Times) => (b.startsAt && b.endsAt ? `${b.startsAt}–${b.endsAt}` : "dia todo");

/** As reservas se sobrepõem (mesmo espaço e dia; sem horário = o dia todo). Mesma regra do banco. */
export function overlaps(a: Times, b: Times) {
  if (!a.startsAt || !b.startsAt || !a.endsAt || !b.endsAt) return true;
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/** O sábado pedido na URL; sem ele, ou se não for um sábado, o próximo (hoje conta). */
export function parseSaturday(value: string | undefined, today: string): string {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T12:00:00Z`);
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) && weekday(value) === 6) return value;
  }
  return addDays(today, 6 - weekday(today));
}

export const saturdaysFrom = (first: string, count: number) =>
  Array.from({ length: count }, (_, index) => addDays(first, index * 7));

/** Início e fim da grade do dia, em minutos. */
export function gridRange(bookings: Times[]): { start: number; end: number } {
  let start = DAY_START;
  let end = DAY_END;
  for (const b of bookings) {
    if (!b.startsAt || !b.endsAt) continue;
    start = Math.min(start, Math.floor(toMinutes(b.startsAt) / SLOT_MINUTES) * SLOT_MINUTES);
    end = Math.max(end, Math.ceil(toMinutes(b.endsAt) / SLOT_MINUTES) * SLOT_MINUTES);
  }
  return { start, end };
}

/** Inícios dos horários da grade. */
export const gridSlots = ({ start, end }: { start: number; end: number }) =>
  Array.from({ length: (end - start) / SLOT_MINUTES }, (_, index) => start + index * SLOT_MINUTES);

export const slotFree = (slot: number, bookings: Times[]) =>
  !bookings.some((b) => overlaps(b, { startsAt: toTime(slot), endsAt: toTime(slot + SLOT_MINUTES) }));

/**
 * Horários de `anchor` até `target` (para cima ou para baixo), parando antes da primeira reserva no caminho. Devolve o
 * começo do primeiro e o fim do último, em minutos.
 */
export function slotSpan(anchor: number, target: number, bookings: Times[]): { from: number; to: number } {
  const step = target < anchor ? -SLOT_MINUTES : SLOT_MINUTES;
  let last = anchor;
  while (last !== target && slotFree(last + step, bookings)) last += step;
  return { from: Math.min(anchor, last), to: Math.max(anchor, last) + SLOT_MINUTES };
}

/** `s:<seção>`, `r:<área>` ou vazio (o grupo). */
export const ownerValue = (b: Pick<Booking, "sectionId" | "areaId">) =>
  b.sectionId ? `s:${b.sectionId}` : b.areaId ? `r:${b.areaId}` : "";

/** Por quem a pessoa pode reservar, só seções e a Diretoria (`mine` já vem do banco; quem reserva para todos, por todas). */
export function bookingOwners(data: Pick<BookingsData, "sections" | "areas">): BookingOwner[] {
  return [
    ...data.sections
      .filter((s) => s.active && s.mine)
      .map((s) => ({ value: `s:${s.id}`, label: s.name, fill: sectionFill(s.branch) })),
    ...data.areas.filter((a) => a.mine).map((a) => ({ value: `r:${a.id}`, label: a.name, fill: areaFill(a.color) })),
  ];
}

/** `manager` = `espacos:reservar-para-todos`: mexe em tudo, também nos sábados que passaram. */
export function bookingViews(data: BookingsData, manager: boolean, today: string): BookingView[] {
  const sections = new Map(data.sections.map((s) => [s.id, s]));
  const areas = new Map(data.areas.map((a) => [a.id, a]));
  const spaces = new Map(data.spaces.map((s) => [s.id, s.name]));
  return data.bookings.map((b) => {
    const section = b.sectionId ? sections.get(b.sectionId) : undefined;
    const area = b.areaId ? areas.get(b.areaId) : undefined;
    return {
      ...b,
      who: section?.name ?? area?.short ?? "Grupo",
      fill: section ? sectionFill(section.branch) : areaFill(area ? area.color : "cinza"),
      space: b.spaceId ? (spaces.get(b.spaceId) ?? "Espaço") : OFFSITE_LABEL,
      canEdit: manager || (b.bookedOn >= today && !!(section ?? area)?.mine),
    };
  });
}

export const eventsOn = (events: BookingEvent[], day: string) =>
  events.filter((e) => e.startsOn <= day && (e.endsOn ?? e.startsOn) >= day);

/** Cadastro dos espaços (menu da conta › Administração). */
export const SPACES_ADMIN_PATH = "/espacos/configuracao";

export const bookingsHref = (day: string, schedule = false) =>
  `/espacos?dia=${day}${schedule ? "&ver=programacao" : ""}`;

const LONG_DATE = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** "27 de março de 2027". */
export const longDate = (iso: string) => LONG_DATE.format(new Date(`${iso}T12:00:00Z`));

const DAY_MONTH = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" });
/** "27 de março". */
export const dayMonth = (iso: string) => DAY_MONTH.format(new Date(`${iso}T12:00:00Z`));

/** Horários oferecidos no formulário, de 15 em 15 minutos. */
const FORM_START = 7 * 60;
const FORM_END = 22 * 60;
const FORM_STEP = 15;

/** "45 min", "1 h", "1 h 30". */
export function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest}` : `${hours} h`;
}

/** Opções de início ou, com `after`, de fim (com a duração). `current` entra mesmo fora do passo ou da faixa. */
export function timeOptions(current: string, after?: string): { value: string; label: string; detail?: string }[] {
  const from = after ? toMinutes(after) : null;
  const minutes = new Set(current ? [toMinutes(current)] : []);
  const last = from === null ? FORM_END - FORM_STEP : FORM_END;
  for (let value = FORM_START; value <= last; value += FORM_STEP) minutes.add(value);
  return [...minutes]
    .filter((value) => from === null || value > from)
    .sort((a, b) => a - b)
    .map((value) => ({
      value: toTime(value),
      label: toTime(value),
      ...(from !== null && { detail: durationLabel(value - from) }),
    }));
}

/** Novo fim quando o início muda: a mesma duração, sem passar da meia-noite. */
export const shiftEnd = (startsAt: string, endsAt: string, nextStart: string) =>
  toTime(Math.min(toMinutes(nextStart) + toMinutes(endsAt) - toMinutes(startsAt), 23 * 60 + 45));
