import { Fragment } from "react";
import { cn } from "@geas/ui/lib/utils";
import { monthName } from "@/lib/tasks/dates";
import { AREA_COLOR_FILL, type PlanMonth } from "@/lib/tasks/model";
import {
  monthBands,
  monthSpans,
  monthStruck,
  type MonthNote,
  type TimelineColumn,
  type TimelineRow,
} from "@/lib/tasks/timeline";
import { TimelineTrackingButton } from "@/components/tasks/timeline-tracking";
import { TimelineBar } from "@/components/tasks/timeline-bar";

const LABEL = 1;
const col = (index: number) => index + 2;

/**
 * Linha do tempo como a aba Datas da planilha: uma coluna por semana (rotulada pelo sábado), desde a margem de novembro
 * do ano anterior, os meses em cima, a seção de serviço e o tema de
 * cada mês, e uma linha por órgão com os eventos (`TimelineBar`: barra clara da preparação com o bloco do evento
 * sobreposto no fim). ! = fim das inscrições.
 */
export function Timeline({
  columns,
  rows,
  months,
  sectionFill,
  sectionName,
  todayColumn,
  year,
  today,
  notes,
}: {
  year: number;
  today: string;
  /** Faixa "Ações do mês" por mês (1º dia). */
  notes: Map<string, MonthNote[]>;
  columns: TimelineColumn[];
  rows: TimelineRow[];
  months: PlanMonth[];
  sectionFill: (sectionId: string) => string;
  sectionName: (sectionId: string) => string;
  todayColumn: number | null;
}) {
  const spans = monthSpans(columns);
  const bands = monthBands(columns, months);
  // linhas da grade: 1 meses, 2 sábados, 3 seção/tema; cada órgão ocupa uma linha por faixa
  const heights = rows.map((row) => Math.max(1, row.lanes.length));
  const placed = rows.map((row, i) => ({ row, first: 4 + heights.slice(0, i).reduce((a, b) => a + b, 0) }));
  const notesLine = 4 + heights.reduce((a, b) => a + b, 0);
  const hasNotes = [...notes.values()].some((n) => n.length > 0);
  const lastLine = notesLine + (hasNotes ? 1 : 0);
  return (
    <div className="scroll-x-reserved surface">
      <div
        className="grid w-max min-w-full text-[11px]"
        style={{
          gridTemplateColumns: `minmax(8.5rem, max-content) repeat(${columns.length}, minmax(4.75rem, 1fr))`,
          gridTemplateRows: `auto auto auto repeat(${Math.max(1, notesLine - 4)}, minmax(2.35rem, auto))${hasNotes ? " auto" : ""}`,
        }}
        role="table"
        aria-label="Calendário"
      >
        {todayColumn !== null && (
          <div
            aria-hidden
            className="pointer-events-none z-0 border-x border-primary/40 bg-primary/5"
            style={{ gridColumn: col(todayColumn), gridRow: `1 / ${lastLine}` }}
          />
        )}
        {/* meses */}
        <div
          className="sticky left-0 z-40 border-r border-b bg-card px-2 py-1 font-semibold"
          style={{ gridColumn: LABEL, gridRow: 1 }}
          role="columnheader"
        >
          Mês
        </div>
        {spans.map((s) => (
          <div
            key={s.month}
            className={cn(
              "border-b border-l bg-muted px-1 py-1 text-center font-semibold uppercase",
              monthStruck(s.month, today) && "text-muted-foreground line-through",
            )}
            style={{ gridColumn: `${col(s.start)} / span ${s.span}`, gridRow: 1 }}
            role="columnheader"
          >
            {monthName(s.month)}
          </div>
        ))}
        {/* sábados */}
        <div
          className="sticky left-0 z-40 border-r border-b bg-card px-2 py-0.5 text-muted-foreground"
          style={{ gridColumn: LABEL, gridRow: 2 }}
        >
          Sábados
        </div>
        {columns.map((c, i) => (
          <div
            key={c.saturday}
            className={cn(
              "border-b border-l py-0.5 text-center num text-muted-foreground",
              todayColumn === i && "font-bold text-primary",
            )}
            style={{ gridColumn: col(i), gridRow: 2 }}
          >
            {Number(c.saturday.slice(8, 10))}
          </div>
        ))}
        {/* seção de serviço e tema */}
        <div
          className="sticky left-0 z-40 border-r border-b bg-card px-2 py-1 font-semibold"
          style={{ gridColumn: LABEL, gridRow: 3 }}
        >
          Seção de serviço · tema
        </div>
        {bands.map((b) => (
          <div
            key={b.month}
            className="truncate border-b border-l px-1 py-1 text-center"
            style={{
              gridColumn: `${col(b.start)} / span ${b.span}`,
              gridRow: 3,
              background: b.value?.serviceSectionId ? sectionFill(b.value.serviceSectionId) : undefined,
            }}
            title={[b.value?.serviceSectionId ? sectionName(b.value.serviceSectionId) : null, b.value?.theme]
              .filter(Boolean)
              .join(" · ")}
          >
            {b.value?.serviceSectionId ? sectionName(b.value.serviceSectionId) : ""}
            {b.value?.theme ? <span className="block truncate text-muted-foreground">{b.value.theme}</span> : null}
          </div>
        ))}
        {placed.map(({ row, first }) => (
          <Fragment key={row.organizer.id}>
            <div
              className="sticky left-0 z-40 flex items-start border-t border-r bg-card px-2 py-1 font-semibold"
              style={{ gridColumn: LABEL, gridRow: `${first} / span ${Math.max(1, row.lanes.length)}` }}
              role="rowheader"
            >
              {row.organizer.name}
            </div>
            {row.lanes.map((lane, laneIndex) =>
              lane.map((item) => {
                const fill = item.sectionIds.length ? sectionFill(item.sectionIds[0]) : AREA_COLOR_FILL.azul;
                const gridRow = first + laneIndex;
                return (
                  <Fragment key={item.id}>
                    <TimelineBar
                      item={item}
                      fill={fill}
                      year={year}
                      gridColumn={`${col(item.from)} / ${col(item.end) + 1}`}
                      gridRow={gridRow}
                    />
                    {item.registration !== null && (
                      <span
                        className="z-10 self-start justify-self-end px-0.5 text-[10px] font-bold text-destructive"
                        style={{ gridColumn: col(item.registration), gridRow }}
                        title={`Inscrições até esta semana: ${item.title}`}
                        aria-label={`Fim das inscrições de ${item.title}`}
                      >
                        !
                      </span>
                    )}
                  </Fragment>
                );
              }),
            )}
            <div aria-hidden className="border-t" style={{ gridColumn: `2 / ${columns.length + 2}`, gridRow: first }} />
          </Fragment>
        ))}
        {/* ações do mês: as feitas dentro do mês e as referências dos asteriscos dos eventos */}
        {hasNotes && (
          <>
            <div
              className="sticky left-0 z-40 border-t-2 border-r bg-card px-2 py-1 font-semibold"
              style={{ gridColumn: LABEL, gridRow: notesLine }}
              role="rowheader"
            >
              Ações do mês
            </div>
            {spans.map((s) => (
              <div
                key={s.month}
                className="grid content-start gap-1 border-t-2 border-l px-2 py-1.5"
                style={{ gridColumn: `${col(s.start)} / span ${s.span}`, gridRow: notesLine }}
              >
                {(notes.get(s.month) ?? []).map((n, i) => (
                  <p key={i} className={cn("m-0 leading-snug", n.struck && "text-muted-foreground line-through")}>
                    {n.mark && <strong>{n.mark}</strong>}
                    {n.mark ? " " : ""}
                    <TimelineTrackingButton
                      taskId={n.taskId}
                      className="text-left font-medium text-primary hover:underline"
                      label={`Acompanhar ação: ${n.title}`}
                    >
                      {n.title}
                    </TimelineTrackingButton>
                    {n.origin ? ` ${n.origin}` : ""}
                    {n.responsible ? <span className="text-muted-foreground"> Resp.: {n.responsible}</span> : null}
                  </p>
                ))}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
