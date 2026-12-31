"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Button } from "@geas/ui/components/button";
import { WEEK_WIDTH } from "@/lib/tasks/timeline";

/** Para a régua dizer o que ela rola (`aria-controls`). */
export const CALENDAR_SCROLLER_ID = "calendario-rolagem";
const COOKIE_PATH = "/acoes/calendario";
const RETENTION_SECONDS = 90 * 24 * 60 * 60;

/** Onde a grade começa dentro da área de rolagem (a margem da página), em px. */
export function gridInset(scroller: HTMLElement) {
  const grid = scroller.querySelector("[data-calendar-grid]");
  return grid ? grid.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft : 0;
}

/** Leva a semana `column` para junto da coluna dos órgãos. */
export function scrollToColumn(scroller: HTMLElement, column: number, behavior?: ScrollBehavior) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  scroller.scrollTo({
    left: column > 0 ? gridInset(scroller) + column * WEEK_WIDTH : 0,
    behavior: behavior ?? (still ? "auto" : "smooth"),
  });
}

/** Leva a grade a hoje, com a semana anterior à vista. */
function scrollToToday(scroller: HTMLElement, behavior?: ScrollBehavior) {
  const today = scroller.querySelector<HTMLElement>("[data-today]");
  // no celular a grade não aparece
  if (today?.offsetParent) scrollToColumn(scroller, Number(today.dataset.today) - 1, behavior);
}

/** "Hoje": volta à semana de hoje de onde a grade estiver. */
export function TimelineTodayButton() {
  return (
    <Button
      variant="outline"
      onClick={(event) => {
        const scroller = event.currentTarget.closest<HTMLElement>(".shell");
        if (scroller) scrollToToday(scroller);
      }}
    >
      Hoje
    </Button>
  );
}

/** Área de rolagem do Calendário: lembra a posição de cada ano e período e, na primeira visita, abre em hoje. */
export function TimelineScroll({
  year,
  period,
  children,
}: {
  year: number;
  period: "ano" | "1s" | "2s";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const cookieName = `geas-calendar-scroll-${year}-${period}`;

  useLayoutEffect(() => {
    const scroller = ref.current;
    if (!scroller) return;
    const prefix = `${cookieName}=`;
    const saved = document.cookie
      .split("; ")
      .find((cookie) => cookie.startsWith(prefix))
      ?.slice(prefix.length);
    if (saved && /^\d+:\d+$/.test(saved)) {
      const [left, top] = saved.split(":").map(Number);
      scroller.scrollTo(left, top);
    } else scrollToToday(scroller, "auto");

    const position = () =>
      `${Math.max(0, Math.round(scroller.scrollLeft))}:${Math.max(0, Math.round(scroller.scrollTop))}`;
    let lastPosition = position();
    let timer: number | undefined;
    const save = () => {
      window.clearTimeout(timer);
      timer = undefined;
      document.cookie = `${prefix}${lastPosition}; Path=${COOKIE_PATH}; Max-Age=${RETENTION_SECONDS}; SameSite=Lax`;
    };
    const onScroll = () => {
      const next = position();
      if (next === lastPosition) return;
      lastPosition = next;
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 150);
    };
    const flush = () => {
      if (timer !== undefined) save();
    };

    scroller.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      scroller.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flush);
    };
  }, [cookieName]);

  // quanto da grade já passou por baixo da coluna dos órgãos: o texto das faixas de preparação encolhe por ele
  useLayoutEffect(() => {
    const scroller = ref.current;
    const grid = scroller?.querySelector<HTMLElement>("[data-calendar-grid]");
    if (!scroller || !grid) return;
    const inset = gridInset(scroller);
    let last = -1;
    const update = () => {
      const seen = Math.max(0, Math.round(scroller.scrollLeft - inset));
      if (seen === last) return;
      last = seen;
      grid.style.setProperty("--calendar-seen", `${seen}px`);
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    return () => scroller.removeEventListener("scroll", update);
  }, [children]);

  // barras nativas, não `scroll-x-reserved`: estilizar a horizontal faz a vertical ocupar 16px no Chrome do macOS (a
  // régua dos meses já mostra a posição). Onde a barra é clássica (Windows), `overflow-y-scroll` e não `auto`: com
  // `auto`, o Chrome conta a barra no `100cqw` do cabeçalho, do título e da régua, que passam por baixo dela
  return (
    <div
      ref={ref}
      id={CALENDAR_SCROLLER_ID}
      data-page-scroller
      className="shell @container h-dvh min-h-0 scroll-pt-20 overflow-x-auto overflow-y-scroll overscroll-x-contain"
    >
      {children}
    </div>
  );
}
