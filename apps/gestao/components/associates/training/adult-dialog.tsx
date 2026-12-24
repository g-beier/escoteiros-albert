"use client";

import { useState } from "react";
import { IconCalendarEvent, IconPlus, IconX } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { CreatableCombobox, OptionCombobox, OptionSelect } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { DROP_CLASS, DragHandle, useTreeDrag } from "@geas/ui/components/tree-drag";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { saveTrainingAdult } from "@/app/(associados)/associados/formacao/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field, MultiPicker } from "@/components/tasks/fields";
import {
  inPlan,
  LEVEL_LINE_CHOICES,
  LEVEL_STEPS,
  lineKey,
  lineLabel,
  stepNeedKey,
  stepOf,
  stepValue,
  suggestLine,
  type TrainingAdult,
  type TrainingCourse,
  type TrainingLine,
  type TrainingNeed,
} from "@/lib/associates/training";
import { monthYearBR } from "@/lib/format";
import { LinesEditor } from "./lines-editor";
import { courseOptions, NeedMonthField } from "./plan-dialog";

/** Adultos numa lista de escolha: o nome completo e, ao lado, o apelido; a busca acha pelos dois. */
export const adultOptions = (adults: TrainingAdult[]) =>
  adults.map((a) => ({ value: a.id, label: upperCaseName(a.name), detail: a.nickname ?? undefined }));

export const LINE_OPTIONS = LEVEL_LINE_CHOICES.map((ref) => ({ value: lineKey(ref), label: lineLabel(ref) }));
/** Linha/ramo ao trocar de nível: mantém a escolhida; sem ela, sugere pela situação da pessoa. */
export const nextLine = (lines: TrainingLine[], step: string, current: string) =>
  stepOf(step)?.needsLine ? (LINE_OPTIONS.some((o) => o.value === current) ? current : suggestLine(lines, step)) : "";

type NeedDraft = {
  id: string;
  step: string;
  line: string;
  title: string;
  done: boolean;
  doneOn: string | null;
  month: string;
  events: string[];
};
const toDraft = (need: TrainingNeed): NeedDraft => ({
  id: need.id,
  step: need.level ? stepValue(need.line, need.level) : "",
  line: need.line ? lineKey({ line: need.line, branch: need.branch }) : "",
  title: need.title ?? "",
  done: need.done,
  doneOn: need.doneOn,
  month: need.month ?? "",
  events: need.courses.map((c) => c.eventId),
});
const planSummary = ({ month, events }: NeedDraft) =>
  [
    events.length && `${events.length} ${events.length === 1 ? "curso" : "cursos"}`,
    month && `${events.length ? "desde " : ""}${monthYearBR(month)}`,
  ]
    .filter(Boolean)
    .join(" · ") || "Cursos e mês";

/**
 * Necessidades: um nível (e a linha/ramo, quando o nível tem mais de uma) ou o nome de um curso escrito à mão; "Já
 * realizado" risca, sem apagar. A ordem se muda pela alça (mouse, toque ou ↑/↓). "Cursos e mês" abre com quais cursos ela é atendida e quando acompanhar. `lines` =
 * situação da pessoa, para sugerir a linha/ramo; `highlighted` = ids das do curso que acabou de acontecer.
 */
function NeedsEditor({
  defaultValue,
  titles,
  lines,
  courses,
  today,
  highlighted,
}: {
  defaultValue: TrainingNeed[];
  titles: string[];
  lines: TrainingLine[];
  courses: TrainingCourse[];
  today: string;
  highlighted: string[];
}) {
  const [needs, setNeeds] = useState<NeedDraft[]>(() => defaultValue.map(toDraft));
  const [planning, setPlanning] = useState<string | null>(null);
  const update = (id: string, changes: Partial<NeedDraft>) =>
    setNeeds((list) => list.map((n) => (n.id === id ? { ...n, ...changes } : n)));
  const options = [
    ...LEVEL_STEPS.map(({ value, label, detail }) => ({ value, label, detail })),
    ...titles.map((title) => ({ value: `t:${title}`, label: title })),
  ];
  const drag = useTreeDrag({
    flat: true,
    touch: true,
    order: needs.map((n) => n.id),
    labelOf: (id) => `necessidade ${needs.findIndex((n) => n.id === id) + 1}`,
    // "Cursos e mês" aberto tem as próprias linhas: só outra necessidade é destino
    dropError: (id, target) => (id !== target && needs.some((n) => n.id === target) ? null : ""),
    onDrop: (id, target, place) =>
      setNeeds((list) => {
        const moving = list.find((n) => n.id === id);
        if (!moving) return list;
        const rest = list.filter((n) => n.id !== id);
        const at = rest.findIndex((n) => n.id === target) + (place === "after" ? 1 : 0);
        return rest.toSpliced(at, 0, moving);
      }),
  });
  return (
    <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0 sm:col-span-2">
      <legend className="mb-1.5 p-0 text-xs font-medium">Necessidades</legend>
      <input
        type="hidden"
        name="needs"
        value={JSON.stringify(
          needs.map(({ id, step, line, title, done, doneOn, month, events }) => ({
            id,
            // nível sem linha/ramo: vai a etapa, que o servidor recusa pedindo a linha
            level: step && (stepNeedKey(step, line) || step),
            title,
            done,
            doneOn,
            month,
            events,
          })),
        )}
      />
      {needs.map((need, index) => {
        const drop = drag.dropFor(need.id);
        return (
          <div
            key={need.id}
            {...drag.rowProps(need.id)}
            className={cn(
              "flex items-start gap-1 rounded-md bg-popover",
              drag.dragKey === need.id && "opacity-50",
              drop && DROP_CLASS[drop],
            )}
          >
            {needs.length > 1 && (
              <DragHandle id={need.id} {...drag.handleProps(need.id)} className="mt-1 ml-0 pointer-coarse:p-2" />
            )}
            <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
              <div className="col-span-2 grid min-w-0 gap-2 sm:col-span-1 sm:grid-cols-[minmax(0,1fr)_auto]">
                <CreatableCombobox
                  aria-label={`Necessidade ${index + 1}`}
                  placeholder="Nível ou nome do curso"
                  createLabel="Usar"
                  className={stepOf(need.step)?.needsLine ? undefined : "sm:col-span-2"}
                  options={options}
                  value={need.step || (titles.includes(need.title) ? `t:${need.title}` : "")}
                  text={need.step || titles.includes(need.title) ? "" : need.title}
                  onChange={({ value, text }) =>
                    update(
                      need.id,
                      value.startsWith("t:")
                        ? { step: "", line: "", title: value.slice(2) }
                        : value
                          ? { step: value, line: nextLine(lines, value, need.line), title: "" }
                          : { step: "", line: "", title: text },
                    )
                  }
                />
                {stepOf(need.step)?.needsLine && (
                  <OptionSelect
                    aria-label={`Linha/ramo da necessidade ${index + 1}`}
                    placeholder="Linha/ramo"
                    value={need.line}
                    onValueChange={(line) => update(need.id, { line })}
                    options={LINE_OPTIONS}
                  />
                )}
              </div>
              <Label className="gap-1.5 text-xs font-normal whitespace-nowrap">
                <Checkbox
                  checked={need.done}
                  onCheckedChange={(v) =>
                    update(need.id, { done: v === true, doneOn: v === true ? (need.doneOn ?? today) : null })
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
              <div className="col-span-full flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  aria-expanded={planning === need.id}
                  aria-label={`Cursos e mês da necessidade ${index + 1}: ${planSummary(need)}`}
                  onClick={() => setPlanning((id) => (id === need.id ? null : need.id))}
                >
                  <IconCalendarEvent data-icon="inline-start" /> {planSummary(need)}
                </Button>
                {highlighted.includes(need.id) && <Badge variant="secondary">Deste curso</Badge>}
              </div>
              {planning === need.id && (
                <div className="col-span-full grid grid-cols-[minmax(0,1fr)] gap-3 rounded-md bg-muted p-2">
                  <Field
                    id={`need-courses-${need.id}`}
                    name="needCourse"
                    label="Cursos que atendem"
                    className="min-w-0 grid-cols-[minmax(0,1fr)]"
                  >
                    <MultiPicker
                      id={`need-courses-${need.id}`}
                      name="needCourse"
                      options={courseOptions(courses, today, need.events)}
                      defaultValue={need.events}
                      placeholder="Buscar curso…"
                      stacked
                      onChange={(events) => update(need.id, { events })}
                    />
                  </Field>
                  <NeedMonthField
                    id={`need-month-${need.id}`}
                    name="needMonth"
                    month={need.month}
                    onChange={(month) => update(need.id, { month })}
                    courses={courses}
                    selected={need.events}
                    today={today}
                  />
                </div>
              )}
            </div>
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() =>
          setNeeds((list) => [
            ...list,
            {
              id: crypto.randomUUID(),
              step: "",
              line: "",
              title: "",
              done: false,
              doneOn: null,
              month: "",
              events: [],
            },
          ])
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
  courses,
  today,
  courseNeeds = [],
  open,
  onOpenChange,
}: {
  adult?: TrainingAdult;
  adults: TrainingAdult[];
  courses: TrainingCourse[];
  today: string;
  /** Necessidades do curso que acabou de ser marcado, destacadas na lista. */
  courseNeeds?: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [picked, setPicked] = useState("");
  const associateId = adult?.id ?? picked;
  const [advisorId, setAdvisorId] = useState(adult?.advisorId ?? "");
  const [lines, setLines] = useState(adult?.lines ?? []);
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
      hidden={{ associateId, advisorId, version: adult?.version ?? "" }}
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
      <LinesEditor idPrefix={id("lines")} defaultValue={adult?.lines ?? []} onChange={setLines} />
      <NeedsEditor
        defaultValue={adult?.needs ?? []}
        titles={titles}
        lines={lines}
        courses={courses}
        today={today}
        highlighted={courseNeeds}
      />
      <Field id={id("notes")} name="notes" label="Observação" className="sm:col-span-2">
        <Textarea id={id("notes")} name="notes" rows={2} maxLength={500} defaultValue={adult?.notes ?? ""} />
      </Field>
    </ActionDialog>
  );
}

export function AddAdultButton({
  adults,
  courses,
  today,
}: {
  adults: TrainingAdult[];
  courses: TrainingCourse[];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="lg" onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" /> Incluir adulto
      </Button>
      {open && <AdultDialog adults={adults} courses={courses} today={today} open onOpenChange={setOpen} />}
    </>
  );
}
