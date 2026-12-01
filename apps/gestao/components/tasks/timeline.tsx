import { Fragment } from "react";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { monthName } from "@/lib/tasks/dates";
import { AREA_COLOR_FILL, type PlanMonth } from "@/lib/tasks/model";
import { monthBands, monthSpans, type TimelineColumn, type TimelineRow } from "@/lib/tasks/timeline";

const LABEL = 1;
const col = (index: number) => index + 2;

/**
 * Linha do tempo como a aba Datas da planilha: uma coluna por sábado, os meses em cima, a seção de serviço e o tema de
 * cada mês, e uma linha por órgão com os eventos (cor da seção, supersábado em destaque) e, antes deles, a barra clara
 * da preparação com quem prepara. ! = fim das inscrições.
 */
export function Timeline({
  columns,
  rows,
  months,
  sectionFill,
  sectionName,
  todayColumn,
}: {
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
  const lastLine = 4 + heights.reduce((a, b) => a + b, 0);
  return (
    <div className="scroll-x-reserved surface">
      <div
        className="grid text-[11px]"
        style={{
          gridTemplateColumns: `minmax(8.5rem, max-content) repeat(${columns.length}, minmax(1.9rem, 1fr))`,
          gridTemplateRows: `auto auto auto repeat(${Math.max(1, lastLine - 4)}, minmax(1.75rem, auto))`,
        }}
        role="table"
        aria-label="Linha do tempo"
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
          className="sticky left-0 z-20 border-b bg-card px-2 py-1 font-semibold"
          style={{ gridColumn: LABEL, gridRow: 1 }}
          role="columnheader"
        >
          Mês
        </div>
        {spans.map((s) => (
          <div
            key={s.month}
            className="border-b border-l bg-muted px-1 py-1 text-center font-semibold uppercase"
            style={{ gridColumn: `${col(s.start)} / span ${s.span}`, gridRow: 1 }}
            role="columnheader"
          >
            {monthName(s.month)}
          </div>
        ))}
        {/* sábados */}
        <div
          className="sticky left-0 z-20 border-b bg-card px-2 py-0.5 text-muted-foreground"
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
          className="sticky left-0 z-20 border-b bg-card px-2 py-1 font-semibold"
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
              className="sticky left-0 z-20 flex items-start border-t bg-card px-2 py-1 font-semibold"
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
                    {item.from < item.start && (
                      <Link
                        href={item.prepTaskId ? `/acoes/${item.prepTaskId}` : "/acoes/eventos"}
                        className="z-10 m-0.5 flex min-w-0 items-center rounded-sm border border-dashed px-1 italic hover:underline"
                        style={{
                          gridColumn: `${col(item.from)} / ${col(item.start)}`,
                          gridRow,
                          background: `${fill}66`,
                          borderColor: fill,
                        }}
                        title={`${item.prepLabel ?? ""} – Preparação de ${item.title}`}
                      >
                        <span className="truncate">
                          [{item.prepLabel} – prep. {item.label}]
                        </span>
                      </Link>
                    )}
                    <div
                      aria-hidden
                      className={cn(
                        "z-10 m-0.5 rounded-sm",
                        item.highlight && "ring-2 ring-foreground/60",
                        item.clippedStart && "rounded-l-none",
                        item.clippedEnd && "rounded-r-none",
                      )}
                      style={{ gridColumn: `${col(item.start)} / ${col(item.end) + 1}`, gridRow, background: fill }}
                    />
                    <Link
                      href={`/acoes/eventos#${item.eventId}`}
                      className="z-10 m-0.5 flex min-w-0 items-center px-1 font-semibold whitespace-nowrap hover:underline"
                      style={{ gridColumn: `${col(item.start)} / ${col(item.labelEnd) + 1}`, gridRow }}
                      title={item.title}
                    >
                      <span className="truncate">{item.label}</span>
                    </Link>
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
      </div>
    </div>
  );
}
