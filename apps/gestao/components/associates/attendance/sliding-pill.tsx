"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * Fundo do rótulo ativo num cabeçalho horizontal: um só, que desliza de um rótulo (`data-pill="<índice>"`) ao outro.
 * Fica dentro da primeira célula da linha, que precisa ser `relative`; os rótulos ficam por cima (`relative z-[1]`) e
 * não mudam para uma cor clara, então continuam legíveis no meio do caminho.
 */
export function SlidingPill({ index }: { index: number }) {
  const pill = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = pill.current;
    const host = el?.closest("th");
    if (!el || !host) return;
    const label = host.parentElement?.querySelector<HTMLElement>(`[data-pill="${index}"]`);
    if (!label) {
      el.style.opacity = "0";
      return;
    }
    const place = () => {
      const from = host.getBoundingClientRect();
      const to = label.getBoundingClientRect();
      // estava escondida: aparece no lugar, sem atravessar o cabeçalho
      const appearing = el.style.opacity !== "1";
      if (appearing) el.style.transition = "none";
      el.style.transform = `translate(${to.left - from.left}px, ${to.top - from.top}px)`;
      el.style.width = `${to.width}px`;
      el.style.height = `${to.height}px`;
      el.style.opacity = "1";
      if (appearing) {
        el.getBoundingClientRect();
        el.style.transition = "";
      }
    };
    place();
    // a fonte carrega ou o nome muda de largura
    const observer = new ResizeObserver(place);
    observer.observe(label);
    return () => observer.disconnect();
  }, [index]);
  return (
    <span
      ref={pill}
      aria-hidden
      data-sliding-pill
      style={{ opacity: 0 }}
      className="pointer-events-none absolute top-0 left-0 rounded-full bg-primary/20 transition-[transform,width] duration-100 ease-out motion-reduce:transition-none"
    />
  );
}
