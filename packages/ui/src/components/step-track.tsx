"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";

export type TrackStep = {
  value: string;
  /** Nome completo da parada, para o leitor de tela ("curso Preliminar"). */
  name: string;
  /** Sob a parada, em até duas linhas: "curso" / "PRE". */
  label: string;
  detail?: string;
  /** Parada principal (marcador grande, com ✓); as outras são intermediárias (marcador pequeno). */
  major?: boolean;
  /** Já cumprida. Uma parada pulada fica vazia no meio do trecho percorrido. */
  done: boolean;
};

/**
 * Trilha de etapas em sequência: um clique em qualquer parada marca até onde a pessoa chegou. É um grupo de rádio (setas
 * andam pelas paradas). `fill` pinta o trecho percorrido; a situação não depende dele: os marcadores cumpridos são
 * sempre escuros, e a parada atual tem o rótulo em negrito.
 */
export function StepTrack({
  steps,
  value,
  onValueChange,
  fill,
  className,
  ...aria
}: {
  steps: TrackStep[];
  value: string;
  onValueChange: (value: string) => void;
  fill?: string;
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}) {
  const current = Math.max(
    0,
    steps.findIndex((s) => s.value === value),
  );
  const half = `${50 / steps.length}%`;
  return (
    <RadioGroup
      data-slot="step-track"
      value={value}
      onValueChange={(next) => onValueChange(next as string)}
      className={cn("relative grid", className)}
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      {...aria}
    >
      <span
        aria-hidden
        className="absolute top-3 h-2 -translate-y-1/2 overflow-hidden border border-input bg-card"
        style={{ left: half, right: half }}
      >
        <span
          className="block h-full origin-left bg-primary transition-transform duration-200 ease-out motion-reduce:transition-none"
          style={{ backgroundColor: fill, transform: `scaleX(${current / (steps.length - 1)})` }}
        />
      </span>
      {steps.map((step, index) => (
        <Radio.Root
          key={step.value}
          value={step.value}
          aria-label={step.name}
          className="group/step relative flex min-h-12 cursor-pointer flex-col items-center rounded-md pb-0.5 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-6 items-center justify-center">
            <span
              className={cn(
                "flex items-center justify-center rounded-full border transition-colors duration-150",
                step.major ? "size-5" : "size-3",
                step.done
                  ? "border-foreground bg-foreground text-background"
                  : "border-input bg-card group-hover/step:border-foreground group-hover/step:bg-muted",
              )}
            >
              {step.major && step.done && <IconCheck className="size-3.5" stroke={3} aria-hidden />}
            </span>
          </span>
          <span
            aria-hidden
            className={cn(
              "text-xs leading-tight whitespace-nowrap group-hover/step:text-foreground max-sm:text-[11px]",
              index === current ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            {step.label}
            {step.detail && <span className="block">{step.detail}</span>}
          </span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
