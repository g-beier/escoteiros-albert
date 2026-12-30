"use client";

import { useState } from "react";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { ColorSwatches } from "@geas/ui/components/color-swatches";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { saveTask } from "@/app/(acoes)/acoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { KindChoice } from "@/components/tasks/kind-choice";
import { StagesEditor } from "@/components/tasks/stages-editor";
import {
  adultOption,
  CheckList,
  Field,
  MultiPicker,
  PendingToggle,
  responsibleOptions,
} from "@/components/tasks/fields";
import { addMonths, monthName, monthOf } from "@/lib/tasks/dates";
import {
  eventDatesLabel,
  eventThemeLabel,
  originsInput,
  scouterBranches,
  shortTitle,
  taskFill,
} from "@/lib/tasks/labels";
import {
  DEFAULT_CADENCE,
  DEFAULT_LEAD_MONTHS,
  DEFAULT_REMIND_DAYS,
  DEFAULT_UNIT,
  KIND_RULES,
  SEM_DATA_CADENCE_LABELS,
  TASK_CADENCE_HELP,
  TASK_UNITS,
  TASK_UNIT_HELP,
  TASK_UNIT_LABELS,
  type Adult,
  type Area,
  type EventRow,
  type Organizer,
  type SectionInfo,
  type TaskCadence,
  type TaskKind,
  type TaskPlan,
  type TaskRow,
  type TaskUnit,
  responsibleRef,
  TASK_TITLE_MAX,
} from "@/lib/tasks/model";
import { SHORT_MAX, taskIssues } from "@/lib/tasks/validation";

export type TaskFormContext = {
  plan: TaskPlan;
  areas: Area[];
  adults: Adult[];
  sections: SectionInfo[];
  events: EventRow[];
  organizers: Organizer[];
  today: string;
  /** Supersábado de cada mês do plano ("2027-02-01" → "2027-02-20"). */
  superSaturdays?: Record<string, string>;
  /** Origem já preenchida no cadastro novo (o indicador do Plano de Grupo). */
  defaultOrigins?: string;
  /** Quem planeja: marca o supersábado do mês pelo diálogo do evento. */
  canManagePlan?: boolean;
};

/** Tipos que uma ação muda entre si ao editar (o evento é a ação do evento: se edita no próprio evento). */
export const TASK_ONLY_KINDS = ["mes", "sem_data", "continua"] as const satisfies readonly TaskKind[];

const TITLE_EXAMPLE: Record<TaskKind, string> = {
  evento: "Ex.: Acampamento de adultos",
  mes: "Ex.: Revisão do plano",
  sem_data: "Ex.: Atividades em espaços públicos",
  continua: "Ex.: Comprovantes digitalizados",
};

/**
 * Campos de uma ação de um tipo, curtos como uma linha da planilha: o que é, quem responde, quando (só o que vale para o
 * tipo: o mês na ação do mês; uma vez nos meses marcados, etapas ou mês a mês na sem data fixa; os meses na contínua),
 * por onde acompanhar e a origem. O resto fica em "Mais opções". Os campos ocultos vão junto (o diálogo não os conhece).
 */
export function TaskFields({
  context,
  task,
  kind,
  initialEventId,
}: {
  context: TaskFormContext;
  task?: TaskRow;
  kind: TaskKind;
  initialEventId?: string;
}) {
  const { plan, areas, adults, sections, events } = context;
  const rules = KIND_RULES[kind];
  // cor escolhida: "Mais opções" já abre aberto, para aparecer (como no evento)
  const [more, setMore] = useState(kind === "mes" && Boolean(task?.color));
  // cor no Calendário, só na ação do mês: vazia = a do primeiro responsável, que a amostra segue ao vivo
  const [color, setColor] = useState<string>(task?.color ?? "");
  const [owners, setOwners] = useState<string[]>(task?.responsibles.map(responsibleRef) ?? []);
  const automaticFill = taskFill(
    owners.map((ref) => {
      const area = areas.find((a) => `r:${a.id}` === ref);
      return {
        color: area?.color ?? null,
        sectionId: area?.sectionId ?? null,
        associateId: ref.startsWith("a:") ? ref.slice(2) : null,
      };
    }),
    (sectionId) => sections.find((s) => s.id === sectionId)?.branch ?? null,
    scouterBranches(adults, sections),
  );
  // acompanhamento: só os que valem para o tipo; o escolhido antes de trocar de tipo volta ao padrão se não vale
  const [chosenCadence, setCadence] = useState<TaskCadence | "">(task?.cadence ?? "");
  const cadence = chosenCadence && rules.cadences.includes(chosenCadence) ? chosenCadence : DEFAULT_CADENCE[kind];
  const [unit, setUnit] = useState<TaskUnit | "">(task?.unit ?? "");
  const effectiveUnit = unit || DEFAULT_UNIT[kind];
  const [eventId, setEventId] = useState(task?.eventId ?? initialEventId ?? "");
  const [startsOn, setStartsOn] = useState<string | null>(task ? (task.startsOn ?? "") : null);
  const isEvent = kind === "evento";
  const detached = isEvent && task?.kind === "evento" && !task.eventId;
  const chosenEvent = events.find((e) => e.id === eventId);
  const suggestedStart = isEvent && chosenEvent ? addMonths(monthOf(chosenEvent.startsOn), -DEFAULT_LEAD_MONTHS) : "";
  const firstMonth = Math.max(1, plan.startsOn.startsWith(String(plan.year)) ? Number(plan.startsOn.slice(5, 7)) : 1);
  const monthOptions = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: monthName(`${plan.year}-${String(i + 1).padStart(2, "0")}-01`).slice(0, 3),
  }));
  const eventOptions = events.map((e) => ({
    value: e.id,
    label: [shortTitle(e), eventThemeLabel(e.theme, e.pendingFields), eventDatesLabel(e, plan.year)]
      .filter(Boolean)
      .join(" · "),
  }));
  // ação de outro tipo ligada a um evento (referência no PDF do Calendário): aparece logo se já existe, senão em "Mais
  // opções"; sem o campo na tela, o vínculo atual segue no envio (editar não desliga o evento sem querer)
  const showLink = !isEvent && (more || Boolean(task?.eventId || initialEventId));
  const sameKind = task?.kind === kind;
  const id = (name: string) => `task-${task?.id ?? "new"}-${name}`;

  return (
    <>
      <input type="hidden" name="taskId" value={task?.id ?? ""} />
      <input type="hidden" name="planId" value={plan.id} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="cadence" value={cadence} />
      <input type="hidden" name="unit" value={effectiveUnit} />
      {kind === "mes" && <input type="hidden" name="color" value={color} />}

      <Field id={id("title")} name="title" label="Descrição da ação" required className="sm:col-span-2">
        {/* cresce com o texto; é uma frase só, então Enter salva como nos outros campos */}
        <Textarea
          id={id("title")}
          name="title"
          rows={1}
          data-autofocus
          defaultValue={task?.title}
          className="min-h-0 py-1 placeholder:text-muted-foreground/85"
          placeholder={TITLE_EXAMPLE[kind]}
          maxLength={TASK_TITLE_MAX}
          required
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return;
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }}
        />
      </Field>

      <Field
        id={id("responsible")}
        name="responsible"
        label="Responsáveis"
        required
        hint="Você pode combinar áreas e pessoas. Sem responsável ainda? Marque “a definir”."
        className="sm:col-span-2"
        aside={
          <PendingToggle
            id={id("pending-responsible")}
            field="responsavel"
            label="Responsáveis"
            defaultChecked={task?.pendingFields.includes("responsavel")}
          />
        }
      >
        <MultiPicker
          id={id("responsible")}
          name="responsible"
          required
          options={responsibleOptions(areas, adults)}
          defaultValue={owners}
          onChange={setOwners}
          placeholder="Buscar área ou pessoa…"
        />
      </Field>

      {/* Quando: cada tipo mostra só o que vale para ele (041) */}
      {kind === "mes" && (
        <Field
          id={id("dueMonth")}
          name="dueMonth"
          label="Mês"
          required
          hint="A ação aparece neste mês no Acompanhamento e no Calendário."
          aside={
            <PendingToggle
              id={id("pending-date")}
              field="data"
              label="Mês"
              defaultChecked={task?.pendingFields.includes("data")}
            />
          }
        >
          <Input
            id={id("dueMonth")}
            name="dueMonth"
            type="month"
            defaultValue={sameKind ? (task?.dueOn?.slice(0, 7) ?? "") : ""}
            min={plan.startsOn.slice(0, 7)}
            max={`${plan.year}-12`}
            className="num"
            required
          />
        </Field>
      )}
      {kind === "sem_data" && (
        <Field id={id("cadence")} name="cadence" label="Como acompanhar" hint={TASK_CADENCE_HELP[cadence]}>
          <OptionSelect
            id={id("cadence")}
            value={cadence}
            onValueChange={(v) => setCadence(v as TaskCadence)}
            options={rules.cadences.map((c) => ({ value: c, label: SEM_DATA_CADENCE_LABELS[c] ?? c }))}
          />
        </Field>
      )}
      {kind === "sem_data" && cadence === "unica" && (
        <CheckList
          key="meses-uma-vez"
          name="month"
          legend="Meses em que deve ser feita"
          hint="Uma marca só. Aparece nos meses marcados; se passar um deles sem ser feita, segue nos meses seguintes e fica atrasada depois do último."
          className="sm:col-span-2"
          options={monthOptions.filter((o) => Number(o.value) >= firstMonth)}
          defaultValue={
            sameKind && task?.cadence === "unica" && task.months.length
              ? task.months.map(String)
              : monthOptions.filter((o) => Number(o.value) >= firstMonth).map((o) => o.value)
          }
        />
      )}
      {cadence === "continua" && (
        <CheckList
          key="meses-continuos"
          name="month"
          legend={kind === "continua" ? "Meses da obrigação" : "Meses acompanhados"}
          className="sm:col-span-2"
          options={monthOptions}
          defaultValue={
            sameKind && task?.cadence === "continua" && task.months.length
              ? task.months.map(String)
              : monthOptions.filter((o) => Number(o.value) >= firstMonth).map((o) => o.value)
          }
        />
      )}
      {cadence === "etapas" && <StagesEditor plan={plan} initial={task?.stages ?? []} />}
      {isEvent && (
        <>
          {detached ? (
            <Field id={id("detached-due")} name="dueOn" label="Fim do acompanhamento" required>
              <Input id={id("detached-due")} name="dueOn" type="date" defaultValue={task.dueOn ?? ""} required />
            </Field>
          ) : (
            <Field id={id("event")} name="eventId" label="Evento" required className="sm:col-span-2">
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
          <Field
            id={id("starts")}
            label="Acompanhar a partir de"
            name="startsOn"
            hint={detached ? undefined : `Sugerimos começar ${DEFAULT_LEAD_MONTHS} meses antes do evento.`}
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
        </>
      )}

      <Field id={id("unit")} name="unit" label="Acompanhar por" hint={TASK_UNIT_HELP[effectiveUnit]}>
        <OptionSelect
          id={id("unit")}
          value={effectiveUnit}
          onValueChange={(v) => setUnit(v as TaskUnit)}
          options={TASK_UNITS.map((u) => ({ value: u, label: TASK_UNIT_LABELS[u] }))}
        />
      </Field>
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
          required
          hint="Uma linha por pessoa na grade (ex.: quem vai se inscrever num curso)."
          className="sm:col-span-2"
        >
          <MultiPicker
            id={id("person")}
            name="person"
            options={adults.filter((a) => a.active).map((a) => adultOption(a))}
            defaultValue={task?.people.map((p) => p.associateId) ?? []}
            placeholder="Buscar pessoa…"
          />
        </Field>
      )}

      <Field
        id={id("origins")}
        name="origins"
        label="Origem"
        hint="Indicador (059), calendário, documento (Doc01) ou outros."
        className="sm:col-span-2"
      >
        <Input
          id={id("origins")}
          name="origins"
          defaultValue={task ? originsInput(task.origins) : context.defaultOrigins}
          placeholder="Ex.: 059; calendário"
        />
      </Field>

      <div className="sm:col-span-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setMore((v) => !v)} aria-expanded={more}>
          {more ? <IconChevronDown aria-hidden /> : <IconChevronRight aria-hidden />}
          Mais opções
        </Button>
      </div>
      {showLink && (
        <Field
          id={id("eventLink")}
          name="eventId"
          label="Evento ligado"
          hint="Com um indicador na origem, a ação aparece no PDF do Calendário com os dias do evento."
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
      {!isEvent && <input type="hidden" name="eventId" value={eventId} />}
      {more ? (
        <>
          {kind === "mes" && (
            <ColorSwatches
              legend="Cor no Calendário"
              className="sm:col-span-2"
              value={color}
              onChange={setColor}
              automatic={{ label: "Do responsável", fill: automaticFill }}
            />
          )}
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
          <Field id={id("short")} name="short" label="Nome curto" hint="No Calendário e nos PDFs. Ex.: CDE, AGG.">
            <Input id={id("short")} name="short" defaultValue={task?.short ?? ""} maxLength={SHORT_MAX} />
          </Field>
          <Field
            id={id("dateText")}
            label="Data como na planilha"
            name="dateText"
            hint="Rótulo no lugar da data calculada. Ex.: A cada ciclo de programa."
            className="sm:col-span-2"
          >
            <Input id={id("dateText")} name="dateText" defaultValue={task?.dateText ?? ""} maxLength={40} />
          </Field>
          <Field id={id("notes")} name="notes" label="Observação" className="sm:col-span-2">
            <Textarea id={id("notes")} name="notes" defaultValue={task?.notes ?? ""} maxLength={2000} rows={2} />
          </Field>
        </>
      ) : (
        // fechado, "Mais opções" mantém o que a ação já tem (senão salvar apagaria)
        <>
          {task?.remindDays != null && <input type="hidden" name="remindDays" value={task.remindDays} />}
          {task?.short && <input type="hidden" name="short" value={task.short} />}
          {task?.dateText && <input type="hidden" name="dateText" value={task.dateText} />}
          {task?.notes && <input type="hidden" name="notes" value={task.notes} />}
        </>
      )}
    </>
  );
}

/**
 * Edição de uma ação (o cadastro novo é o "Novo", `NewDialog`). O tipo muda entre ação do mês, sem data fixa e
 * contínua; a ação de um evento se edita no próprio evento.
 */
export function TaskDialog({
  open,
  onOpenChange,
  context,
  task,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TaskFormContext;
  task: TaskRow;
}) {
  const [kind, setKind] = useState<TaskKind>(task.kind);
  const kinds: readonly TaskKind[] = task.kind === "evento" ? ["evento"] : TASK_ONLY_KINDS;
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Editar ação"
      action={saveTask}
      submitLabel="Salvar alterações"
      hidden={{}}
      validate={taskIssues}
      marksRequired
    >
      {kinds.length > 1 && (
        <KindChoice value={kind} onValueChange={setKind} kinds={kinds} idPrefix={`task-${task.id}`} />
      )}
      <TaskFields context={context} task={task} kind={kind} />
    </ActionDialog>
  );
}
