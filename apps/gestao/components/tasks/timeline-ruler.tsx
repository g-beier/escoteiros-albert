"use client";

import { useLayoutEffect, useRef } from "react";
import { cn } from "@geas/ui/lib/utils";
import { gridInset, scrollToColumn } from "@/components/tasks/timeline-scroll";
import { monthName, monthTitle } from "@/lib/tasks/dates";
import { LABEL_WIDTH, WEEK_WIDTH } from "@/lib/tasks/timeline";

const scrollerOf = (element: Element | null) => element?.closest<HTMLElement>(".shell") ?? null;

/** O ano inteiro numa linha: mostra que trecho da grade está à vista; clicar num mês leva a ele. */
export function TimelineRuler({
  spans,
  year,
  className,
}: {
  spans: { month: string; start: number; span: number }[];
  year: number;
  className?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const view = useRef<HTMLSpanElement>(null);
  const weeks = spans.reduce((sum, s) => sum + s.span, 0);

  useLayoutEffect(() => {
    const scroller = scrollerOf(ref.current);
    if (!scroller) return;
    const total = weeks * WEEK_WIDTH;
    const update = () => {
      if (!view.current) return;
      const left = Math.min(1, Math.max(0, scroller.scrollLeft - gridInset(scroller)) / total);
      const width = Math.min(1 - left, (scroller.clientWidth - LABEL_WIDTH) / total);
      view.current.style.left = `${left * 100}%`;
      // por cima da borda do mapa, com o mesmo raio: os cantos coincidem nas pontas
      view.current.style.width = `calc(${Math.max(0, width) * 100}% + 2px)`;
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, [weeks]);

  return (
    <nav
      ref={ref}
      aria-label="Ir para o mês"
      className={cn("relative grid surface text-xs font-semibold", className)}
      style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
    >
      {spans.map((s) => {
        const other = !s.month.startsWith(String(year));
        return (
          <button
            key={s.month}
            type="button"
            aria-label={monthTitle(s.month)}
            className="overflow-hidden border-l py-1 text-center whitespace-nowrap first:rounded-l-[inherit] first:border-l-0 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset nth-last-2:rounded-r-[inherit]"
            style={{ gridColumn: `span ${s.span}` }}
            onClick={(event) => {
              const scroller = scrollerOf(event.currentTarget);
              if (scroller) scrollToColumn(scroller, s.start);
            }}
          >
            {monthName(s.month).slice(0, 3)}
            {other && ` ${s.month.slice(2, 4)}`}
          </button>
        );
      })}
      <span
        ref={view}
        aria-hidden
        className="pointer-events-none absolute -inset-y-px -ml-px rounded-[inherit] border-2 border-primary bg-primary/10"
      />
    </nav>
  );
}
