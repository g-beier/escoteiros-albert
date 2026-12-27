import type { ReactNode } from "react";
import { IconChevronRight } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";
import { MonthNoteLine } from "@/components/tasks/timeline";
import { EventCardButton } from "@/components/tasks/timeline-card";
import { monthOf, monthTitle } from "@/lib/tasks/dates";
import { eventDatesLabel } from "@/lib/tasks/labels";
import type { AgendaMonth, TimelineItem } from "@/lib/tasks/timeline";

/**
 * O Calendário no celular: os mesmos eventos em lista, mês a mês, com as ações do mês recolhidas. Os meses que passaram
 * ficam juntos no topo, fechados, para a lista abrir no mês de hoje.
 */
export function TimelineAgenda({
  months,
  today,
  year,
  sectionFill,
  sectionName,
}: {
  months: AgendaMonth[];
  today: string;
  year: number;
  sectionFill: (sectionId: string) => string;
  sectionName: (sectionId: string) => string;
}) {
  const filled = months.filter((m) => m.items.length > 0 || m.notes.length > 0);
  const past = filled.filter((m) => m.month < monthOf(today));
  const next = filled.filter((m) => m.month >= monthOf(today));
  const list = (items: AgendaMonth[]) =>
    items.map((m) => <Month key={m.month} data={m} year={year} sectionFill={sectionFill} sectionName={sectionName} />);
  return (
    <div className="grid gap-4">
      {past.length > 0 && (
        <Disclosure label={`Meses anteriores (${past.length})`} open={next.length === 0} className="surface p-1">
          <div className="grid gap-4 pt-2">{list(past)}</div>
        </Disclosure>
      )}
      {list(next)}
    </div>
  );
}

function Disclosure({
  label,
  open,
  className,
  children,
}: {
  label: string;
  open?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <details className={cn("group/details", className)} open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-semibold">
        <IconChevronRight className="size-4 text-muted-foreground group-open/details:rotate-90" aria-hidden />
        {label}
      </summary>
      {children}
    </details>
  );
}

function Month({
  data: { month, items, notes, serviceSectionId },
  year,
  sectionFill,
  sectionName,
}: {
  data: AgendaMonth;
  year: number;
  sectionFill: (sectionId: string) => string;
  sectionName: (sectionId: string) => string;
}) {
  return (
    <section className="overflow-clip surface" aria-labelledby={`agenda-${month}`}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 border-b bg-muted px-3 py-2">
        <h2 id={`agenda-${month}`} className="m-0 text-sm font-semibold">
          {monthTitle(month)}
        </h2>
        {serviceSectionId && (
          <span className="flex items-center gap-1.5 text-xs">
            <span aria-hidden className="size-2.5 rounded-full" style={{ background: sectionFill(serviceSectionId) }} />
            <span className="sr-only">Seção de serviço: </span>
            {sectionName(serviceSectionId)}
          </span>
        )}
      </header>
      {items.length > 0 && (
        <ul className="m-0 list-none divide-y p-0">
          {items.map((item) => (
            <li key={item.id}>
              <AgendaEvent item={item} year={year} />
            </li>
          ))}
        </ul>
      )}
      {notes.length > 0 && (
        <Disclosure label={`Ações do mês (${notes.length})`} className={cn(items.length > 0 && "border-t")}>
          <div className="grid gap-3 px-3 pb-3 text-sm">
            {notes.map((note) => (
              <MonthNoteLine key={note.taskId} note={note} />
            ))}
          </div>
        </Disclosure>
      )}
    </section>
  );
}

function AgendaEvent({ item, year }: { item: TimelineItem; year: number }) {
  return (
    <EventCardButton
      item={item}
      year={year}
      className="grid min-h-11 w-full grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-3 px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
    >
      <span
        className={cn(
          "num font-semibold",
          item.struck && "text-muted-foreground",
          item.pending.includes("data") && "text-destructive",
        )}
      >
        {eventDatesLabel(item, year)}
      </span>
      <span className="grid gap-0.5">
        <span className="flex items-start gap-2">
          {item.painted && (
            <span aria-hidden className="mt-1 size-3 shrink-0 rounded-sm" style={{ background: item.fill }} />
          )}
          <span className={cn(item.painted && "font-medium", item.struck && "text-muted-foreground line-through")}>
            {item.title}
          </span>
        </span>
        <span className="text-xs text-muted-foreground">
          {item.organizer}
          {item.prepLabel && (
            <>
              {" · "}
              <span className={cn(item.pending.includes("responsavel") && "font-semibold text-destructive")}>
                {item.prepLabel}
              </span>
            </>
          )}
        </span>
        {item.registrationLabel && (
          <span className="num text-xs text-muted-foreground first-letter:uppercase">{item.registrationLabel}</span>
        )}
      </span>
    </EventCardButton>
  );
}
