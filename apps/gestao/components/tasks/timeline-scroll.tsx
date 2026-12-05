"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

const COOKIE_PATH = "/acoes/linha-do-tempo";
const RETENTION_SECONDS = 90 * 24 * 60 * 60;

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
    }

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

  return (
    <div ref={ref} className="shell @container scroll-x-reserved h-dvh min-h-0 scroll-pt-20 overflow-y-auto">
      {children}
    </div>
  );
}
