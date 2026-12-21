import { Fragment, type ReactNode } from "react";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { monthName, monthOf } from "@/lib/tasks/dates";
import type { PlanMonth, SectionInfo } from "@/lib/tasks/model";
import {
  monthBands,
  monthSpans,
  monthStruck,
  type MonthNote,
  type TimelineColumn,
  type TimelineRow,
  superSaturdays,
} from "@/lib/tasks/timeline";
import { TimelineTrackingButton } from "@/components/tasks/timeline-tracking";
import { TimelineBar } from "@/components/tasks/timeline-bar";
import { TimelineDayMenu } from "@/components/tasks/timeline-day-menu";

const LABEL = 1;
const col = (index: number) => index + 2;

/**
 * Linha do tempo como a aba Datas da planilha: uma coluna por semana (rotulada pelo sábado), desde a margem de novembro
 * do ano anterior, os meses em cima, a seção de serviço de cada
 * mês, e uma linha por órgão com os eventos (`TimelineBar`: barra clara da preparação com o bloco do evento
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
  collapsed,
  toggleHref,
  editPlan,
}: {
  /**
   * Editor das Ações: clique direito no número do sábado marca o supersábado e troca a seção de serviço do mês (só nos
   * meses do plano, `inPlan` recebe o 1º dia do mês).
   */
  editPlan?: { planId: string; sections: SectionInfo[]; inPlan: (month: string) => boolean };
  /** Órgãos reduzidos a uma linha só (a primeira faixa; as outras viram "+N" no rótulo). */
  collapsed: (organizerId: string) => boolean;
  /** Link que recolhe ou expande as faixas de um órgão. */
  toggleHref: (organizerId: string) => string;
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
  const supers = superSaturdays(rows, months, columns);
  // linhas da grade: 1 meses, 2 sábados, 3 seção de serviço; cada órgão ocupa uma linha por faixa
  // recolhido: só a primeira faixa do órgão
  const shown = rows.map((row) => (collapsed(row.organizer.id) ? row.lanes.slice(0, 1) : row.lanes));
  const heights = shown.map((lanes) => Math.max(1, lanes.length));
  const placed = rows.map((row, i) => ({
    row,
    lanes: shown[i],
    hidden: row.lanes.slice(shown[i].length).flat(),
    first: 4 + heights.slice(0, i).reduce((a, b) => a + b, 0),
  }));
  const notesLine = 4 + heights.reduce((a, b) => a + b, 0);
  const hasNotes = [...notes.values()].some((n) => n.length > 0);
  const lastLine = notesLine + (hasNotes ? 1 : 0);
  return (
    <div className="overflow-clip surface">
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
            style={{ gridColumn: col(todayColumn), gridRow: `4 / ${Math.max(5, lastLine)}` }}
          />
        )}
        <HeaderRows
          className="sticky top-0 z-50 col-span-full row-span-3 row-start-1 grid grid-cols-subgrid grid-rows-subgrid bg-card"
          months={months}
          editPlan={editPlan}
        >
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
          {columns.map((c, i) => {
            const events = supers.get(i);
            const label = events?.length ? `Supersábado: ${events.join(", ")}` : events ? "Supersábado" : undefined;
            return (
              <div
                key={c.saturday}
                className={cn(
                  "relative border-b border-l py-0.5 text-center num text-muted-foreground",
                  // supersábado: negrito, fundo neutro e moldura escura (hoje continua roxo)
                  events && "z-10 bg-muted font-bold text-foreground shadow-[inset_0_0_0_2px_var(--color-foreground)]",
                  todayColumn === i && "border-x border-x-primary/40 bg-primary/5 font-bold text-primary",
                )}
                style={{ gridColumn: col(i), gridRow: 2 }}
                title={label}
                data-plan-day={editPlan?.inPlan(monthOf(c.saturday)) ? c.saturday : undefined}
              >
                {Number(c.saturday.slice(8, 10))}
                {label && <span className="sr-only"> ({label.toLowerCase()})</span>}
              </div>
            );
          })}
          {/* seção de serviço */}
          <div
            className="sticky left-0 z-40 border-r border-b bg-card px-2 py-1 font-semibold"
            style={{ gridColumn: LABEL, gridRow: 3 }}
          >
            Seção de serviço
          </div>
          {bands.map((b) => (
            <div
              key={b.month}
              className="truncate border-b border-l px-1 py-1 text-center"
              style={{
                gridColumn: `${col(b.start)} / span ${b.span}`,
                gridRow: 3,
                background: b.serviceSectionId ? sectionFill(b.serviceSectionId) : undefined,
              }}
              title={b.serviceSectionId ? sectionName(b.serviceSectionId) : undefined}
            >
              {b.serviceSectionId ? sectionName(b.serviceSectionId) : ""}
            </div>
          ))}
        </HeaderRows>
        {placed.map(({ row, lanes, hidden, first }) => (
          <Fragment key={row.organizer.id}>
            <div
              className="sticky left-0 z-40 flex items-start gap-1 border-t border-r bg-card px-1 py-1 font-semibold"
              style={{ gridColumn: LABEL, gridRow: `${first} / span ${Math.max(1, lanes.length)}` }}
              role="rowheader"
            >
              {row.lanes.length > 1 ? (
                <Link
                  href={toggleHref(row.organizer.id)}
                  scroll={false}
                  className="-my-0.5 grid size-5 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={
                    hidden.length
                      ? `Mostrar todas as linhas de ${row.organizer.name}`
                      : `Reduzir ${row.organizer.name} a uma linha`
                  }
                  title={hidden.length ? "Mostrar todas as linhas" : "Reduzir a uma linha"}
                >
                  {hidden.length ? <IconChevronRight className="size-3.5" /> : <IconChevronDown className="size-3.5" />}
                </Link>
              ) : (
                <span aria-hidden className="size-5 shrink-0" />
              )}
              <span className="grid">
                {row.organizer.name}
                {hidden.length > 0 && (
                  <span
                    className="font-normal text-muted-foreground"
                    title={hidden.map((item) => item.title).join(" · ")}
                  >
                    +{hidden.length} {hidden.length === 1 ? "evento" : "eventos"}
                  </span>
                )}
              </span>
            </div>
            {lanes.map((lane, laneIndex) =>
              lane.map((item) => {
                const fill = item.fill;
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
                      className={cn(
                        "text-left font-medium text-primary",
                        n.struck ? "line-through" : "hover:underline",
                      )}
                      label={`Acompanhar ação: ${n.title}`}
                    >
                      {n.title}
                    </TimelineTrackingButton>
                    {n.origin ? ` ${n.origin}` : ""}
                    {n.responsible ? (
                      <span className="text-muted-foreground">
                        {" "}
                        Resp.:{" "}
                        <span
                          className={cn(n.pending.includes("responsavel") && "font-semibold text-destructive")}
                          title={n.pending.includes("responsavel") ? "Responsável a definir" : undefined}
                        >
                          {n.responsible}
                        </span>
                      </span>
                    ) : null}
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

/** Linhas de cabeçalho (meses, sábados, seção de serviço); para o Editor, com o menu do sábado. */
function HeaderRows({
  className,
  months,
  editPlan,
  children,
}: {
  className: string;
  months: PlanMonth[];
  editPlan?: { planId: string; sections: SectionInfo[] };
  children: ReactNode;
}) {
  if (!editPlan) return <div className={className}>{children}</div>;
  return (
    <TimelineDayMenu planId={editPlan.planId} months={months} sections={editPlan.sections} className={className}>
      {children}
    </TimelineDayMenu>
  );
}
