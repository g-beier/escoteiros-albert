"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@geas/ui/lib/utils";
import { formatCents } from "@/lib/format";

/**
 * Lista à esquerda (1) e o item escolhido à direita (2), com as ações ao pé da lista. No celular, tudo empilhado e as
 * ações por último, para não separarem a lista dos campos.
 */
export const LIST_AND_DETAIL =
  "grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:grid-rows-[auto_minmax(0,1fr)]";
export const LIST_COLUMN = "m-0 list-none divide-y border-b p-0 md:border-b-0";
export const DETAIL_COLUMN = "min-w-0 md:col-start-2 md:row-span-2 md:row-start-1 md:border-l";
export const LIST_ACTIONS = "divide-y border-t md:col-start-1 md:row-start-2 md:-mb-px md:self-start md:border-b";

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

/**
 * Ação que cria uma linha do rateio, com uma frase dizendo quando usar. Tem a forma das linhas da lista, para ficar ao
 * pé dela; com um rateio só, as ações ficam lado a lado sob os campos.
 */
export function SplitListAction({
  icon,
  title,
  hint,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  const id = useId();
  return (
    <button
      type="button"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-hint`}
      onClick={onClick}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-secondary [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-primary"
    >
      {icon}
      <span className="min-w-0">
        <span id={`${id}-title`} className="block text-sm font-semibold text-primary">
          {title}
        </span>
        <span id={`${id}-hint`} className="block text-xs text-muted-foreground">
          {hint}
        </span>
      </span>
    </button>
  );
}
