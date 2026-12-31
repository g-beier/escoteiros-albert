"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** Diferença, em px, que o último cartão absorve: até duas linhas de lista. Acima dela, entram as peças (`BrandFill`). */
const SMALL_GAP = 128;

/**
 * Colunas de cartões cujos fins quase coincidem: o último cartão da coluna mais curta cresce até alinhar com o da mais
 * longa. É medido, e não CSS, porque só vale para diferença pequena, e ela depende dos cartões que cada pessoa vê.
 */
export function AlignBottoms({
  className,
  style,
  children,
}: {
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // sem dependências: os cartões podem mudar a cada render
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const cards = [...root.querySelectorAll<HTMLElement>("section.surface")];
    const align = () => {
      for (const card of cards) card.style.minHeight = "";
      const lasts = new Map<number, { card: HTMLElement; bottom: number; height: number }>();
      for (const card of cards) {
        const { left, bottom, height } = card.getBoundingClientRect();
        const column = Math.round(left);
        if (bottom > (lasts.get(column)?.bottom ?? -Infinity)) lasts.set(column, { card, bottom, height });
      }
      const end = Math.max(...[...lasts.values()].map((last) => last.bottom));
      for (const { card, bottom, height } of lasts.values()) {
        const gap = end - bottom;
        if (gap > 0 && gap <= SMALL_GAP) card.style.minHeight = `${height + gap}px`;
      }
    };
    align();
    const observer = new ResizeObserver(align);
    for (const element of [root, ...cards]) observer.observe(element);
    return () => observer.disconnect();
  });
  return (
    <div ref={ref} className={className} style={style}>
      {children}
    </div>
  );
}
