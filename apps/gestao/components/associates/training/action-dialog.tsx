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
  LEVEL_NEED_CHOICES,
  levelNeedKey,
  type TrainingAction,
  type TrainingAdult,
} from "@/lib/associates/training";
import { adultOptions } from "./adult-dialog";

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
  const [level, setLevel] = useState(
    action?.line && action.level ? levelNeedKey({ line: action.line, branch: action.branch }, action.level) : "",
  );
  const [month, setMonth] = useState(action?.month ? String(action.month) : "");
  const [title, setTitle] = useState(action?.title ?? "");
  const id = (name: string) => `training-action-${action?.id ?? "new"}-${name}`;
  const suggest = (value: string) => {
    setLevel(value);
    const label = LEVEL_NEED_CHOICES.find((c) => c.value === value)?.label;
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
      hidden={{ actionId: action?.id ?? "", associateId, kind, level: kind === "concluir" ? level : "", month }}
    >
      <Field id={id("adult")} name="associateId" label="Adulto" className="sm:col-span-2">
        <OptionCombobox
          id={id("adult")}
          value={associateId}
          onValueChange={setAssociateId}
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
          <OptionCombobox id={id("level")} value={level} onValueChange={suggest} options={LEVEL_NEED_CHOICES} />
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
