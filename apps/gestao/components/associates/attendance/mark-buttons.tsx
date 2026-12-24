"use client";

import type { ComponentProps } from "react";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";
import { MARK_LABELS, MARK_TEXT, type AnyMark } from "@/lib/associates/attendance";

const SUCCESS =
  "aria-pressed:border-success aria-pressed:bg-success aria-pressed:text-success-foreground aria-pressed:hover:bg-success/90 aria-pressed:hover:text-success-foreground";
const DESTRUCTIVE =
  "aria-pressed:border-destructive aria-pressed:bg-destructive aria-pressed:text-destructive-foreground aria-pressed:hover:bg-destructive/90 aria-pressed:hover:text-destructive-foreground";
const WARNING =
  "aria-pressed:border-warning aria-pressed:bg-warning aria-pressed:text-success-foreground aria-pressed:hover:bg-warning/90 aria-pressed:hover:text-success-foreground";
const NEUTRAL =
  "aria-pressed:border-muted-foreground aria-pressed:bg-muted-foreground aria-pressed:text-background aria-pressed:hover:bg-muted-foreground/90 aria-pressed:hover:text-background";

/** Cor cheia da marca escolhida, a mesma em toda tela de presença. */
export const MARK_PRESSED: Record<AnyMark, string> = {
  ok: SUCCESS,
  sim: SUCCESS,
  f: DESTRUCTIVE,
  nao: DESTRUCTIVE,
  fj: WARNING,
  averiguar: "aria-pressed:border-caution aria-pressed:bg-caution-soft aria-pressed:text-caution",
  na: NEUTRAL,
};

/**
 * Marcas como botões, com o mesmo texto das células (SIM | NÃO; OK | F | FJ | ? | –): na barra da grade (frequência e
 * previsão), na observação e no Registro rápido. Clicar de novo na marcada devolve `null` (limpar).
 */
export function MarkButtons<M extends AnyMark>({
  label,
  marks,
  mark,
  onMark,
  titles = MARK_LABELS,
  itemClassName,
  ...props
}: {
  label: string;
  marks: readonly M[];
  mark: M | null;
  onMark: (mark: M | null) => void;
  /** Nome por extenso de cada marca (dica do botão). */
  titles?: Partial<Record<AnyMark, string>>;
  itemClassName?: string;
} & Pick<ComponentProps<typeof ToggleGroup>, "className" | "disabled" | "onMouseDown">) {
  return (
    <ToggleGroup
      variant="outline"
      spacing={1}
      aria-label={label}
      value={mark ? [mark] : []}
      onValueChange={(value) => onMark((value[0] as M | undefined) ?? null)}
      {...props}
    >
      {marks.map((value) => (
        <ToggleGroupItem
          key={value}
          value={value}
          data-answer={value}
          title={titles[value]}
          className={cn("min-w-9 font-semibold", MARK_PRESSED[value], itemClassName)}
        >
          {MARK_TEXT[value]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
