"use client";

import { useState } from "react";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
  Field as ChoiceField,
} from "@geas/ui/components/field";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { Textarea } from "@geas/ui/components/textarea";
import { saveTask } from "@/app/(acoes)/acoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { CheckList, Field, MultiPicker, responsibleOptions } from "@/components/tasks/fields";
import { monthName, shortRange } from "@/lib/tasks/dates";
import { originsInput, shortTitle } from "@/lib/tasks/labels";
import {
  DEFAULT_CADENCE,
  DEFAULT_REMIND_DAYS,
  TASK_CADENCES,
  TASK_CADENCE_LABELS,
  TASK_KINDS,
  TASK_KIND_HELP,
  TASK_KIND_LABELS,
  type Adult,
  type Area,
  type EventRow,
  type SectionInfo,
  type TaskKind,
  type TaskPlan,
  type TaskRow,
} from "@/lib/tasks/model";

export type TaskFormContext = {
  plan: TaskPlan;
  areas: Area[];
  adults: Adult[];
  sections: SectionInfo[];
  events: EventRow[];
  today: string;
};

const EVENT_KINDS: TaskKind[] = ["evento", "preparacao", "inscricao"];

/**
 * Cadastro e edição de uma ação, curto como uma linha da planilha: tipo, o que é, quem responde, quando e a origem.
 * O resto (como acompanhar, meses, seções, aviso, nome curto, observação) fica em "Mais opções", já com o padrão do tipo.
 */
export function TaskDialog({
  open,
  onOpenChange,
  context,
  task,
  defaultKind = "pontual",
  defaultEventId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TaskFormContext;
  task?: TaskRow;
  defaultKind?: TaskKind;
  defaultEventId?: string;
}) {
  const { plan, areas, adults, sections, events } = context;
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? defaultKind);
  const [more, setMore] = useState(false);
  const [cadence, setCadence] = useState<string>(task?.cadence ?? "");
  const [eventId, setEventId] = useState(task?.eventId ?? defaultEventId ?? "");
  const effectiveCadence = cadence || DEFAULT_CADENCE[kind];
  const needsEvent = EVENT_KINDS.includes(kind);
  const firstMonth = Math.max(1, plan.startsOn.startsWith(String(plan.year)) ? Number(plan.startsOn.slice(5, 7)) : 1);
  const monthOptions = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: monthName(`${plan.year}-${String(i + 1).padStart(2, "0")}-01`).slice(0, 3),
  }));
  const eventOptions = events
    .filter((e) => (kind === "inscricao" ? true : kind === "evento" ? !e.external : true))
    .map((e) => ({
      value: e.id,
      label: shortTitle(e),
      detail: shortRange(e.startsOn, e.endsOn, plan.year),
    }));
  const id = (name: string) => `task-${task?.id ?? "new"}-${name}`;

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={task ? "Editar ação" : "Nova ação"}
      description={task ? undefined : `${plan.title}. Só o essencial; o resto tem padrão em "Mais opções".`}
      action={saveTask}
      submitLabel={task ? "Salvar" : "Cadastrar"}
      hidden={{ taskId: task?.id ?? "", planId: plan.id, kind, cadence }}
    >
      <fieldset className="m-0 grid gap-1.5 border-0 p-0 sm:col-span-2" data-field="kind" data-field-managed="">
        <legend className="mb-1.5 text-xs font-medium">Tipo</legend>
        <RadioGroup
          value={kind}
          onValueChange={(value) => setKind(value as TaskKind)}
          aria-label="Tipo da ação"
          className="grid gap-2 sm:grid-cols-3"
        >
          {TASK_KINDS.map((value) => (
            <FieldLabel key={value} htmlFor={id(`kind-${value}`)} className="has-data-checked:border-primary">
              <ChoiceField orientation="horizontal">
                <FieldContent>
                  <FieldTitle>{TASK_KIND_LABELS[value]}</FieldTitle>
                  <FieldDescription className="line-clamp-3">{TASK_KIND_HELP[value]}</FieldDescription>
                </FieldContent>
                <RadioGroupItem value={value} id={id(`kind-${value}`)} />
              </ChoiceField>
            </FieldLabel>
          ))}
        </RadioGroup>
      </fieldset>

      <Field id={id("title")} name="title" label="O que é" className="sm:col-span-2">
        <Input
          id={id("title")}
          name="title"
          defaultValue={task?.title}
          placeholder={
            kind === "preparacao" ? "Ex.: Preparação do Acampamento de adultos" : "Ex.: Avaliação da Pastelada"
          }
          maxLength={160}
          required
        />
      </Field>

      <Field
        id={id("responsible")}
        name="responsible"
        label="Responsáveis"
        hint="Áreas (DME, Diretoria, seções) e pessoas; aparece como na planilha: “Presidente, DME e chefias”."
        className="sm:col-span-2"
      >
        <MultiPicker
          id={id("responsible")}
          name="responsible"
          options={responsibleOptions(areas, adults)}
          defaultValue={task?.responsibles.map((r) => (r.areaId ? `r:${r.areaId}` : `a:${r.associateId}`)) ?? []}
          placeholder="Buscar área ou pessoa…"
        />
      </Field>

      {needsEvent && (
        <Field id={id("event")} name="eventId" label="Evento" className="sm:col-span-2">
          <input type="hidden" name="eventId" value={eventId} />
          <OptionSelect
            id={id("event")}
            value={eventId}
            onValueChange={setEventId}
            options={eventOptions}
            placeholder={eventOptions.length ? "Escolha o evento" : "Cadastre o evento primeiro (Eventos)"}
          />
        </Field>
      )}
      {!needsEvent && <input type="hidden" name="eventId" value="" />}

      {(effectiveCadence === "mensal" || more) && (
        <Field
          id={id("starts")}
          label={effectiveCadence === "mensal" ? "Acompanhar a partir de" : "Início"}
          name="startsOn"
          hint={effectiveCadence === "mensal" ? "Vazio = este mês. Uma linha por mês até a data." : undefined}
        >
          <Input id={id("starts")} name="startsOn" type="date" defaultValue={task?.startsOn ?? ""} className="num" />
        </Field>
      )}
      {(kind === "pontual" || more) && (
        <Field id={id("due")} label={needsEvent ? "Data (vazio = a do evento)" : "Prazo"} name="dueOn">
          <Input id={id("due")} name="dueOn" type="date" defaultValue={task?.dueOn ?? ""} className="num" />
        </Field>
      )}

      {(kind === "pontual" || kind === "continua" || kind === "sem_data" || more) && (
        <Field
          id={id("dateText")}
          label={kind === "continua" ? "Frequência" : "Data como na planilha"}
          name="dateText"
          hint={
            kind === "continua"
              ? "Ex.: Sempre, Semanalmente."
              : kind === "sem_data"
                ? "Ex.: A cada ciclo de programa."
                : "Ex.: Até 10.5. Vazio = a data acima."
          }
        >
          <Input id={id("dateText")} name="dateText" defaultValue={task?.dateText ?? ""} maxLength={40} />
        </Field>
      )}

      {effectiveCadence === "continua" && (
        <CheckList
          name="month"
          legend="Meses acompanhados"
          className="sm:col-span-2"
          options={monthOptions}
          defaultValue={
            task?.months.map(String) ?? monthOptions.filter((o) => Number(o.value) >= firstMonth).map((o) => o.value)
          }
        />
      )}
      {effectiveCadence === "por_secao" && (
        <CheckList
          name="section"
          legend="Seções acompanhadas"
          className="sm:col-span-2"
          options={sections.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))}
          defaultValue={task?.sectionIds ?? sections.filter((s) => s.active).map((s) => s.id)}
        />
      )}

      <Field
        id={id("origins")}
        name="origins"
        label="Origem"
        hint="Códigos de indicador (059; 069-070), “calendário” ou outro documento (Doc01)."
        className="sm:col-span-2"
      >
        <Input
          id={id("origins")}
          name="origins"
          defaultValue={task ? originsInput(task.origins) : ""}
          placeholder="Ex.: 059; calendário"
        />
      </Field>

      <div className="sm:col-span-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setMore((v) => !v)} aria-expanded={more}>
          {more ? <IconChevronDown aria-hidden /> : <IconChevronRight aria-hidden />}
          Mais opções
        </Button>
      </div>
      {more && (
        <>
          <Field id={id("cadence")} name="cadence" label="Como acompanhar">
            <OptionSelect
              id={id("cadence")}
              value={effectiveCadence}
              onValueChange={setCadence}
              options={TASK_CADENCES.map((c) => ({ value: c, label: TASK_CADENCE_LABELS[c] }))}
            />
          </Field>
          <Field id={id("remind")} name="remindDays" label="Avisar no Início (dias antes)">
            <Input
              id={id("remind")}
              name="remindDays"
              type="number"
              min={0}
              max={120}
              defaultValue={task?.remindDays ?? ""}
              placeholder={String(DEFAULT_REMIND_DAYS[kind])}
              className="num"
            />
          </Field>
          <Field id={id("short")} name="short" label="Nome curto" hint="Na linha do tempo e nos PDFs. Ex.: CDE, AGG.">
            <Input id={id("short")} name="short" defaultValue={task?.short ?? ""} maxLength={24} />
          </Field>
          <Field id={id("notes")} name="notes" label="Observação" className="sm:col-span-2">
            <Textarea id={id("notes")} name="notes" defaultValue={task?.notes ?? ""} maxLength={2000} rows={2} />
          </Field>
        </>
      )}
    </ActionDialog>
  );
}
