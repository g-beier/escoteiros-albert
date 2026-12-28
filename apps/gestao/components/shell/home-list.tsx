"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";

/** Linhas à vista em cada lista do Início: no celular são menos, para a página não virar uma rolagem só. */
const VISIBLE = 5;
const VISIBLE_PHONE = 3;

/**
 * Lista curta do Início: mostra as primeiras linhas (3 no celular, 5 nas outras telas) e abre o resto no lugar.
 * Com `expandable={false}` (o cartão já leva à lista completa) só corta. O corte é por CSS: sem salto ao hidratar.
 */
export function HomeList({
  count,
  expandable = true,
  children,
}: {
  /** Número de linhas (`li`) em `children`. */
  count: number;
  expandable?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ul
        id={id}
        className={cn(
          "m-0 list-none p-0 [&_.dots-button]:touch-target",
          !open && "max-sm:[&>li:nth-child(n+4)]:hidden sm:[&>li:nth-child(n+6)]:hidden",
        )}
      >
        {children}
      </ul>
      {expandable && count > VISIBLE_PHONE && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className={cn(
            "mt-auto w-full border-t px-4 py-2 text-left text-xs font-semibold text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset pointer-coarse:min-h-11",
            count <= VISIBLE && "sm:hidden",
          )}
        >
          {open ? "Mostrar menos" : `Mostrar todos (${count})`}
        </button>
      )}
    </>
  );
}
