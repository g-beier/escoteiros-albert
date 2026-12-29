"use client";

import type { ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";
import { formatCents } from "@/lib/format";

/** Lista à esquerda (1) e o item escolhido à direita (2). */
export const LIST_AND_DETAIL = "grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]";
export const LIST_COLUMN = "m-0 list-none divide-y border-b p-0 md:border-r md:border-b-0";

/** Linha da lista de rateios: escolhe o que aparece à direita. */
export function SplitListButton({
  title,
  status,
  problem = false,
  amountCents,
  selected,
  onSelect,
}: {
  title: string;
  status: ReactNode;
  /** A situação pede atenção (em vermelho). */
  problem?: boolean;
  amountCents: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-brand-purple-soft"
    >
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-semibold" title={title}>
          {title}
        </span>
        <span className={cn("block text-xs", problem ? "text-destructive" : "text-muted-foreground")}>{status}</span>
      </span>
      <span className="shrink-0 num text-sm">{formatCents(amountCents)}</span>
    </button>
  );
}
