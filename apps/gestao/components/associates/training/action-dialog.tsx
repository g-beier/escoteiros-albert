"use client";

import { useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { OptionCombobox, OptionSelect } from "@geas/ui/components/option-controls";
import { saveTrainingAction } from "@/app/(associados)/associados/formacao/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import { MONTHS } from "@/lib/finance/export/period";
import {
  ACTION_KINDS,
  actionKindLabels,
  LEVEL_STEPS,
  levelChoiceLabel,
  lineKey,
  parseLevelNeed,
  stepNeedKey,
  stepOf,
  stepValue,
  type TrainingAction,
  type TrainingAdult,
} from "@/lib/associates/training";
import { adultOptions, LINE_OPTIONS, nextLine } from "./adult-dialog";

/** Ação individual, sem curso cadastrado: concluir nível, curso ainda sem data, averiguar ou decidir. */
export function TrainingActionDialog({
  action,
  adults,
  year,
  open,
  onOpenChange,
}: {
  action?: TrainingAction;
  adults: TrainingAdult[];
  year: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [associateId, setAssociateId] = useState(action?.associateId ?? "");
  const [kind, setKind] = useState<string>(action?.kind ?? "concluir");
  const [step, setStep] = useState(action?.level ? stepValue(action.line, action.level) : "");
  const [line, setLine] = useState(action?.line ? lineKey({ line: action.line, branch: action.branch }) : "");
  const [month, setMonth] = useState(action?.month ? String(action.month) : "");
  const [title, setTitle] = useState(action?.title ?? "");
  const id = (name: string) => `training-action-${action?.id ?? "new"}-${name}`;
  const linesOf = (associate: string) => adults.find((a) => a.id === associate)?.lines ?? [];
  const suggest = (nextStep: string, line: string) => {
    setStep(nextStep);
    setLine(line);
    const target = parseLevelNeed(stepNeedKey(nextStep, line));
    const label = target && levelChoiceLabel(target);
    // só enquanto ninguém escreveu outra descrição
    if (label && (!title || title.startsWith("Encaminhar conclusão: "))) setTitle(`Encaminhar conclusão: ${label}`);
  };
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={action ? "Editar ação" : "Nova ação"}
      action={saveTrainingAction}
      submitLabel={action ? "Salvar" : "Incluir ação"}
      hidden={{
        actionId: action?.id ?? "",
        associateId,
        kind,
        level: kind === "concluir" ? stepNeedKey(step, line) : "",
        month,
      }}
    >
      <Field id={id("adult")} name="associateId" label="Adulto" className="sm:col-span-2">
        <OptionCombobox
          id={id("adult")}
          value={associateId}
          onValueChange={(value) => {
            setAssociateId(value);
            if (step) suggest(step, nextLine(linesOf(value), step, line));
          }}
          disabled={Boolean(action)}
          options={adultOptions(adults.filter((a) => a.active || a.id === action?.associateId))}
          placeholder="Buscar adulto…"
        />
      </Field>
      <Field id={id("kind")} name="kind" label="Tipo">
        <OptionSelect
          id={id("kind")}
          value={kind}
          onValueChange={setKind}
          options={ACTION_KINDS.map((value) => ({ value, label: actionKindLabels[value] }))}
        />
      </Field>
      {kind === "concluir" && (
        <Field id={id("level")} name="level" label="Nível a concluir">
          <OptionSelect
            id={id("level")}
            value={step}
            onValueChange={(value) => suggest(value, nextLine(linesOf(associateId), value, line))}
            options={LEVEL_STEPS.map(({ value, label, detail }) => ({ value, label, detail }))}
          />
        </Field>
      )}
      {kind === "concluir" && stepOf(step)?.needsLine && (
        <Field id={id("line")} name="line" label="Linha/ramo">
          <OptionSelect
            id={id("line")}
            value={line}
            onValueChange={(value) => suggest(step, value)}
            options={LINE_OPTIONS}
          />
        </Field>
      )}
      <Field id={id("title")} name="title" label="O que fazer" className="sm:col-span-2">
        <Input
          id={id("title")}
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder="Ex.: Averiguar possibilidade de fazer o CNGA-1"
        />
      </Field>
      <Field id={id("month")} name="month" label="Mês previsto">
        <OptionSelect
          id={id("month")}
          value={month}
          onValueChange={setMonth}
          emptyLabel="Sem mês definido"
          options={MONTHS.map((label, index) => ({ value: String(index + 1), label }))}
        />
      </Field>
      <Field id={id("year")} name="year" label="Ano">
        <Input
          id={id("year")}
          name="year"
          type="number"
          min={2000}
          max={2100}
          className="num"
          defaultValue={action?.year ?? year}
        />
      </Field>
    </ActionDialog>
  );
}

export function NewActionButton({ adults, year }: { adults: TrainingAdult[]; year: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" /> Nova ação
      </Button>
      {open && <TrainingActionDialog adults={adults} year={year} open onOpenChange={setOpen} />}
    </>
  );
}
