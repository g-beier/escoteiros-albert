"use client";

import type { CSSProperties } from "react";
import { useId } from "react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import { cn } from "@geas/ui/lib/utils";

export type FilterChip = {
  value: string;
  label: string;
  /** Quantos há no recorte, ao lado do nome. */
  count?: number;
  /** Cor do recorte, só quando a tela usa a mesma cor (as faixas de seção da frequência); vem de `lib`. */
  color?: string;
  title?: string;
};

/**
 * Quais recortes aparecem (seções, diretorias): um chip por recorte, marcado = aparece. Começa tudo marcado; desmarcar
 * esconde. Diz o que está na tela, não o que sumiu, e não parece botão de ação: chip marcado tem fundo roxo suave e
 * borda roxa, desmarcado fica só contornado e apagado. Setas movem o foco, Espaço alterna; 36px no toque.
 */
export function FilterChips({
  label,
  items,
  value,
  onValueChange,
  className,
}: {
  label: string;
  items: FilterChip[];
  /** Os recortes que aparecem. */
  value: string[];
  onValueChange: (value: string[]) => void;
  className?: string;
}) {
  const labelId = useId();
  const hidden = items.length - items.filter((item) => value.includes(item.value)).length;
  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)} data-slot="filter-chips">
      <span id={labelId} className="mr-0.5 text-xs whitespace-nowrap text-muted-foreground">
        {label}
        {hidden > 0 && <span className="sr-only"> ({hidden} escondidas)</span>}
      </span>
      <ToggleGroupPrimitive
        multiple
        aria-labelledby={labelId}
        value={value}
        onValueChange={(next) => onValueChange(next as string[])}
        className="flex flex-wrap items-center gap-1.5"
      >
        {items.map((item) => (
          <TogglePrimitive
            key={item.value}
            value={item.value}
            title={item.title}
            style={item.color ? ({ "--chip-color": item.color } as CSSProperties) : undefined}
            className={cn(
              "group/chip inline-flex h-7 items-center gap-1.5 rounded-full border border-input bg-transparent px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 outline-none select-none pointer-coarse:h-9",
              "hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
              "aria-pressed:border-primary aria-pressed:bg-brand-purple-soft aria-pressed:text-foreground",
            )}
          >
            {item.color && (
              <span
                aria-hidden
                className="size-2.5 shrink-0 rounded-[3px] border border-foreground/20 bg-(--chip-color) opacity-40 group-aria-pressed/chip:opacity-100"
              />
            )}
            {item.label}
            {item.count !== undefined && <span className="num font-normal text-muted-foreground">{item.count}</span>}
          </TogglePrimitive>
        ))}
      </ToggleGroupPrimitive>
    </div>
  );
}
