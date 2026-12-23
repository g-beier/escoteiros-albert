"use client";

import { useState } from "react";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Textarea } from "@geas/ui/components/textarea";
import { upperCaseName } from "@geas/ui/lib/text";
import { completeTraining, setTrainingStatus } from "@/app/(associados)/associados/formacao/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import {
  actionAchievement,
  needLabel,
  proposeLines,
  proposeNeeds,
  type ForecastRow,
  type TrainingAdult,
} from "@/lib/associates/training";
import { LinesEditor } from "./lines-editor";

/** Campos ocultos que dizem de que curso ou ação se trata. */
export const rowTarget = (row: ForecastRow): Record<string, string> =>
  row.type === "curso"
    ? { eventId: row.course.id, associateId: row.associateId, funded: row.person.funded ? "on" : "" }
    : { actionId: row.action.id, associateId: row.associateId };
const rowTitle = (row: ForecastRow) => (row.type === "curso" ? row.course.title : row.action.title);

type Props = { row: ForecastRow; onOpenChange: (open: boolean) => void };

export function NotDoneDialog({ row, onOpenChange }: Props) {
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title="Não realizado"
      description={`${upperCaseName(row.name)}: ${rowTitle(row)}`}
      action={setTrainingStatus}
      submitLabel="Salvar"
      hidden={{ ...rowTarget(row), status: "nao_realizado" }}
    >
      <Field id="training-reason" name="reason" label="Por que não aconteceu" className="sm:col-span-2">
        <Textarea id="training-reason" name="reason" rows={2} maxLength={300} defaultValue={row.reason ?? ""} />
      </Field>
    </ActionDialog>
  );
}

/** Realizado: mostra a situação já com a mudança proposta e as necessidades em aberto, para confirmar ou ajustar. */
export function DoneDialog({ row, adult, today, onOpenChange }: Props & { adult: TrainingAdult; today: string }) {
  const done = row.type === "curso" ? ({ type: "curso", course: row.course } as const) : actionAchievement(row.action);
  const [proposed] = useState(() => new Set(proposeNeeds(adult.needs, done, rowTitle(row))));
  const open = adult.needs.filter((need) => !need.done);
  const courseEnd = row.type === "curso" ? (row.course.endsOn ?? row.course.startsOn) : today;
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title="Marcar como realizado"
      description={`${upperCaseName(row.name)}: ${rowTitle(row)}`}
      action={completeTraining}
      submitLabel="Confirmar"
      hidden={rowTarget(row)}
    >
      <p className="m-0 text-xs text-muted-foreground sm:col-span-2">
        A situação abaixo já traz a mudança sugerida. Confira e ajuste, se preciso, antes de confirmar.
      </p>
      <LinesEditor idPrefix="training-done" defaultValue={proposeLines(adult.lines, done)} />
      {open.length > 0 && (
        <fieldset className="m-0 grid gap-1.5 border-0 p-0 sm:col-span-2">
          <legend className="mb-1.5 p-0 text-xs font-medium">Necessidades resolvidas</legend>
          {open.map((need) => (
            <Label key={need.id} className="font-normal">
              <Checkbox name="needId" value={need.id} defaultChecked={proposed.has(need.id)} />
              {needLabel(need)}
            </Label>
          ))}
        </fieldset>
      )}
      <Field id="training-done-on" name="doneOn" label="Realizado em">
        <Input
          id="training-done-on"
          name="doneOn"
          type="date"
          className="num"
          defaultValue={courseEnd < today ? courseEnd : today}
          required
        />
      </Field>
    </ActionDialog>
  );
}
