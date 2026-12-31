"use client";

import { useState } from "react";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Textarea } from "@geas/ui/components/textarea";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { saveDiagnosis } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import {
  ANSWERS,
  SITUATION_MAX,
  answerLabel,
  type Answer,
  indicatorLabel,
  type PlanIndicator,
} from "@/lib/tasks/group-plan";

export function DiagnosisDialog({
  planId,
  indicator,
  previous,
  onClose,
}: {
  planId: string;
  indicator: PlanIndicator;
  /** O do plano anterior, só para consulta. */
  previous: { year: number; answer: Answer | null; situation: string | null } | null;
  onClose: () => void;
}) {
  const [answer, setAnswer] = useState<string>(indicator.answer ?? "");
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Diagnóstico do indicador ${indicatorLabel(indicator.code, indicator.merged)}`}
      description={indicator.text}
      action={saveDiagnosis}
      submitLabel="Salvar"
      hidden={{ planId, indicatorCode: indicator.code, answer }}
    >
      <div className="grid gap-1.5 sm:col-span-2">
        <span id="diagnosis-answer" className="text-xs font-medium">
          Resposta do grupo
        </span>
        <ToggleGroup
          aria-labelledby="diagnosis-answer"
          variant="outline"
          value={answer ? [answer] : []}
          onValueChange={(value) => setAnswer(value[0] ?? "")}
        >
          {ANSWERS.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <Field
        id="diagnosis-situation"
        name="situation"
        label="Situação atual (opcional)"
        hint="Por que essa resposta: o que vai bem e o que falta."
        className="sm:col-span-2"
      >
        <Textarea
          id="diagnosis-situation"
          name="situation"
          defaultValue={indicator.situation ?? ""}
          maxLength={SITUATION_MAX}
          rows={5}
        />
      </Field>
      {indicator.currentText && (
        <label className="flex items-start gap-2 text-sm sm:col-span-2">
          <Checkbox name="refresh" className="mt-0.5" />
          <span>
            Usar o texto atual do indicador: <span className="text-muted-foreground">{indicator.currentText}</span>
          </span>
        </label>
      )}
      {previous && (previous.answer || previous.situation) && (
        <div className="grid gap-1 rounded-md bg-muted px-3 py-2 text-sm sm:col-span-2">
          <p className="m-0 text-xs font-medium">
            No plano {previous.year}: {answerLabel(previous.answer)}
          </p>
          {previous.situation && (
            <p className="m-0 whitespace-pre-line" data-copy>
              {previous.situation}
            </p>
          )}
        </div>
      )}
    </ActionDialog>
  );
}
