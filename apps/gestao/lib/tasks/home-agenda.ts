// Eventos das Ações no Início: os dias que eles marcam no calendário e o que há no próximo sábado.

import { bookingTime } from "@/lib/tasks/bookings";
import { addDays, daysBetween, weekday } from "@/lib/tasks/dates";
import { shortTitle } from "@/lib/tasks/labels";
import { PART_MODE_LABELS, pendingLabel, type Booking, type EventRow, type Space } from "@/lib/tasks/model";

/** Evento mais longo que isso marca só o começo e o fim, para não tomar o calendário. */
const LONG_EVENT_DAYS = 7;

/** O evento em destaque na lista de Eventos, no ano do plano dele (na transição há dois planos abertos). */
export const eventHref = (event: Pick<EventRow, "id" | "planYear">) =>
  `/acoes/eventos?ano=${event.planYear}#evento-${event.id}`;

export type EventDay = { eventId: string; date: string; title: string; detail: string; href: string };

/**
 * Eventos que o Início mostra: os do grupo e os de fora que têm ação no plano (a regra de pintura da linha do tempo);
 * nunca datas comemorativas nem cancelados.
 */
export function homeEvents(events: EventRow[], eventIdsWithTask: Set<string>, commemorative: Set<string>): EventRow[] {
  return events.filter(
    (event) =>
      event.outcome !== "cancelado" &&
      !commemorative.has(event.organizerId) &&
      (!event.external || eventIdsWithTask.has(event.id)),
  );
}

/** Dias que cada evento marca: todos os do período; com a data a definir, só o primeiro. */
export function eventDays(events: EventRow[]): EventDay[] {
  return events.flatMap((event) => {
    const title = shortTitle(event);
    const day = (date: string, detail: string): EventDay => ({
      eventId: event.id,
      date,
      title,
      detail,
      href: eventHref(event),
    });
    if (event.pendingFields.includes("data")) return [day(event.startsOn, "Evento · data a definir")];
    const spans = event.parts.length
      ? event.parts.map((part) => ({ ...part, detail: `Evento · ${PART_MODE_LABELS[part.mode]}` }))
      : [{ startsOn: event.startsOn, endsOn: event.endsOn, detail: "Evento" }];
    return spans.flatMap(({ startsOn, endsOn, detail }) => {
      const length = daysBetween(startsOn, endsOn ?? startsOn) + 1;
      if (length > LONG_EVENT_DAYS) return [day(startsOn, `${detail} · começa`), day(endsOn!, `${detail} · termina`)];
      return Array.from({ length }, (_, index) => day(addDays(startsOn, index), detail));
    });
  });
}

/** O sábado das atividades: hoje, se for sábado, senão o próximo. */
export const nextSaturday = (today: string) => addDays(today, 6 - weekday(today));

export type SaturdayAgenda = {
  date: string;
  serviceSection: { name: string; branch: string } | null;
  superSaturday: boolean;
  events: { id: string; title: string; detail: string | null; href: string }[];
  bookings: { id: string; space: string; detail: string }[];
};

const coversDay = (event: EventRow, date: string) =>
  (event.parts.length ? event.parts : [event]).some(
    (span) => span.startsOn <= date && (span.endsOn ?? span.startsOn) >= date,
  );

export function saturdayAgenda(input: {
  date: string;
  events: EventRow[];
  bookings: Booking[];
  spaces: Space[];
  sections: { id: string; name: string; branch: string }[];
  month: { serviceSectionId: string | null; superSaturday?: string | null } | undefined;
}): SaturdayAgenda {
  const { date, month } = input;
  const sectionOf = (id: string | null | undefined) => input.sections.find((s) => s.id === id);
  const service = sectionOf(month?.serviceSectionId);
  return {
    date,
    serviceSection: service ? { name: service.name, branch: service.branch } : null,
    superSaturday: month?.superSaturday === date,
    events: input.events
      .filter((event) => coversDay(event, date))
      .map((event) => ({
        id: event.id,
        title: shortTitle(event),
        detail:
          [
            event.timeText,
            event.location,
            event.pendingFields.length && `${pendingLabel(event.pendingFields)} a definir`,
          ]
            .filter(Boolean)
            .join(" · ") || null,
        href: eventHref(event),
      })),
    bookings: input.bookings
      .filter((booking) => booking.bookedOn === date)
      .map((booking) => ({
        id: booking.id,
        space: input.spaces.find((space) => space.id === booking.spaceId)?.name ?? "Espaço",
        detail: [bookingTime(booking), sectionOf(booking.sectionId)?.name, booking.status === "pedido" && "pedido"]
          .filter(Boolean)
          .join(" · "),
      })),
  };
}
