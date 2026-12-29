"use client";

import { useState } from "react";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { DROP_CLASS, DragHandle, useTreeDrag, type DropPlace } from "@geas/ui/components/tree-drag";
import { cn } from "@geas/ui/lib/utils";
import { monthName, monthOf, monthRange } from "@/lib/tasks/dates";
import { stagePreset, type TaskPlan, type TaskStage } from "@/lib/tasks/model";

/** Etapa no rascunho, com uma chave estável para arrastar (o `id` só existe nas já gravadas). */
type Draft = TaskStage & { key: string };
let seq = 0;
const withKeys = (list: TaskStage[]): Draft[] => list.map((s) => ({ ...s, key: `etapa${++seq}` }));

const ROW = "grid grid-cols-[1.25rem_minmax(0,1fr)_8.5rem_8.5rem_2rem] items-center gap-x-2";
const HEAD = "text-[12px] font-semibold text-muted-foreground uppercase";

/**
 * Etapas de uma ação por etapas (as colunas da grade): nome curto e meses de início e fim, na ordem da lista, que se
 * muda arrastando a alça (ou ↑/↓ com ela em foco). Atalhos preenchem semestres (1º jan–jul, 2º ago–dez) ou bimestres,
 * que depois se ajustam. Vai ao servidor como JSON no campo `stages`; a etapa com `id` mantém as marcas.
 */
export function StagesEditor({ plan, initial }: { plan: TaskPlan; initial: TaskStage[] }) {
  const [stages, setStages] = useState<Draft[]>(() =>
    withKeys(initial.length ? initial : stagePreset("semestres", plan.year)),
  );
  const months = monthRange(monthOf(plan.startsOn), `${plan.year}-12-01`).map((m) => ({
    value: m,
    label: `${monthName(m).slice(0, 3).toLowerCase()}${m.startsWith(String(plan.year)) ? "" : `/${m.slice(2, 4)}`}`,
  }));
  const update = (key: string, change: Partial<TaskStage>) =>
    setStages((list) => list.map((s) => (s.key === key ? { ...s, ...change } : s)));
  const nameOf = (key: string) => {
    const index = stages.findIndex((s) => s.key === key);
    return stages[index]?.label || `etapa ${index + 1}`;
  };
  const move = (key: string, target: string, place: DropPlace) =>
    setStages((list) => {
      const moving = list.find((s) => s.key === key);
      if (!moving || key === target) return list;
      const rest = list.filter((s) => s.key !== key);
      const at = rest.findIndex((s) => s.key === target) + (place === "before" ? 0 : 1);
      return [...rest.slice(0, at), moving, ...rest.slice(at)];
    });
  const drag = useTreeDrag({
    flat: true,
    order: stages.map((s) => s.key),
    labelOf: nameOf,
    dropError: (key, target) => (key === target ? "" : null),
    onDrop: move,
  });
  const lastEnd = stages.at(-1)?.endsOn;
  const next = lastEnd && lastEnd < `${plan.year}-12-01` ? months.find((m) => m.value > lastEnd)?.value : undefined;

  return (
    <fieldset className="m-0 grid gap-2 border-0 p-0 sm:col-span-2" data-field="stages" data-field-managed="">
      <legend className="mb-1.5 text-xs font-medium">Etapas (colunas, na ordem)</legend>
      <input
        type="hidden"
        name="stages"
        value={JSON.stringify(stages.map(({ id, label, startsOn, endsOn }) => ({ id, label, startsOn, endsOn })))}
      />
      <div className="grid gap-1">
        <div className={ROW} aria-hidden>
          <span />
          <span className={HEAD}>Nome</span>
          <span className={HEAD}>De</span>
          <span className={HEAD}>Até</span>
          <span />
        </div>
        {stages.map((stage, index) => {
          const name = stage.label || `etapa ${index + 1}`;
          const drop = drag.dropFor(stage.key);
          return (
            <div
              key={stage.key}
              className={cn(
                ROW,
                "rounded-md bg-popover py-0.5",
                drag.dragKey === stage.key && "opacity-50",
                drop && DROP_CLASS[drop],
              )}
              {...drag.rowProps(stage.key)}
              data-drag-row=""
              data-issue-row=""
            >
              <DragHandle id={`etapa-${stage.key}`} {...drag.handleProps(stage.key)} className="ml-0" />
              <Input
                aria-label={`Nome da etapa ${index + 1}`}
                data-issue-control=""
                value={stage.label}
                maxLength={40}
                placeholder="Ex.: Escolha"
                onChange={(e) => update(stage.key, { label: e.target.value })}
              />
              <OptionSelect
                aria-label={`Início de ${name}`}
                value={stage.startsOn}
                onValueChange={(value) =>
                  update(stage.key, { startsOn: value, endsOn: stage.endsOn < value ? value : stage.endsOn })
                }
                options={months}
              />
              <OptionSelect
                aria-label={`Fim de ${name}`}
                value={stage.endsOn}
                onValueChange={(value) => update(stage.key, { endsOn: value })}
                options={months.filter((m) => m.value >= stage.startsOn)}
              />
              {stages.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setStages((list) => list.filter((s) => s.key !== stage.key))}
                  aria-label={`Tirar ${name}`}
                >
                  <IconTrash aria-hidden />
                </Button>
              ) : (
                <span aria-hidden />
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            setStages((list) => [
              ...list,
              ...withKeys([
                { id: null, label: "", startsOn: next ?? months[0].value, endsOn: next ?? months[0].value },
              ]),
            ])
          }
        >
          <IconPlus aria-hidden /> Etapa
        </Button>
        <span className="text-xs text-muted-foreground">Preencher com:</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setStages(withKeys(stagePreset("semestres", plan.year)))}
        >
          Semestres
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setStages(withKeys(stagePreset("bimestres", plan.year)))}
        >
          Bimestres
        </Button>
      </div>
      <p className="m-0 text-xs text-muted-foreground">
        Arraste a alça ou use as setas do teclado para reordenar as etapas. O último mês de cada etapa é o prazo. Use
        “-----” quando uma etapa não se aplicar à seção ou à pessoa.
      </p>
    </fieldset>
  );
}
