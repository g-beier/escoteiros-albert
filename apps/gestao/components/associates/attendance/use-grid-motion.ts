"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";

/** Ritmo da seta segurada: uma célula por vez, sempre no mesmo intervalo (a repetição do teclado varia e atropela). */
const HOLD_STEP_MS = 60;
/** Quanto menor, mais rápido a rolagem alcança a célula. */
const SCROLL_EASE_MS = 45;

/** Rola a grade até a célula deslizando; sem animação com "reduzir movimento" ou `instant`. */
export function useGlide(gridRef: RefObject<HTMLElement | null>) {
  // um movimento só: cada passo muda o destino, sem recomeçar a animação (senão ela fica para trás)
  const glide = useRef<{ frame: number; last: number; left: number; top: number; toLeft: number; toTop: number }>(null);
  const cancel = useCallback(() => {
    if (glide.current) cancelAnimationFrame(glide.current.frame);
    glide.current = null;
  }, []);
  useEffect(() => cancel, [cancel]);
  return useCallback(
    (cells: (HTMLElement | null | undefined)[], instant = false) => {
      const grid = gridRef.current;
      if (!grid) return;
      const left = grid.scrollLeft;
      const top = grid.scrollTop;
      // o navegador calcula o destino (com as margens das partes fixas); nada é pintado antes de voltar à origem
      for (const cell of cells) cell?.scrollIntoView({ block: "nearest", inline: "nearest" });
      const toLeft = grid.scrollLeft;
      const toTop = grid.scrollTop;
      if (instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return cancel();
      if (toLeft === left && toTop === top) return;
      grid.scrollTo({ left, top, behavior: "instant" });
      if (glide.current) {
        Object.assign(glide.current, { toLeft, toTop });
        return;
      }
      const tick = (now: number) => {
        const g = glide.current;
        if (!g) return;
        // a pessoa rolou no meio do caminho: vale a rolagem dela
        if (Math.abs(grid.scrollLeft - g.left) > 2 || Math.abs(grid.scrollTop - g.top) > 2) return cancel();
        const part = 1 - Math.exp(-Math.max(0, now - g.last) / SCROLL_EASE_MS);
        g.last = now;
        g.left += (g.toLeft - g.left) * part;
        g.top += (g.toTop - g.top) * part;
        const done = Math.abs(g.toLeft - g.left) < 1 && Math.abs(g.toTop - g.top) < 1;
        grid.scrollTo({ left: done ? g.toLeft : g.left, top: done ? g.toTop : g.top, behavior: "instant" });
        if (done) glide.current = null;
        else g.frame = requestAnimationFrame(tick);
      };
      glide.current = { frame: requestAnimationFrame(tick), last: performance.now(), left, top, toLeft, toTop };
    },
    [gridRef, cancel],
  );
}

/**
 * Seta segurada: a partir da primeira repetição do teclado, anda em ritmo constante até soltar (ou apertar outra
 * tecla, ou a grade perder o foco). `step` é chamado sempre com o estado do último render.
 */
export function useHeldKey(step: (key: string, shift: boolean) => void) {
  const latest = useRef(step);
  useLayoutEffect(() => {
    latest.current = step;
  });
  const held = useRef<{ key: string; frame: number } | null>(null);
  const stop = useCallback(() => {
    if (held.current) cancelAnimationFrame(held.current.frame);
    held.current = null;
  }, []);
  const start = useCallback(
    (key: string, shift: boolean) => {
      if (held.current?.key === key) return;
      stop();
      latest.current(key, shift);
      let due = performance.now() + HOLD_STEP_MS;
      const tick = (now: number) => {
        if (!held.current) return;
        held.current.frame = requestAnimationFrame(tick);
        if (now < due) return;
        // atrasou (aparelho lento): segue daqui, sem recuperar passos de uma vez
        due = Math.max(due + HOLD_STEP_MS, now);
        latest.current(key, shift);
      };
      held.current = { key, frame: requestAnimationFrame(tick) };
    },
    [stop],
  );
  useEffect(() => {
    window.addEventListener("keyup", stop);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      window.removeEventListener("keyup", stop);
      window.removeEventListener("blur", stop);
    };
  }, [stop]);
  return { start, stop };
}
