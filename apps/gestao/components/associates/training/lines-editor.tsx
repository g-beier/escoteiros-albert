"use client";

import { useState } from "react";
import { IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { StepTrack } from "@geas/ui/components/step-track";
import {
  LINE_CHOICES,
  lineKey,
  lineLabel,
  situationLabel,
  sortLines,
  trackSteps,
  trackValue,
  type LineRef,
  type TrainingLine,
} from "@/lib/associates/training";
import { linesColor } from "@/lib/associates/training-colors";

/**
 * Situação formativa: uma trilha por linha/ramo, do início ao último nível; clicar numa parada diz até onde a pessoa
 * chegou. Vai no formulário como JSON no campo `lines`.
 */
export function LinesEditor({
  idPrefix,
  defaultValue,
  onChange,
}: {
  idPrefix: string;
  defaultValue: TrainingLine[];
  /** As linhas já escolhidas, a cada mudança. */
  onChange?: (lines: TrainingLine[]) => void;
}) {
  const [lines, setDrafts] = useState<TrainingLine[]>(() => sortLines(defaultValue));
  const setLines = (next: TrainingLine[]) => {
    setDrafts(next);
    onChange?.(next);
  };
  const used = new Set(lines.map(lineKey));
  const free = LINE_CHOICES.filter((ref) => !used.has(lineKey(ref)));
  const add = (ref: LineRef) => setLines(sortLines([...lines, { ...ref, completed: 0, course: 0 }]));
  return (
    <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0 sm:col-span-2">
      <legend className="mb-1.5 p-0 text-xs font-medium">Situação formativa</legend>
      <input
        type="hidden"
        name="lines"
        value={JSON.stringify(lines.map((l) => ({ key: lineKey(l), completed: l.completed, course: l.course })))}
      />
      {lines.length > 0 && (
        <ul className="m-0 grid list-none divide-y rounded-md border p-0">
          {lines.map((line) => {
            const key = lineKey(line);
            const titleId = `${idPrefix}-${key.replace(":", "-")}`;
            return (
              <li
                key={key}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 py-2 pr-1 pl-3 sm:grid-cols-[8.5rem_minmax(0,1fr)_auto]"
              >
                <div className="min-w-0 text-xs max-sm:flex max-sm:flex-wrap max-sm:gap-x-2">
                  <span id={titleId} className="block font-medium">
                    {lineLabel(line)}
                  </span>
                  <span className="block text-muted-foreground">
                    {line.completed + line.course > 0 ? situationLabel(line) : "ainda não começou"}
                  </span>
                </div>
                <StepTrack
                  className="max-sm:order-last max-sm:col-span-2 max-sm:-ml-2"
                  aria-labelledby={titleId}
                  fill={linesColor([line]) ?? undefined}
                  steps={trackSteps(line)}
                  value={trackValue(line)}
                  onValueChange={(value) => {
                    const [completed = 0, course = 0] = value.split(".").map(Number);
                    setLines(lines.map((l) => (l === line ? { ...l, completed, course } : l)));
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remover ${lineLabel(line)}`}
                  onClick={() => setLines(lines.filter((l) => l !== line))}
                >
                  <IconX />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {free.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button type="button" variant="outline" size="sm" className="justify-self-start" />}
          >
            <IconPlus data-icon="inline-start" /> Linha/ramo
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-auto">
            {free.map((ref) => (
              <DropdownMenuItem key={lineKey(ref)} onClick={() => add(ref)}>
                {lineLabel(ref)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </fieldset>
  );
}
