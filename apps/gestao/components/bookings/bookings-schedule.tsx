import type { ReactNode } from "react";
import { Badge } from "@geas/ui/components/badge";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { SectionDot } from "@/components/bookings/booking-look";
import {
  bookingTime,
  bookingsHref,
  eventsOn,
  longDate,
  type BookingEvent,
  type BookingView,
} from "@/lib/tasks/bookings";
import { monthName } from "@/lib/tasks/dates";

/** Sábados em lista, com o que está reservado em cada um; a data e cada reserva abrem a grade do dia. */
export function BookingsSchedule({
  picker,
  days,
  bookings,
  events,
  upcoming,
}: {
  /** Seletor de data, no topo do quadro. */
  picker: ReactNode;
  days: string[];
  bookings: BookingView[];
  events: BookingEvent[];
  /** Próximo sábado (hoje conta), em destaque. */
  upcoming: string;
}) {
  return (
    <div className="overflow-hidden surface">
      <div className="border-b px-1 py-1.5">{picker}</div>
      <ol className="m-0 list-none p-0">
        {days.map((day) => {
          const booked = bookings.filter((b) => b.bookedOn === day);
          const dayEvents = eventsOn(events, day);
          const href = bookingsHref(day);
          return (
            <li key={day} className="flex items-start gap-2 border-t px-3 py-2 text-sm first:border-t-0 sm:gap-4">
              <Link
                href={href}
                aria-label={`Abrir ${longDate(day)}`}
                className="group flex shrink-0 items-center gap-1.5 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:w-20"
              >
                <span
                  className={cn(
                    "grid size-9 place-items-center rounded-full num text-lg font-semibold",
                    day === upcoming ? "bg-primary text-primary-foreground" : "group-hover:bg-muted",
                  )}
                >
                  {Number(day.slice(8))}
                </span>
                <span className="text-xs text-muted-foreground">{monthName(day).slice(0, 3).toLowerCase()}</span>
              </Link>
              <div className="min-w-0 flex-1">
                {dayEvents.length > 0 && (
                  <p className="m-0 px-2 py-1.5 font-semibold">{dayEvents.map((e) => e.title).join(" · ")}</p>
                )}
                {booked.length === 0 && dayEvents.length === 0 && (
                  <p className="m-0 px-2 py-2 text-muted-foreground">Nada reservado</p>
                )}
                {booked.length > 0 && (
                  <ul className="m-0 list-none p-0">
                    {booked.map((b) => (
                      <li key={b.id}>
                        <Link
                          href={href}
                          className="grid grid-cols-[0.625rem_minmax(0,1fr)] items-center gap-x-3 rounded-md px-2 py-1.5 hover:bg-muted focus-visible:bg-muted sm:grid-cols-[0.625rem_6.5rem_11rem_minmax(0,1fr)]"
                        >
                          <SectionDot fill={b.fill} />
                          <span className="num text-muted-foreground max-sm:order-last max-sm:col-start-2">
                            {bookingTime(b)}
                          </span>
                          <span className="truncate font-medium">{b.who}</span>
                          <span className="flex min-w-0 flex-wrap items-center gap-x-2 max-sm:col-start-2">
                            {b.space}
                            {b.notes && <span className="truncate text-muted-foreground">{b.notes}</span>}
                            {b.status === "pedido" && <Badge variant="caution">Aguardando confirmação</Badge>}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
