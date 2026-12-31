"use client";

import { useId, type CSSProperties } from "react";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";
import {
  FILL_COLOR_HEX as AREA_COLOR_FILL,
  FILL_COLOR_LABELS as AREA_COLOR_LABELS,
  FILL_COLORS as AREA_COLORS,
  type FillColor,
} from "@geas/ui/lib/fill-colors";

/**
 * Cor (paleta de `@geas/ui/lib/fill-colors`: área das Ações, linha Grupo, divisão do Inventário) como amostras que se comportam como radio (setas mudam a escolha, Tab entra e sai
 * do grupo), no celular, caixas de 44px em duas linhas que ocupam a largura toda; no computador, uma linha de círculos
 * de 24px, cabendo ao lado de outro campo. A ordem segue a dos ramos (amarelo, verde, grená, vermelho), depois azul, lilás, areia,
 * laranja e cinza. `automatic` acrescenta, no início, um círculo de valor vazio ("Do ramo" nas áreas de seção, "Da divisão de
 * cima" nas divisões), pintado com a cor que vale sem escolha.
 */
export function ColorSwatches({
  legend,
  value,
  onChange,
  automatic,
  colors = AREA_COLORS,
  disabled,
  className,
}: {
  legend: string;
  value: string;
  onChange: (value: string) => void;
  /** Cor que a área de seção leva sem escolha (a do ramo). */
  automatic?: { label: string; fill: string };
  /** As que se podem escolher, quando não são todas. */
  colors?: readonly FillColor[];
  disabled?: boolean;
  className?: string;
}) {
  const name = useId();
  const options = [
    ...(automatic ? [{ value: "", label: automatic.label, fill: automatic.fill }] : []),
    ...colors.map((c) => ({ value: c, label: AREA_COLOR_LABELS[c], fill: AREA_COLOR_FILL[c] })),
  ];
  const current = options.find((o) => o.value === value) ?? options[0];
  // no celular, duas linhas de caixas de toque que dividem a largura toda; no computador, uma linha de círculos pequenos
  const columns = Math.ceil(options.length / 2);
  return (
    <fieldset className={cn("m-0 grid min-w-0 gap-1.5 border-0 p-0", className)} disabled={disabled}>
      <legend className="mb-1.5 flex items-baseline gap-2 p-0 text-xs leading-none font-medium">
        {legend}
        <span className="text-xs font-normal text-muted-foreground" aria-hidden>
          {current.label}
        </span>
      </legend>
      <div
        className="grid grid-cols-[repeat(var(--swatch-cols),minmax(0,1fr))] gap-2 sm:grid-cols-[repeat(var(--swatch-all),1.5rem)] sm:gap-1.5"
        style={{ "--swatch-cols": columns, "--swatch-all": options.length } as CSSProperties}
      >
        {options.map((o) => {
          const checked = o.value === current.value;
          return (
            <label
              key={o.value || "auto"}
              className="relative flex cursor-pointer has-disabled:cursor-not-allowed"
              title={o.label}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="peer sr-only"
              />
              <span className="sr-only">{o.label}</span>
              <span
                aria-hidden
                className={cn(
                  "flex h-11 w-full items-center justify-center rounded-lg border border-foreground/15 transition-shadow",
                  "sm:size-6 sm:rounded-full",
                  "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2",
                  "peer-checked:ring-2 peer-checked:ring-foreground peer-checked:ring-offset-2",
                  "peer-disabled:opacity-50",
                  !o.value && "border-dashed border-foreground/40",
                )}
                style={{ background: o.fill }}
              >
                {checked && <IconCheck className="size-5 text-foreground sm:size-3.5" stroke={2.5} />}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
