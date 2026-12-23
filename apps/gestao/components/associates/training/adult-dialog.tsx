"use client";

import { useState } from "react";
import { IconPlus, IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { CreatableCombobox, OptionCombobox } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { upperCaseName } from "@geas/ui/lib/text";
import { saveTrainingAdult } from "@/app/(associados)/associados/formacao/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import { todayISO } from "@/lib/associates/model";
import {
  inPlan,
  LEVEL_NEED_CHOICES,
  levelNeedKey,
  type TrainingAdult,
  type TrainingNeed,
} from "@/lib/associates/training";
import { LinesEditor } from "./lines-editor";

export const adultOptions = (adults: TrainingAdult[]) =>
  adults.map((a) => ({ value: a.id, label: upperCaseName(a.name), detail: a.nickname ?? undefined }));

type NeedDraft = { id: string; level: string; title: string; done: boolean; doneOn: string | null };
const toDraft = (need: TrainingNeed): NeedDraft => ({
  id: need.id,
  level: need.line && need.level ? levelNeedKey({ line: need.line, branch: need.branch }, need.level) : "",
  title: need.title ?? "",
  done: need.done,
  doneOn: need.doneOn,
});

/** Necessidades: um nível da lista ou o nome de um curso escrito à mão; "Já realizado" risca, sem apagar. */
function NeedsEditor({ defaultValue, titles }: { defaultValue: TrainingNeed[]; titles: string[] }) {
  const [needs, setNeeds] = useState<NeedDraft[]>(() => defaultValue.map(toDraft));
  const update = (id: string, changes: Partial<NeedDraft>) =>
    setNeeds((list) => list.map((n) => (n.id === id ? { ...n, ...changes } : n)));
  const options = [...LEVEL_NEED_CHOICES, ...titles.map((title) => ({ value: `t:${title}`, label: title }))];
  return (
    <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0 sm:col-span-2">
      <legend className="mb-1.5 p-0 text-xs font-medium">Necessidades</legend>
      <input
        type="hidden"
        name="needs"
        value={JSON.stringify(needs.map(({ level, title, done, doneOn }) => ({ level, title, done, doneOn })))}
      />
      {needs.map((need, index) => (
        <div key={need.id} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
          <CreatableCombobox
            aria-label={`Necessidade ${index + 1}`}
            placeholder="Nível ou nome do curso"
            createLabel="Usar"
            options={options}
            value={need.level || (titles.includes(need.title) ? `t:${need.title}` : "")}
            text={need.level || titles.includes(need.title) ? "" : need.title}
            onChange={({ value, text }) =>
              update(
                need.id,
                value.startsWith("t:")
                  ? { level: "", title: value.slice(2) }
                  : value
                    ? { level: value, title: "" }
                    : { level: "", title: text },
              )
            }
          />
          <Label className="gap-1.5 text-xs font-normal whitespace-nowrap">
            <Checkbox
              checked={need.done}
              onCheckedChange={(v) =>
                update(need.id, { done: v === true, doneOn: v === true ? (need.doneOn ?? todayISO()) : null })
              }
              aria-label={`Necessidade ${index + 1} já realizada`}
            />
            Já realizado
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remover necessidade ${index + 1}`}
            onClick={() => setNeeds((list) => list.filter((n) => n.id !== need.id))}
          >
            <IconX />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() =>
          setNeeds((list) => [...list, { id: crypto.randomUUID(), level: "", title: "", done: false, doneOn: null }])
        }
      >
        <IconPlus data-icon="inline-start" /> Necessidade
      </Button>
    </fieldset>
  );
}

/** Tudo de um adulto no plano: APF, situação, necessidades e observação. Sem `adult`, escolhe quem incluir. */
export function AdultDialog({
  adult,
  adults,
  open,
  onOpenChange,
}: {
  adult?: TrainingAdult;
  adults: TrainingAdult[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [picked, setPicked] = useState("");
  const associateId = adult?.id ?? picked;
  const [advisorId, setAdvisorId] = useState(adult?.advisorId ?? "");
  const id = (name: string) => `training-${adult?.id ?? "new"}-${name}`;
  const titles = [...new Set(adults.flatMap((a) => a.needs.flatMap((n) => (n.title ? [n.title] : []))))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  // o APF atual continua na lista mesmo desligado, para não sumir ao editar outra coisa
  const advisors = adults.filter((a) => a.id !== associateId && (a.active || a.id === adult?.advisorId));
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={adult ? upperCaseName(adult.name) : "Incluir adulto no plano"}
      description={
        adult
          ? undefined
          : "Quem tem função de escotista ou dirigente já aparece. Inclua aqui os demais adultos que o grupo acompanha."
      }
      action={saveTrainingAdult}
      submitLabel="Salvar"
      hidden={{ associateId, advisorId }}
    >
      {!adult && (
        <Field id={id("adult")} name="associateId" label="Adulto" className="sm:col-span-2">
          <OptionCombobox
            id={id("adult")}
            value={picked}
            onValueChange={setPicked}
            options={adultOptions(adults.filter((a) => a.active && !inPlan(a)))}
            placeholder="Buscar adulto…"
          />
        </Field>
      )}
      <Field id={id("advisor")} name="advisorId" label="Assessor Pessoal de Formação (APF)" className="sm:col-span-2">
        <OptionCombobox
          id={id("advisor")}
          value={advisorId}
          onValueChange={setAdvisorId}
          options={adultOptions(advisors)}
          placeholder="Sem APF"
        />
      </Field>
      <LinesEditor idPrefix={id("lines")} defaultValue={adult?.lines ?? []} />
      <NeedsEditor defaultValue={adult?.needs ?? []} titles={titles} />
      <Field id={id("notes")} name="notes" label="Observação" className="sm:col-span-2">
        <Textarea id={id("notes")} name="notes" rows={2} maxLength={500} defaultValue={adult?.notes ?? ""} />
      </Field>
    </ActionDialog>
  );
}

export function AddAdultButton({ adults }: { adults: TrainingAdult[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" /> Incluir adulto
      </Button>
      {open && <AdultDialog adults={adults} open onOpenChange={setOpen} />}
    </>
  );
}
