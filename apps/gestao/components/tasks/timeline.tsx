import { Fragment, type CSSProperties, type ReactNode } from "react";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { monthName, monthOf } from "@/lib/tasks/dates";
import { SATURDAY_PLACE_LABELS, type PlanMonth, type SaturdayPlace, type SectionInfo } from "@/lib/tasks/model";
import {
  LABEL_WIDTH,
  NOTES_ROW,
  WEEK_WIDTH,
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
/** Primeira linha dos órgãos: antes vêm mês, sábado, local e seção de serviço. */
const FIRST_ROW = 5;
/** Divisa entre as semanas e, mais forte, entre os meses. */
const WEEK_LINE = "border-l";
const MONTH_LINE = "border-l border-l-foreground/35";

/**
 * Linha do tempo como a aba Datas da planilha: uma coluna de 190px por semana (rotulada pelo sábado), desde a margem de
 * novembro do ano anterior; em cima, o mês, o sábado (cinza perto de feriado, `*` no supersábado), o local e a seção de
 * serviço, repetidos a cada semana; e uma linha por órgão com os eventos (`TimelineBar`), todas da mesma altura. "Ações
 * do mês" só tem as divisas dos meses. Só nas telas largas; no celular, a mesma lista vira `TimelineAgenda`.
 */
export function Timeline({
  columns,
  rows,
  months,
  places,
  holidays,
  sectionFill,
  sectionName,
  todayColumn,
  year,
  today,
  notes,
  collapsed,
  toggleHref,
  editPlan,
  inPlan,
}: {
  /**
   * Editor das Ações: o sábado, o local e a seção de serviço viram botões, com o menu que muda cada um (só nos meses do
   * plano).
   */
  editPlan?: { planId: string; sections: SectionInfo[] };
  /** Mês (1º dia) dentro do plano: os de antes dele não têm seção de serviço nem supersábado. */
  inPlan: (month: string) => boolean;
  /** Órgãos recolhidos: só o nome e quantos eventos têm. */
  collapsed: (rowId: string) => boolean;
  /** Link que recolhe ou expande um órgão (ou as ações do mês, `NOTES_ROW`). */
  toggleHref: (rowId: string) => string;
  year: number;
  today: string;
  /** Faixa "Ações do mês" por mês (1º dia). */
  notes: Map<string, MonthNote[]>;
  columns: TimelineColumn[];
  rows: TimelineRow[];
  /** Meses do plano. */
  months: PlanMonth[];
  /** Local de cada sábado que tem um. */
  places: Record<string, SaturdayPlace>;
  /** Sábados perto de feriado (`saturdaysNearHolidays`). */
  holidays: Map<string, { bridge: boolean; names: string[] }>;
  sectionFill: (sectionId: string) => string;
  sectionName: (sectionId: string) => string;
  todayColumn: number | null;
}) {
  const spans = monthSpans(columns);
  const service = new Map(monthBands(columns, months).map((b) => [b.month, b.serviceSectionId]));
  // divisa de mês: mais forte (a primeira coluna já encosta nos rótulos)
  const line = (i: number) => (i > 0 && columns[i].month !== columns[i - 1].month ? MONTH_LINE : WEEK_LINE);
  const supers = superSaturdays(rows, months, columns);
  // cada órgão ocupa uma linha da grade por faixa (recolhido, uma só)
  const heights = rows.map((row) => (collapsed(row.organizer.id) ? 1 : Math.max(1, row.lanes.length)));
  const placed = rows.map((row, i) => ({
    row,
    height: heights[i],
    closed: collapsed(row.organizer.id),
    first: FIRST_ROW + heights.slice(0, i).reduce((a, b) => a + b, 0),
  }));
  const notesLine = FIRST_ROW + heights.reduce((a, b) => a + b, 0);
  const noteCount = [...notes.values()].reduce((sum, list) => sum + list.length, 0);
  const notesClosed = collapsed(NOTES_ROW);
  const eventLines = Math.max(1, notesLine - FIRST_ROW);
  return (
    <div className="overflow-clip surface">
      <div
        className="grid w-max text-[12px]/[18px]"
        style={
          {
            "--timeline-label": `${LABEL_WIDTH}px`,
            gridTemplateColumns: `${LABEL_WIDTH}px repeat(${columns.length}, ${WEEK_WIDTH}px)`,
            gridTemplateRows: `repeat(4, auto) repeat(${eventLines}, minmax(30px, auto))${noteCount ? " auto" : ""}`,
          } as CSSProperties
        }
        role="region"
        aria-label="Calendário"
        data-calendar-grid
      >
        {columns.map((c, i) => (
          <div
            key={c.saturday}
            aria-hidden
            className={cn("pointer-events-none", line(i))}
            style={{ gridColumn: col(i), gridRow: `${FIRST_ROW} / span ${eventLines}` }}
          />
        ))}
        <HeaderRows
          className="sticky top-0 z-50 col-span-full row-span-4 row-start-1 grid grid-cols-subgrid grid-rows-subgrid border-b border-b-foreground/35 bg-card"
          months={months}
          places={places}
          editPlan={editPlan}
        >
          {HEADINGS.map((heading, i) => (
            <div
              key={heading}
              className="sticky left-0 z-40 border-r bg-card px-2.5 py-0.5 font-semibold"
              style={{ gridColumn: LABEL, gridRow: i + 1 }}
            >
              {heading}
            </div>
          ))}
          {columns.map((c, i) => {
            const month = monthOf(c.saturday);
            const planned = inPlan(month);
            const canEdit = Boolean(editPlan && planned);
            const day = `${Number(c.saturday.slice(8, 10))} de ${monthName(month).toLowerCase()}`;
            const events = supers.get(i);
            const near = holidays.get(c.saturday);
            const isToday = todayColumn === i;
            const about = [
              events && (events.length ? `Supersábado: ${events.join(", ")}` : "Supersábado"),
              near && `Feriado próximo: ${near.names.join(", ")}`,
              isToday && "Semana de hoje",
            ]
              .filter(Boolean)
              .join(". ");
            const place = places[c.saturday];
            const sectionId = service.get(c.month);
            const section = sectionId ? sectionName(sectionId) : "";
            return (
              <Fragment key={c.saturday}>
                <div
                  className={cn(
                    "border-b bg-muted py-0.5 text-center font-semibold",
                    line(i),
                    monthStruck(c.month, today) && "text-muted-foreground line-through",
                  )}
                  style={{ gridColumn: col(i), gridRow: 1 }}
                >
                  {monthName(c.month)}
                </div>
                <HeaderCell
                  edit={canEdit && { "data-plan-day": c.saturday }}
                  className={cn(
                    "text-[15px] font-bold",
                    line(i),
                    near && (near.bridge ? "bg-holiday-bridge" : "bg-holiday"),
                  )}
                  style={{ gridColumn: col(i), gridRow: 2 }}
                  title={about || undefined}
                  data-today={isToday ? i : undefined}
                >
                  <span className={cn("num", isToday && "rounded-full bg-primary px-2 text-primary-foreground")}>
                    {c.saturday.slice(8, 10)}
                    {events && "*"}
                  </span>
                  <span className="sr-only">
                    {" "}
                    de {monthName(month).toLowerCase()}
                    {about && ` (${about})`}
                  </span>
                </HeaderCell>
                <HeaderCell
                  edit={canEdit && { "data-plan-place": c.saturday }}
                  className={cn("border-t text-muted-foreground", line(i))}
                  style={{ gridColumn: col(i), gridRow: 3 }}
                >
                  {place ? SATURDAY_PLACE_LABELS[place] : canEdit ? <span aria-hidden>–</span> : null}
                  {canEdit && <span className="sr-only">, local do sábado, {day}</span>}
                </HeaderCell>
                <HeaderCell
                  edit={canEdit && { "data-plan-month": c.month }}
                  className={cn(
                    "truncate border-t px-1 font-medium",
                    line(i),
                    // sem seção num mês do plano: a definir, em vermelho como nos outros campos
                    !section && planned && "font-semibold text-destructive",
                  )}
                  style={{
                    gridColumn: col(i),
                    gridRow: 4,
                    background: sectionId ? sectionFill(sectionId) : undefined,
                  }}
                >
                  {section || (planned ? "A definir" : "")}
                  {canEdit && <span className="sr-only">, seção de serviço de {monthName(c.month).toLowerCase()}</span>}
                </HeaderCell>
              </Fragment>
            );
          })}
        </HeaderRows>
        {placed.map(({ row, height, closed, first }) => {
          // na ordem das datas, para as setas do teclado; uma parada de Tab por órgão: o próximo evento
          const items = row.lanes
            .flatMap((lane, laneIndex) => lane.map((item) => ({ item, laneIndex })))
            .sort((a, b) => a.item.startsOn.localeCompare(b.item.startsOn));
          const entry = (items.find(({ item }) => (item.endsOn ?? item.startsOn) >= today) ?? items.at(-1))?.item.id;
          return (
            <Fragment key={row.organizer.id}>
              <RowLabel
                name={row.organizer.name}
                closed={closed}
                count={`${items.length} ${items.length === 1 ? "evento" : "eventos"}`}
                href={toggleHref(row.organizer.id)}
                className="border-t border-t-foreground/35"
                gridRow={`${first} / span ${height}`}
              />
              {!closed && (
                <ul className="contents" aria-label={`Eventos: ${row.organizer.name}`} data-event-list>
                  {items.map(({ item, laneIndex }) => (
                    <li key={item.id} className="contents">
                      <TimelineBar
                        item={item}
                        year={year}
                        gridColumn={`${col(item.from)} / ${col(item.end) + 1}`}
                        gridRow={first + laneIndex}
                        tabIndex={item.id === entry ? 0 : -1}
                      />
                    </li>
                  ))}
                </ul>
              )}
              <div
                aria-hidden
                className="pointer-events-none border-t border-t-foreground/35"
                style={{ gridColumn: `2 / ${columns.length + 2}`, gridRow: first }}
              />
            </Fragment>
          );
        })}
        {/* ações do mês: só as divisas dos meses, sem as das semanas */}
        {noteCount > 0 && (
          <>
            <RowLabel
              name="Ações do mês"
              closed={notesClosed}
              count={`${noteCount} ${noteCount === 1 ? "ação" : "ações"}`}
              href={toggleHref(NOTES_ROW)}
              className="border-t border-t-foreground/35"
              gridRow={`${notesLine}`}
            />
            {spans.map((s, i) => (
              <div
                key={s.month}
                className={cn("border-t border-t-foreground/35 px-2.5 py-1.5", i > 0 && MONTH_LINE)}
                data-month-notes
                style={{ gridColumn: `${col(s.start)} / span ${s.span}`, gridRow: notesLine }}
              >
                {!notesClosed && (
                  <div className="grid gap-1.5">
                    {(notes.get(s.month) ?? []).map((n) => (
                      <MonthNoteLine key={n.taskId} note={n} />
                    ))}
                  </div>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

const HEADINGS = ["Mês", "Sábado", "Local", "Seção de serviço"];

/** Célula do cabeçalho: um botão com o menu do sábado para quem edita o plano; senão, só o texto. */
function HeaderCell({
  edit,
  className,
  ...props
}: {
  /** O atributo que diz ao menu (`TimelineDayMenu`) o que a célula muda. */
  edit: false | Record<`data-plan-${string}`, string>;
  className: string;
  style: CSSProperties;
  title?: string;
  "data-today"?: number;
  children: ReactNode;
}) {
  const base = cn("min-w-0 py-0.5 text-center", className);
  return edit ? (
    <button
      type="button"
      aria-haspopup="menu"
      {...edit}
      {...props}
      className={cn(
        base,
        "cursor-pointer hover:underline focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
      )}
    />
  ) : (
    <div {...props} className={base} />
  );
}

/** Rótulo de uma linha (órgão ou ações do mês), com a seta que a recolhe; acompanha a rolagem enquanto a linha aparece. */
function RowLabel({
  name,
  closed,
  count,
  href,
  className,
  gridRow,
}: {
  name: string;
  closed: boolean;
  count: string;
  href: string;
  className: string;
  gridRow: string;
}) {
  const Chevron = closed ? IconChevronRight : IconChevronDown;
  return (
    <div
      className={cn("sticky left-0 z-40 border-r bg-card px-1", className)}
      style={{ gridColumn: LABEL, gridRow }}
      data-row-label
    >
      <div className="sticky top-24 flex items-start gap-1">
        <Link
          href={href}
          scroll={false}
          className="mt-1 grid size-5 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={closed ? `Mostrar ${name}` : `Recolher ${name}`}
          title={closed ? "Mostrar" : "Recolher"}
        >
          <Chevron className="size-3.5" aria-hidden />
        </Link>
        <div className="grid py-1.5">
          <h2 className="m-0 text-[length:inherit] font-semibold">{name}</h2>
          {closed && <span className="num text-muted-foreground">{count}</span>}
        </div>
      </div>
    </div>
  );
}

/** Uma ação do mês: o título abre o acompanhamento; depois, a origem e quem responde. */
export function MonthNoteLine({ note: n }: { note: MonthNote }) {
  const pending = n.pending.includes("responsavel");
  return (
    <p className={cn("m-0 leading-snug", n.struck && "text-muted-foreground line-through")}>
      <TimelineTrackingButton
        taskId={n.taskId}
        className={cn("text-left font-medium text-primary", n.struck ? "line-through" : "hover:underline")}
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
            className={cn(pending && "font-semibold text-destructive")}
            title={pending ? "Responsável a definir" : undefined}
          >
            {n.responsible}
          </span>
        </span>
      ) : null}
    </p>
  );
}

/** Linhas de cabeçalho (mês, sábado, local, seção de serviço); para o Editor, com o menu do sábado. */
function HeaderRows({
  className,
  months,
  places,
  editPlan,
  children,
}: {
  className: string;
  months: PlanMonth[];
  places: Record<string, SaturdayPlace>;
  editPlan?: { planId: string; sections: SectionInfo[] };
  children: ReactNode;
}) {
  if (!editPlan) return <div className={className}>{children}</div>;
  return (
    <TimelineDayMenu
      planId={editPlan.planId}
      months={months}
      places={places}
      sections={editPlan.sections}
      className={className}
    >
      {children}
    </TimelineDayMenu>
  );
}
