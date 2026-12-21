"use client";

import { useEffect, useState } from "react";
import { cn } from "@geas/ui/lib/utils";
import type { PopTocItem } from "@/lib/pops";

/**
 * Índice "Nesta página" do artigo: na coluna da direita no desktop (fixo ao rolar) e recolhível no topo do texto em telas estreitas. O item da seção visível fica marcado (`aria-current`).
 */
export function WikiToc({ items, variant }: { items: PopTocItem[]; variant: "side" | "inline" }) {
  const active = useActiveHeading(items);
  const list = (
    <ol className="m-0 list-none space-y-0.5 p-0">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={`#${item.id}`}
            aria-current={active === item.id ? "location" : undefined}
            className={cn("geas-wiki-link", item.depth === 3 && "pl-5")}
          >
            {item.text}
          </a>
        </li>
      ))}
    </ol>
  );

  if (variant === "inline")
    return (
      <details id="indice" className="geas-wiki-toc mt-5 scroll-mt-4 rounded-lg border xl:hidden">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Nesta página</summary>
        <nav aria-label="Nesta página" className="max-h-[48dvh] overflow-y-auto border-t p-2">
          {list}
        </nav>
      </details>
    );

  return (
    <nav aria-labelledby="indice-titulo" className="geas-wiki-toc hidden xl:block">
      <div className="geas-wiki-rail border-l py-5 pr-1 pl-3">
        <p id="indice-titulo" className="geas-wiki-label mb-2 px-2">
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
