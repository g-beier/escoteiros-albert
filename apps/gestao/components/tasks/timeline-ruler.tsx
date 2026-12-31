"use client";

import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@geas/ui/lib/utils";
import { CALENDAR_SCROLLER_ID, gridInset } from "@/components/tasks/timeline-scroll";
import { monthName, monthTitle } from "@/lib/tasks/dates";
import { LABEL_WIDTH, WEEK_WIDTH } from "@/lib/tasks/timeline";

const scrollerOf = (element: Element | null) => element?.closest<HTMLElement>(".shell") ?? null;

/**
 * O ano inteiro numa linha, como barra de rolagem da grade: o trecho à vista se arrasta. Apertar fora dele o traz para
 * baixo do ponteiro, e dali já se arrasta. Pelo teclado: setas (semana), Page Up/Down (mês), Home e End.
 */
export function TimelineRuler({
  spans,
  year,
  className,
}: {
  spans: { month: string; start: number; span: number }[];
  year: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  /** Onde o trecho foi pego, em px a partir da ponta esquerda dele; nulo = ninguém arrasta. */
  const grab = useRef<number | null>(null);
  const weeks = spans.reduce((sum, s) => sum + s.span, 0);

  useLayoutEffect(() => {
    const scroller = scrollerOf(ref.current);
    if (!scroller) return;
    const total = weeks * WEEK_WIDTH;
    const update = () => {
      if (!view.current) return;
      const seen = Math.max(0, scroller.scrollLeft - gridInset(scroller));
      const left = Math.min(1, seen / total);
      const width = Math.min(1 - left, (scroller.clientWidth - LABEL_WIDTH) / total);
      view.current.style.left = `${left * 100}%`;
      // por cima da borda do mapa, com o mesmo raio: os cantos coincidem nas pontas
      view.current.style.width = `calc(${Math.max(0, width) * 100}% + 2px)`;
      const week = Math.min(weeks - 1, Math.round(seen / WEEK_WIDTH));
      const month = spans.findLast((s) => s.start <= week) ?? spans[0];
      view.current.setAttribute("aria-valuenow", String(week));
      if (month) view.current.setAttribute("aria-valuetext", monthTitle(month.month));
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const resize = new ResizeObserver(update);
    resize.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", update);
      resize.disconnect();
    };
  }, [spans, weeks]);

  /** Rola a grade para a ponta esquerda do trecho ficar em `left` px da régua. */
  const moveTo = (left: number) => {
    const scroller = scrollerOf(ref.current);
    if (!scroller || !ref.current) return;
    const seen = (left / ref.current.clientWidth) * weeks * WEEK_WIDTH;
    scroller.scrollLeft = seen > 0 ? gridInset(scroller) + seen : 0;
  };
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !view.current) return;
    const bar = view.current.getBoundingClientRect();
    const inside = event.clientX >= bar.left && event.clientX <= bar.right;
    grab.current = inside ? event.clientX - bar.left : bar.width / 2;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.dragging = "";
    if (!inside) moveTo(event.clientX - event.currentTarget.getBoundingClientRect().left - grab.current);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (grab.current === null) return;
    moveTo(event.clientX - event.currentTarget.getBoundingClientRect().left - grab.current);
  };
  const stop = (event: PointerEvent<HTMLDivElement>) => {
    grab.current = null;
    delete event.currentTarget.dataset.dragging;
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const scroller = scrollerOf(ref.current);
    if (!scroller || event.ctrlKey || event.metaKey || event.altKey) return;
    const month = 4 * WEEK_WIDTH;
    const at = scroller.scrollLeft;
    const next = {
      ArrowLeft: at - WEEK_WIDTH,
      ArrowRight: at + WEEK_WIDTH,
      PageUp: at - month,
      PageDown: at + month,
      Home: 0,
      End: scroller.scrollWidth,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    scroller.scrollLeft = next;
  };

  return (
    <div
      ref={ref}
      className={cn(
        "group/ruler relative grid cursor-pointer touch-none surface text-xs font-semibold select-none data-dragging:cursor-grabbing",
        className,
      )}
      style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}
      onPointerDown={start}
      onPointerMove={drag}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      {spans.map((s) => (
        <span
          key={s.month}
          aria-hidden
          className="overflow-hidden border-l py-1 text-center whitespace-nowrap first:border-l-0"
          style={{ gridColumn: `span ${s.span}` }}
        >
          {monthName(s.month).slice(0, 3)}
          {!s.month.startsWith(String(year)) && ` ${s.month.slice(2, 4)}`}
        </span>
      ))}
      <div
        ref={view}
        role="scrollbar"
        tabIndex={0}
        aria-label="Trecho do ano à vista"
        aria-controls={CALENDAR_SCROLLER_ID}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={weeks - 1}
        aria-valuenow={0}
        onKeyDown={onKeyDown}
        className="absolute -inset-y-px -ml-px cursor-grab rounded-[inherit] border-2 border-primary bg-primary/10 group-data-dragging/ruler:cursor-grabbing group-data-dragging/ruler:bg-primary/20 hover:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      />
    </div>
  );
}
