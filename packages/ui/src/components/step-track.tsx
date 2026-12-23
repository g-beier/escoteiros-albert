"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { CSSProperties } from "react";
import { cn } from "@geas/ui/lib/utils";

export type TrackStep = {
  value: string;
  /** Nome completo da parada, para o leitor de tela ("curso Preliminar"). */
  name: string;
  /** Sob a bolinha: "curso". */
  label: string;
  /** Legenda do conjunto ("PRE"): paradas seguidas com a mesma ficam juntas e a mostram uma vez só. */
  detail?: string;
  /** Parada principal (bolinha maior); as outras são intermediárias. */
  major?: boolean;
  /** Já cumprida. Uma parada pulada fica vazia entre as cumpridas. */
  done: boolean;
};

/** Paradas seguidas com a mesma legenda, juntas; `start` = posição da primeira. */
function groupSteps(steps: TrackStep[]) {
  const groups: { start: number; steps: TrackStep[] }[] = [];
  steps.forEach((step, index) => {
    const last = groups.at(-1);
    if (last && step.detail && last.steps[0]?.detail === step.detail) last.steps.push(step);
    else groups.push({ start: index, steps: [step] });
  });
  return groups;
}

/**
 * Trilha de etapas em sequência: bolinhas, com uma barra só entre as da mesma legenda (um trecho por etapa); um clique em qualquer uma marca até onde a pessoa chegou. É
 * um grupo de rádio (setas andam pelas paradas). `fill` pinta o trecho percorrido e as bolinhas cumpridas, com contorno
 * num tom escuro da mesma cor (o ramo pode ser bem claro); as que faltam ficam vazias, e a atual é o rádio marcado
 * (borda grossa e bolinha dentro), com o rótulo em negrito.
 */
export function StepTrack({
  steps,
  value,
  onValueChange,
  fill = "var(--primary)",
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
  const groups = groupSteps(steps);
  return (
    <RadioGroup
      data-slot="step-track"
      value={value}
      onValueChange={(next) => onValueChange(next as string)}
      className={cn("relative grid min-w-0 text-center text-xs leading-tight max-sm:text-[11px]", className)}
      style={
        {
          gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))`,
          "--track": fill,
          "--track-deep": "color-mix(in oklab, var(--track) 42%, var(--foreground))",
        } as CSSProperties
      }
      {...aria}
    >
      {groups.map(({ start, steps: { length } }) =>
        length > 1 ? (
          <span
            key={start}
            aria-hidden
            className="pointer-events-none relative row-start-1"
            style={{ gridColumn: `${start + 1} / span ${length}` }}
          >
            <span
              className="absolute top-3.5 h-1.5 -translate-y-1/2 overflow-hidden bg-border"
              style={{ left: `${50 / length}%`, right: `${50 / length}%` }}
            >
              <span
                className="block h-full origin-left bg-(--track) transition-transform duration-200 ease-out motion-reduce:transition-none"
                style={{ transform: `scaleX(${Math.min(1, Math.max(0, (current - start) / (length - 1)))})` }}
              />
            </span>
          </span>
        ) : null,
      )}
      {steps.map((step, index) => (
        <Radio.Root
          key={step.value}
          value={step.value}
          aria-label={step.name}
          style={{ gridColumn: index + 1 }}
          className="group/step relative row-start-1 flex min-w-0 cursor-pointer flex-col items-center text-muted-foreground outline-none hover:text-foreground data-checked:font-semibold data-checked:text-foreground"
        >
          <span className="flex h-7 items-center">
            <span
              className={cn(
                "flex items-center justify-center rounded-full border-[1.5px] transition-colors duration-150 group-focus-visible/step:ring-2 group-focus-visible/step:ring-ring group-focus-visible/step:ring-offset-1 group-focus-visible/step:ring-offset-background motion-reduce:transition-none",
                step.major ? "size-5" : "size-3.5",
                step.value === value
                  ? "border-2 border-(--track-deep) bg-card"
                  : step.done
                    ? "border-(--track-deep) bg-(--track)"
                    : "border-input bg-card group-hover/step:border-foreground group-hover/step:bg-muted",
              )}
            >
              <Radio.Indicator className="size-1/2 rounded-full bg-(--track-deep)" />
            </span>
          </span>
          <span aria-hidden className="whitespace-nowrap">
            {step.label}
          </span>
        </Radio.Root>
      ))}
      {groups.map(({ start, steps: [first, ...rest] }) =>
        first?.detail ? (
          <span
            key={start}
            aria-hidden
            className="row-start-2 whitespace-nowrap text-foreground"
            style={{ gridColumn: `${start + 1} / span ${rest.length + 1}` }}
          >
            {first.detail}
          </span>
        ) : null,
      )}
    </RadioGroup>
  );
}
