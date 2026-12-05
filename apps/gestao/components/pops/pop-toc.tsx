"use client";

import { useEffect, useState } from "react";
import { cn } from "@geas/ui/lib/utils";
import type { PopTocItem } from "@/lib/pops";

/**
 * Índice "Nesta página" de um POP: na coluna da direita no desktop (fixo ao rolar) e, no celular, um "Ir para o
 * passo…" que abre no topo do texto. O item da seção visível fica marcado (`aria-current`).
 */
export function PopToc({ items, variant }: { items: PopTocItem[]; variant: "side" | "inline" }) {
  const active = useActiveHeading(items);
  const list = (
    <ol className="m-0 grid list-none gap-0.5 p-0 text-sm">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={`#${item.id}`}
            aria-current={active === item.id ? "location" : undefined}
            className={cn(
              "block rounded-md px-2 py-1 text-pretty text-muted-foreground no-underline hover:bg-muted hover:text-foreground",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              "aria-[current]:bg-accent aria-[current]:font-medium aria-[current]:text-foreground",
              item.depth === 2 ? "mt-3 font-semibold text-foreground first:mt-0" : "pl-4",
            )}
          >
            {item.text}
          </a>
        </li>
      ))}
    </ol>
  );

  if (variant === "inline")
    return (
      <details id="indice" className="geas-pop-toc mb-5 scroll-mt-4 rounded-lg border lg:hidden">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Ir para o passo…</summary>
        <nav aria-label="Nesta página" className="border-t px-1 py-2">
          {list}
        </nav>
      </details>
    );

  return (
    <nav aria-labelledby="indice-titulo" className="geas-pop-toc hidden border-l lg:block">
      <div className="sticky top-4 max-h-[calc(100dvh-2rem)] overflow-y-auto px-3 py-5">
        <p id="indice-titulo" className="m-0 mb-2 px-2 text-xs font-semibold text-muted-foreground">
          Nesta página
        </p>
        {list}
      </div>
    </nav>
  );
}

/** Último título que passou do topo da tela (com folga), ou o primeiro. */
function useActiveHeading(items: PopTocItem[]) {
  const [active, setActive] = useState<string | undefined>(items[0]?.id);
  useEffect(() => {
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => element !== null);
    if (headings.length === 0) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = window.innerHeight * 0.25;
      let current = headings[0].id;
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= line) current = heading.id;
        else break;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items]);
  return active;
}
