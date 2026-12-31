"use client";

import type { CSSProperties } from "react";
import { cn } from "@geas/ui/lib/utils";
import { EventCardButton } from "@/components/tasks/timeline-card";
import { EventDays, fadedFill } from "@/components/tasks/timeline-legend";
import { eventDatesLabel } from "@/lib/tasks/labels";
import { WEEK_WIDTH, type TimelineItem } from "@/lib/tasks/timeline";

/** Folga entre o bloco e a divisa da semana. */
const GAP = 2;

/**
 * Um evento na linha do tempo, como um botão só: a faixa desbotada da preparação, encostada no bloco do evento, que
 * ocupa só a semana em que ele começa. Tudo em uma linha de 12px: o nome que não cabe termina em reticências (inteiro na
 * faixa, no cartão e no `title`). O texto da faixa fica preso ao lado da coluna dos órgãos e encolhe antes de encostar no
 * evento (`--calendar-seen`, a parte da grade que já rolou, vem de `TimelineScroll`). A faixa cobre as divisas da grade e
 * as redesenha por cima da cor, interrompidas só atrás do texto.
 */
export function TimelineBar({
  item,
  year,
  gridColumn,
  gridRow,
  tabIndex,
  monthStarts,
}: {
  item: TimelineItem;
  year: number;
  /** Colunas da grade ocupadas: da preparação à última parte ou data alternativa. */
  gridColumn: string;
  gridRow: number;
  tabIndex: number;
  /** Colunas em que começa um mês: a divisa delas é mais forte. */
  monthStarts: number[];
}) {
  const pendingDate = item.pending.includes("data");
  const pendingPrep = item.pending.includes("responsavel");
  const x = (column: number) => (column - item.from) * WEEK_WIDTH;
  const block = cn(
    // os vãos entre os blocos deixam o clique passar para o que estiver embaixo
    "pointer-events-auto absolute inset-y-0 truncate rounded-md px-1.5 leading-7 group-hover/bar:brightness-95",
    item.painted && !item.cancelled ? "font-semibold" : "font-medium",
    item.cancelled && "text-muted-foreground",
    item.struck && "line-through",
  );
  const week = (column: number, joined = false): CSSProperties => ({
    left: x(column) + (joined ? 0 : GAP),
    width: WEEK_WIDTH - (joined ? GAP : 2 * GAP),
  });
  // divisas dentro da faixa; a do evento já é a borda do bloco
  const dividers = Array.from({ length: Math.max(0, item.start - item.from - 1) }, (_, i) => item.from + 1 + i);
  const bandEnd = item.start * WEEK_WIDTH;
  return (
    <EventCardButton
      item={item}
      year={year}
      tabIndex={tabIndex}
      title={`${eventDatesLabel(item, year)} – ${item.title}`}
      className="group/bar pointer-events-none relative z-10 my-px h-7 cursor-pointer text-left outline-none focus-visible:z-30"
      style={{ gridColumn, gridRow }}
    >
      {item.hasPrep && (
        <span
          className="pointer-events-auto absolute inset-y-0 left-0 rounded-l-md"
          style={{ width: x(item.start), background: fadedFill(item.fill) }}
        >
          {dividers.map((column) => (
            <span
              key={column}
              aria-hidden
              className={cn(
                "absolute inset-y-0 w-px",
                monthStarts.includes(column) ? "bg-foreground/35" : "bg-foreground/15",
              )}
              style={{ left: x(column) }}
            />
          ))}
          <span
            data-event-band
            className={cn(
              "sticky left-(--timeline-label) block w-max truncate rounded-md px-2 leading-7 text-muted-foreground",
              item.struck && "line-through",
            )}
            style={{
              background: fadedFill(item.fill),
              maxWidth: `calc(${bandEnd}px - max(${item.from * WEEK_WIDTH}px, var(--calendar-seen, 0px)))`,
            }}
          >
            <span className={cn(pendingPrep && "font-semibold text-destructive")}>{item.prepLabel}</span>
            {" · "}
            <span className="font-semibold text-foreground group-hover/bar:underline">
              {item.title}, <EventDays pending={pendingDate}>{eventDatesLabel(item, year)}</EventDays>
            </span>
            {item.registrationLabel && <span className="num"> · {item.registrationLabel}</span>}
          </span>
        </span>
      )}
      <span
        data-event-name
        className={cn(block, item.hasPrep && "rounded-l-none")}
        style={{ ...week(item.start, item.hasPrep), background: item.painted ? item.fill : undefined }}
      >
        <EventDays pending={pendingDate}>{item.days}</EventDays> –{" "}
        <span className={cn(!item.struck && "group-hover/bar:underline")}>{item.name}</span>
        {item.cancelled && <span className="sr-only"> (cancelado)</span>}
      </span>
      {item.partSpans.map((part) => (
        <span
          key={part.start}
          className={block}
          style={{ ...week(part.start), background: item.painted ? item.fill : undefined }}
        >
          <EventDays pending={pendingDate}>{part.days}</EventDays> – {item.name}
        </span>
      ))}
      {item.alternativeSpans.map((alt) => (
        <span
          key={alt.start}
          className={block}
          style={{ ...week(alt.start), background: item.painted ? fadedFill(item.fill) : undefined }}
        >
          <EventDays pending={!item.cancelled}>{alt.days}</EventDays>
        </span>
      ))}
      {/* foco: por dentro, no contorno exato da faixa com o bloco */}
      <span
        aria-hidden
        className="absolute inset-y-0 hidden rounded-md border-2 border-primary group-focus-visible/bar:block"
        style={{
          left: item.hasPrep ? 0 : GAP,
          width: x(item.start) + WEEK_WIDTH - (item.hasPrep ? GAP : 2 * GAP),
        }}
      />
    </EventCardButton>
  );
}
