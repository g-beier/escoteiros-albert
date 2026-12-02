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
import { StagesEditor } from "@/components/tasks/stages-editor";
import { CheckList, Field, MultiPicker, responsibleOptions } from "@/components/tasks/fields";
import { addMonths, monthName, monthOf, shortRange } from "@/lib/tasks/dates";
import { originsInput, shortTitle } from "@/lib/tasks/labels";
import {
  DEFAULT_CADENCE,
  DEFAULT_LEAD_MONTHS,
  DEFAULT_UNIT,
  DUE_KINDS,
  DUE_KIND_LABELS,
  TASK_CADENCE_HELP,
  TASK_UNITS,
  TASK_UNIT_HELP,
  TASK_UNIT_LABELS,
  type DueKind,
  type TaskCadence,
  type TaskUnit,
  DEFAULT_REMIND_DAYS,
  TASK_CADENCES,
  TASK_CADENCE_LABELS,
  TASK_KINDS,
  TASK_KIND_HELP,
  TASK_KIND_LABELS,
  type Adult,
  type Area,
  type EventRow,
  type Organizer,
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
  organizers: Organizer[];
  today: string;
};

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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TaskFormContext;
  task?: TaskRow;
  defaultKind?: TaskKind;
}) {
  const { plan, areas, adults, sections, events } = context;
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? defaultKind);
  const [more, setMore] = useState(false);
  const [cadence, setCadence] = useState<TaskCadence | "">(task?.cadence ?? "");
  const [unit, setUnit] = useState<TaskUnit | "">(task?.unit ?? "");
  const [dueKind, setDueKind] = useState<DueKind>(task?.dueKind ?? (kind === "pontual" ? "ate" : "dia"));
  const [eventId, setEventId] = useState(task?.eventId ?? "");
  const effectiveCadence = cadence || DEFAULT_CADENCE[kind];
  const effectiveUnit = unit || DEFAULT_UNIT[kind];
  const needsEvent = kind === "evento";
  // evento se cadastra (e edita) em Eventos: o evento é a ação; aqui só aparece ao editar uma ação de evento antiga
  const kinds = task?.kind === "evento" ? TASK_KINDS : TASK_KINDS.filter((k) => k !== "evento");
  // início do acompanhamento: sugestão = DEFAULT_LEAD_MONTHS antes do mês do evento (ajustável)
  const [startsOn, setStartsOn] = useState<string | null>(task ? (task.startsOn ?? "") : null);
  const chosenEvent = events.find((e) => e.id === eventId);
  const suggestedStart =
    needsEvent && chosenEvent ? addMonths(monthOf(chosenEvent.startsOn), -DEFAULT_LEAD_MONTHS) : "";
  const firstMonth = Math.max(1, plan.startsOn.startsWith(String(plan.year)) ? Number(plan.startsOn.slice(5, 7)) : 1);
  const monthOptions = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: monthName(`${plan.year}-${String(i + 1).padStart(2, "0")}-01`).slice(0, 3),
  }));
  const eventOptions = events.map((e) => ({
    value: e.id,
    label: shortTitle(e),
    detail: shortRange(e.startsOn, e.endsOn, plan.year),
  }));
  const id = (name: string) => `task-${task?.id ?? "new"}-${name}`;
  // ação de outro tipo ligada a um evento (asterisco na linha do tempo): o vínculo aparece logo se já existe, senão em
  // "Mais opções"; sem o campo na tela, o vínculo atual segue no envio (editar não desliga o evento sem querer)
  const showLink = !needsEvent && (more || !!task?.eventId);

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={task ? "Editar ação" : "Nova ação"}
      action={saveTask}
      submitLabel={task ? "Salvar alterações" : "Cadastrar ação"}
      hidden={{
        taskId: task?.id ?? "",
        planId: plan.id,
        kind,
        cadence: effectiveCadence,
        unit: effectiveUnit,
        dueKind,
      }}
    >
      <fieldset className="m-0 grid gap-1.5 border-0 p-0 sm:col-span-2" data-field="kind" data-field-managed="">
        <legend className="mb-1.5 text-xs font-medium">Tipo</legend>
        <RadioGroup
          value={kind}
          onValueChange={(value) => setKind(value as TaskKind)}
          aria-label="Tipo da ação"
          className="grid gap-2 sm:grid-cols-2"
        >
          {kinds.map((value) => (
            <FieldLabel key={value} htmlFor={id(`kind-${value}`)} className="has-data-checked:border-primary">
              <ChoiceField orientation="horizontal">
                <FieldContent>
                  <FieldTitle>{TASK_KIND_LABELS[value]}</FieldTitle>
                  <FieldDescription>{TASK_KIND_HELP[value]}</FieldDescription>
                </FieldContent>
                <RadioGroupItem value={value} id={id(`kind-${value}`)} />
              </ChoiceField>
            </FieldLabel>
          ))}
        </RadioGroup>
      </fieldset>

      <Field id={id("title")} name="title" label="Descrição da ação" className="sm:col-span-2">
        <Input
          id={id("title")}
          name="title"
          defaultValue={task?.title}
          className="placeholder:text-muted-foreground/85"
          placeholder={needsEvent ? "Ex.: Acampamento de adultos" : "Ex.: Avaliação da Pastelada"}
          maxLength={160}
          required
        />
      </Field>

      <Field
        id={id("responsible")}
        name="responsible"
        label="Responsáveis"
        hint="Selecione quem responde pela ação. Você pode combinar áreas e pessoas."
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
      {showLink && (
        <Field
          id={id("eventLink")}
          name="eventId"
          label="Evento ligado (opcional)"
          hint="Liga a ação a um evento do calendário. Com um indicador na origem, o evento ganha um asterisco na linha do tempo que remete a esta ação."
          className="sm:col-span-2"
        >
          <OptionSelect
            id={id("eventLink")}
            value={eventId}
            onValueChange={setEventId}
            options={eventOptions}
            emptyLabel="Nenhum evento"
          />
        </Field>
      )}
      {!needsEvent && <input type="hidden" name="eventId" value={eventId} />}

      <Field
        id={id("cadence")}
        name="cadence"
        label="Frequência do acompanhamento"
        hint={TASK_CADENCE_HELP[effectiveCadence]}
      >
        <OptionSelect
          id={id("cadence")}
          value={effectiveCadence}
          onValueChange={(v) => setCadence(v as TaskCadence)}
          options={TASK_CADENCES.map((c) => ({ value: c, label: TASK_CADENCE_LABELS[c] }))}
        />
      </Field>
      <Field id={id("unit")} name="unit" label="Acompanhar por" hint={TASK_UNIT_HELP[effectiveUnit]}>
        <OptionSelect
          id={id("unit")}
          value={effectiveUnit}
          onValueChange={(v) => setUnit(v as TaskUnit)}
          options={TASK_UNITS.map((u) => ({ value: u, label: TASK_UNIT_LABELS[u] }))}
        />
      </Field>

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
      {effectiveCadence === "etapas" && <StagesEditor plan={plan} initial={task?.stages ?? []} />}
      {effectiveUnit === "secao" && (
        <>
          <CheckList
            name="section"
            legend="Seções"
            className="sm:col-span-2"
            options={sections.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))}
            defaultValue={task?.sectionIds.length ? task.sectionIds : sections.filter((s) => s.active).map((s) => s.id)}
          />
          <CheckList
            name="groupLine"
            legend="Linha do grupo"
            className="sm:col-span-2"
            options={[{ value: "on", label: "Incluir uma linha para o grupo ou a Diretoria" }]}
            defaultValue={task?.groupLine ? ["on"] : []}
          />
        </>
      )}
      {effectiveUnit === "pessoa" && (
        <Field
          id={id("person")}
          name="person"
          label="Pessoas acompanhadas"
          hint="Selecione as pessoas cujos resultados serão registrados na grade."
          className="sm:col-span-2"
        >
          <MultiPicker
            id={id("person")}
            name="person"
            options={adults
              .filter((a) => a.active)
              .map((a) => ({ value: a.id, label: a.nickname ?? a.name, detail: a.nickname ? a.name : undefined }))}
            defaultValue={task?.people.map((p) => p.associateId) ?? []}
            placeholder="Buscar pessoa…"
          />
        </Field>
      )}

      {effectiveCadence === "mensal" && (
        <Field
          id={id("starts")}
          label="Acompanhar a partir de"
          name="startsOn"
          hint={
            needsEvent && chosenEvent
              ? `Sugerimos começar ${DEFAULT_LEAD_MONTHS} meses antes do evento.`
              : "Deixe em branco para começar neste mês."
          }
        >
          <Input
            id={id("starts")}
            name="startsOn"
            type="date"
            value={startsOn ?? suggestedStart}
            onChange={(e) => setStartsOn(e.target.value)}
            className="num"
          />
        </Field>
      )}
      {(!needsEvent || more) && (
        <>
          <Field id={id("dueKind")} name="dueKind" label="Prazo">
            <OptionSelect
              id={id("dueKind")}
              value={dueKind}
              onValueChange={(v) => setDueKind(v as DueKind)}
              options={DUE_KINDS.map((k) => ({ value: k, label: DUE_KIND_LABELS[k] }))}
            />
          </Field>
          {dueKind === "mes" ? (
            <Field id={id("dueMonth")} name="dueMonth" label="Mês">
              <Input
                id={id("dueMonth")}
                name="dueMonth"
                type="month"
                defaultValue={task?.dueOn?.slice(0, 7) ?? ""}
                className="num"
              />
            </Field>
          ) : (
            <Field
              id={id("due")}
              label={needsEvent ? "Data (vazio = a do evento)" : "Data"}
              name="dueOn"
              hint="Deixe em branco se a ação não tiver prazo."
            >
              <Input id={id("due")} name="dueOn" type="date" defaultValue={task?.dueOn ?? ""} className="num" />
            </Field>
          )}
        </>
      )}
      <Field
        id={id("dateText")}
        label="Data como na planilha"
        name="dateText"
        hint="Use um rótulo como “Semanalmente” para exibir no lugar da data calculada."
        className="sm:col-span-2"
      >
        <Input id={id("dateText")} name="dateText" defaultValue={task?.dateText ?? ""} maxLength={40} />
      </Field>

      <Field
        id={id("origins")}
        name="origins"
        label="Origem"
        hint="Informe a origem da ação, como um indicador (059), o calendário ou um documento (Doc01)."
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
          <Field id={id("short")} name="short" label="Nome curto" hint="Usado no Calendário e nos PDFs. Ex.: CDE, AGG.">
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
