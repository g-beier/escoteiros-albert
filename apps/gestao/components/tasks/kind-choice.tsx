"use client";

import { FieldContent, FieldDescription, FieldLabel, FieldTitle, Field } from "@geas/ui/components/field";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { TASK_KIND_HELP, TASK_KIND_LABELS, type TaskKind } from "@/lib/tasks/model";

/**
 * "Tipo de cadastro": um cartão por tipo (evento, ação do mês, sem data fixa, contínua), com o que o distingue. É a
 * primeira pergunta do "Novo"; o resto do formulário mostra só os campos que valem para o tipo escolhido (041).
 */
export function KindChoice({
  value,
  onValueChange,
  kinds,
  idPrefix,
}: {
  value: TaskKind;
  onValueChange: (kind: TaskKind) => void;
  kinds: readonly TaskKind[];
  idPrefix: string;
}) {
  return (
    <fieldset className="m-0 grid gap-1.5 border-0 p-0 sm:col-span-2" data-field="kind" data-field-managed="">
      <legend className="mb-1.5 text-xs font-medium">Tipo de cadastro</legend>
      <RadioGroup
        value={value}
        onValueChange={(next) => onValueChange(next as TaskKind)}
        aria-label="Tipo de cadastro"
        className="grid gap-2 sm:grid-cols-2"
      >
        {kinds.map((kind) => (
          <FieldLabel key={kind} htmlFor={`${idPrefix}-kind-${kind}`} className="has-data-checked:border-primary">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>{TASK_KIND_LABELS[kind]}</FieldTitle>
                <FieldDescription>{TASK_KIND_HELP[kind]}</FieldDescription>
              </FieldContent>
              <RadioGroupItem value={kind} id={`${idPrefix}-kind-${kind}`} />
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </fieldset>
  );
}
