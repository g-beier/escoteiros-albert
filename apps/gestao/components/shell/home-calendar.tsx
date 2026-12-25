"use client";

import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { cn } from "@geas/ui/lib/utils";
import { DateTile } from "@/components/shell/date-tile";
import type { CalendarDay, CalendarItem, CalendarMark } from "@/lib/home-calendar";

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const LONG_DATE = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const longDate = (iso: string) => LONG_DATE.format(new Date(`${iso}T12:00:00Z`));

const SATURDAY = 6;
const CELL = "relative flex aspect-square w-full items-center justify-center rounded-lg num text-sm";

/**
 * Calendário do Início, em células quadradas: dias com evento ou prazo (contorno roxo) e com aniversário, promessa ou
 * vencimento (ponto roxo) abrem a lista daquele dia; os outros são só o número. Hoje é a célula cheia; o sábado, dia das atividades, uma faixa neutra com os números em roxo.
 * Com largura de sobra (telas médias, em uma coluna), o que está marcado aparece também em lista, ao lado.
 */
export function HomeCalendar({ days, today }: { days: CalendarDay[]; today: string }) {
  return (
    <div className="@container">
      <div className="grid @min-[34rem]:grid-cols-[22rem_minmax(0,1fr)]">
        <Month days={days} today={today} />
        {/* a altura é a do calendário; o que passar dela rola, e o fim esmaecido mostra que há mais */}
        <div className="relative hidden border-l @min-[34rem]:block">
          <Agenda days={days.filter((day) => day.date >= today && day.items.length > 0)} />
        </div>
      </div>
    </div>
  );
}

function Agenda({ days }: { days: CalendarDay[] }) {
  if (days.length === 0)
    return <p className="m-0 px-4 py-4 text-sm text-muted-foreground">Nada marcado nestas semanas.</p>;
  return (
    <ul
      aria-label="O que está marcado"
      className="absolute inset-0 m-0 list-none overflow-y-auto mask-b-from-[calc(100%-2.5rem)] mask-b-to-100% p-0 pt-1.5 pb-8"
    >
      {days.map((day) => (
        <li key={day.date} className="flex gap-1 px-2 py-1">
          <span className="pt-2">
            <DateTile iso={day.date} />
          </span>
          <Items items={day.items} className="min-w-0 flex-1" />
        </li>
      ))}
    </ul>
  );
}

function Month({ days, today }: { days: CalendarDay[]; today: string }) {
  return (
    <div className="p-3">
      <div aria-hidden className="grid grid-cols-7 border-b text-center text-xs text-muted-foreground">
        {WEEKDAYS.map((name, index) => (
          <span
            key={name}
            className={cn("py-1.5", index === SATURDAY && "rounded-t-lg bg-secondary font-semibold text-primary")}
          >
            {name}
          </span>
        ))}
      </div>
      <ol aria-label="Dias" className="m-0 grid list-none grid-cols-7 p-0">
        {days.map((day, index) => (
          <li
            key={day.date}
            aria-current={day.date === today ? "date" : undefined}
            className={cn(
              "p-1",
              index % 7 === SATURDAY && "bg-secondary text-primary",
              index === days.length - 1 && "rounded-b-lg",
            )}
          >
            <Day day={day} today={today} />
          </li>
        ))}
      </ol>
      <Legend days={days} />
    </div>
  );
}

const hasMark = (items: CalendarItem[], mark: CalendarMark) => items.some((item) => item.mark === mark);

const MARK_LABELS: Record<CalendarMark, string> = {
  agenda: "evento ou prazo",
  lembrete: "aniversário ou vencimento",
};
/** As marcas do dia em palavras, para quem não vê o contorno e o ponto. */
const marksLabel = (items: CalendarItem[]) =>
  (["agenda", "lembrete"] as const)
    .filter((mark) => hasMark(items, mark))
    .map((mark) => MARK_LABELS[mark])
    .join("; ");

/** O que cada marca quer dizer; só as que aparecem no mês. */
function Legend({ days }: { days: CalendarDay[] }) {
  const items = days.flatMap((day) => day.items);
  if (items.length === 0) return null;
  return (
    <p aria-hidden className="m-0 flex flex-wrap gap-x-4 gap-y-1 px-1 pt-2 text-xs text-muted-foreground">
      {hasMark(items, "agenda") && (
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded-[4px] ring-2 ring-primary ring-inset" />
          {MARK_LABELS.agenda}
        </span>
      )}
      {hasMark(items, "lembrete") && (
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-primary" />
          {MARK_LABELS.lembrete}
        </span>
      )}
    </p>
  );
}

function Day({ day: { date, items }, today }: { day: CalendarDay; today: string }) {
  const number = Number(date.slice(8, 10));
  const isToday = date === today;
  const agenda = hasMark(items, "agenda");
  if (items.length === 0)
    return (
      <span
        className={cn(
          CELL,
          isToday && "bg-primary font-semibold text-primary-foreground",
          date < today && "opacity-70",
        )}
      >
        <span aria-hidden>{number}</span>
        <span className="sr-only">
          {longDate(date)}
          {isToday && " (hoje)"}
        </span>
      </span>
    );
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${longDate(date)}${isToday ? " (hoje)" : ""}: ${items.length} ${items.length === 1 ? "item" : "itens"} (${marksLabel(items)})`}
        className={cn(
          CELL,
          "group/day cursor-pointer font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          isToday
            ? "bg-primary text-primary-foreground"
            : "hover:bg-primary hover:text-primary-foreground aria-expanded:bg-primary aria-expanded:text-primary-foreground",
          !isToday && agenda && "bg-card text-foreground ring-2 ring-primary ring-inset",
        )}
      >
        {number}
        {/* hoje já é a célula cheia: o ponto diz que também há algo marcado */}
        {(isToday || hasMark(items, "lembrete")) && (
          <span
            aria-hidden
            className={cn(
              "absolute bottom-1 size-1.5 rounded-full",
              isToday ? "bg-current" : "bg-primary group-hover/day:bg-current group-aria-expanded/day:bg-current",
            )}
          />
        )}
      </PopoverTrigger>
      <PopoverContent className="gap-1 p-2">
        <PopoverTitle className="px-2 pt-1 first-letter:uppercase">{longDate(date)}</PopoverTitle>
        <Items items={items} className="max-h-72 overflow-y-auto" />
      </PopoverContent>
    </Popover>
  );
}

function Items({ items, className }: { items: CalendarItem[]; className?: string }) {
  return (
    <ul className={cn("m-0 list-none p-0", className)}>
      {items.map((item, index) => (
        <li key={index}>
          {item.href ? (
            <Link href={item.href} className="block rounded-md px-2 py-1.5 hover:bg-muted focus-visible:bg-muted">
              <Item kind={item.kind} title={item.title} />
            </Link>
          ) : (
            <div className="px-2 py-1.5">
              <Item kind={item.kind} title={item.title} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

const Item = ({ kind, title }: { kind: string; title: string }) => (
  <>
    <span className="block text-sm">{title}</span>
    <span className="block text-xs text-muted-foreground">{kind}</span>
  </>
);
