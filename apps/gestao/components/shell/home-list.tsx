"use client";

import { useId, useState, type ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";
import { HOME_LIST_MAX } from "@/lib/home-layout";

/** Linhas à vista em cada lista do Início: no celular são menos, para a página não virar uma rolagem só. */
const VISIBLE = 5;
const VISIBLE_PHONE = 3;
/** Corte por número de linhas (classes literais, para o Tailwind achar). */
const CUT: Record<number, string> = {
  5: "sm:[&>li:nth-child(n+6)]:hidden",
  6: "sm:[&>li:nth-child(n+7)]:hidden",
  7: "sm:[&>li:nth-child(n+8)]:hidden",
  8: "sm:[&>li:nth-child(n+9)]:hidden",
  9: "sm:[&>li:nth-child(n+10)]:hidden",
  10: "sm:[&>li:nth-child(n+11)]:hidden",
  11: "sm:[&>li:nth-child(n+12)]:hidden",
  12: "sm:[&>li:nth-child(n+13)]:hidden",
};

/**
 * Lista curta do Início: mostra as primeiras linhas (3 no celular, 5 nas outras telas) e abre o resto no lugar.
 * Com `expandable={false}` (o cartão já leva à lista completa) só corta. O corte é por CSS: sem salto ao hidratar.
 */
export function HomeList({
  count,
  expandable = true,
  visible = VISIBLE,
  children,
}: {
  /** Número de linhas (`li`) em `children`. */
  count: number;
  expandable?: boolean;
  /** Linhas à vista fora do celular: mais de 5 quando a coluna do Início tem sobra (até 12). */
  visible?: number;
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
          !open && cn("max-sm:[&>li:nth-child(n+4)]:hidden", CUT[Math.min(visible, HOME_LIST_MAX)]),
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
            count <= Math.min(visible, HOME_LIST_MAX) && "sm:hidden",
          )}
        >
          {open ? "Mostrar menos" : `Mostrar todos (${count})`}
        </button>
      )}
    </>
  );
}
