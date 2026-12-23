"use client";

import { useState } from "react";
import { IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { OptionSelect } from "@geas/ui/components/option-controls";
import {
  LINE_CHOICES,
  lineKey,
  lineLabel,
  parseLineKey,
  situationChoices,
  situationKey,
  type TrainingLine,
} from "@/lib/associates/training";

type Draft = { id: string; key: string; completed: number; course: number };
const EMPTY = { key: "", completed: 0, course: 0 };

/** Situação formativa por linha/ramo; vai no formulário como JSON no campo `lines`. */
export function LinesEditor({ idPrefix, defaultValue }: { idPrefix: string; defaultValue: TrainingLine[] }) {
  const [lines, setLines] = useState<Draft[]>(() =>
    defaultValue.map((l) => ({ id: crypto.randomUUID(), key: lineKey(l), completed: l.completed, course: l.course })),
  );
  const update = (id: string, changes: Partial<Draft>) =>
    setLines((list) => list.map((l) => (l.id === id ? { ...l, ...changes } : l)));
  const used = new Set(lines.map((l) => l.key));
  return (
    <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0 sm:col-span-2">
      <legend className="mb-1.5 p-0 text-xs font-medium">Situação formativa</legend>
      <input
        type="hidden"
        name="lines"
        value={JSON.stringify(lines.map(({ key, completed, course }) => ({ key, completed, course })))}
      />
      {lines.map((line, index) => {
        const ref = parseLineKey(line.key);
        return (
          <div key={line.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
            <OptionSelect
              id={`${idPrefix}-line-${line.id}`}
              aria-label={`Linha/ramo ${index + 1}`}
              value={line.key}
              placeholder="Linha/ramo"
              options={LINE_CHOICES.filter((c) => lineKey(c) === line.key || !used.has(lineKey(c))).map((c) => ({
                value: lineKey(c),
                label: lineLabel(c),
              }))}
              // outra linha pode ter outros níveis: recomeça a situação
              onValueChange={(key) => update(line.id, { ...EMPTY, key })}
            />
            <OptionSelect
              id={`${idPrefix}-situation-${line.id}`}
              aria-label={`Situação ${index + 1}`}
              value={situationKey(line)}
              disabled={!ref}
              options={ref ? situationChoices(ref.line, line) : [{ value: situationKey(line), label: "-----" }]}
              onValueChange={(value) => {
                const [completed, course] = value.split(".").map(Number);
                update(line.id, { completed, course });
              }}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remover ${ref ? lineLabel(ref) : `linha ${index + 1}`}`}
              onClick={() => setLines((list) => list.filter((l) => l.id !== line.id))}
            >
              <IconX />
            </Button>
          </div>
        );
      })}
      {lines.length < LINE_CHOICES.length && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => setLines((list) => [...list, { id: crypto.randomUUID(), ...EMPTY }])}
        >
          <IconPlus data-icon="inline-start" /> Linha/ramo
        </Button>
      )}
    </fieldset>
  );
}
