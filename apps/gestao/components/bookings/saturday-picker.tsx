"use client";

import { useRef, useState } from "react";
import { IconChevronDown, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { bookedSaturdays } from "@/app/(gestao)/espacos/actions";
import { bookingsHref, longDate } from "@/lib/tasks/bookings";
import { monthName, saturdays } from "@/lib/tasks/dates";

/** "27 mar". */
const shortDate = (iso: string) => `${Number(iso.slice(8))} ${monthName(iso).slice(0, 3).toLowerCase()}`;

/**
 * Data no topo do quadro: abre o ano inteiro; longe do próximo sábado, um botão volta a ele. Só há sábados: em vez de um
 * calendário com seis colunas mortas, cada mês é uma linha com os seus.
 */
export function SaturdayPicker({
  day,
  last,
  upcoming,
  today,
  schedule,
}: {
  day: string;
  /** Último sábado mostrado (na Programação). */
  last: string;
  /** Próximo sábado (hoje conta). */
  upcoming: string;
  today: string;
  schedule: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <h2 className="m-0">
        <YearPopover day={day} upcoming={upcoming} schedule={schedule}>
          {schedule ? `${shortDate(day)} – ${shortDate(last)} de ${last.slice(0, 4)}` : longDate(day)}
        </YearPopover>
      </h2>
      {day !== upcoming && (
        <Link href={bookingsHref(upcoming, schedule)} className={buttonVariants({ variant: "outline" })}>
          {upcoming === today ? "Hoje" : "Próximo sábado"}
        </Link>
      )}
    </div>
  );
}

function YearPopover({
  day,
  upcoming,
  schedule,
  children,
}: {
  day: string;
  upcoming: string;
  schedule: boolean;
  children: string;
}) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(Number(day.slice(0, 4)));
  const [booked, setBooked] = useState<{ year: number; days: Set<string> } | null>(null);
  const selected = useRef<HTMLAnchorElement>(null);
  const wanted = useRef(0);

  const show = (next: number) => {
    setYear(next);
    wanted.current = next;
    // as marcas são um extra: sem elas (sem rede) o seletor continua servindo
    bookedSaturdays(next).then(
      (days) => wanted.current === next && setBooked({ year: next, days: new Set(days) }),
      () => {},
    );
  };
  const months = Map.groupBy(saturdays(year), (saturday) => `${saturday.slice(0, 7)}-01`);

  return (
    <Popover
      open={open}
      onOpenChange={(value) => {
        if (value) show(Number(day.slice(0, 4)));
        setOpen(value);
      }}
    >
      <PopoverTrigger
        className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-9 px-2 num text-lg font-semibold")}
      >
        {children}
        <IconChevronDown className="text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        initialFocus={selected}
        className="max-h-(--available-height) w-auto gap-2 overflow-y-auto rounded-xl p-3"
      >
        <PopoverTitle className="sr-only">Escolher o sábado</PopoverTitle>
        <div className="flex items-center">
          <span className="flex-1 pl-1 num text-sm font-semibold" aria-live="polite">
            {year}
          </span>
          <Button variant="ghost" size="icon" aria-label="Ano anterior" onClick={() => show(year - 1)}>
            <IconChevronLeft aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Próximo ano" onClick={() => show(year + 1)}>
            <IconChevronRight aria-hidden />
          </Button>
        </div>
        <div className="grid grid-flow-row gap-x-6 sm:grid-flow-col sm:grid-rows-6">
          {[...months].map(([month, days]) => (
            <div key={month} role="group" aria-label={monthName(month)} className="flex items-center">
              <span aria-hidden className="w-9 pl-1 text-xs text-muted-foreground">
                {monthName(month).slice(0, 3).toLowerCase()}
              </span>
              {days.map((saturday) => {
                const hasBooking = booked?.year === year && booked.days.has(saturday);
                const current = saturday === day;
                return (
                  <Link
                    key={saturday}
                    ref={current ? selected : undefined}
                    href={bookingsHref(saturday, schedule)}
                    scroll={false}
                    aria-current={current ? "date" : undefined}
                    aria-label={`${longDate(saturday)}${hasBooking ? ", com reservas" : ""}`}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "relative grid size-9 place-items-center rounded-full num text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset pointer-coarse:size-11",
                      current
                        ? "bg-primary font-semibold text-primary-foreground"
                        : saturday === upcoming
                          ? "font-semibold text-primary hover:bg-muted"
                          : saturday < upcoming
                            ? "text-muted-foreground hover:bg-muted"
                            : "hover:bg-muted",
                    )}
                  >
                    {Number(saturday.slice(8))}
                    {hasBooking && (
                      <span
                        aria-hidden
                        className={cn("absolute bottom-1 size-1 rounded-full", current ? "bg-current" : "bg-primary")}
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
        <p className="m-0 flex items-center gap-1.5 pl-1 text-xs text-muted-foreground">
          <span aria-hidden className="size-1 rounded-full bg-primary" /> com reservas
        </p>
      </PopoverContent>
    </Popover>
  );
}
