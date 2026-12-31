"use client";

import { Fragment, useState } from "react";
import { IconCalendarPlus, IconChevronDown, IconChevronRight, IconStarFilled, IconX } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { cn } from "@geas/ui/lib/utils";
import { saveEvent } from "@/app/(acoes)/acoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import {
  adultOption,
  CheckList,
  Field,
  MultiPicker,
  PendingToggle,
  responsibleOptions,
} from "@/components/tasks/fields";
import { OriginField } from "@/components/tasks/origin-field";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { ColorSwatches } from "@geas/ui/components/color-swatches";
import { addMonths, monthName, monthOf, weekday } from "@/lib/tasks/dates";
import { TaskTitleField } from "@/components/tasks/task-title-field";
import { isKnownHoliday } from "@/lib/tasks/holidays";
import { eventFill, parseOrigins, scouterBranches, sectionFill, taskFill } from "@/lib/tasks/labels";
import {
  EVENT_COLORS,
  DEFAULT_LEAD_MONTHS,
  type EventPendingField,
  PART_MODES,
  PART_MODE_LABELS,
  type PartMode,
  type EventRow,
  type Organizer,
  type TaskRow,
  responsibleRef,
} from "@/lib/tasks/model";
import { eventIssues, SHORT_MAX, shortNameTip } from "@/lib/tasks/validation";

/**
 * Edição de um evento (o cadastro novo é o "Novo", `NewDialog`, com "Evento" no tipo de cadastro). O evento é a ação:
 * o mesmo diálogo edita a ação dele (`task`).
 */
export function EventDialog({
  open,
  onOpenChange,
  context,
  organizers,
  event,
  task,
  startFollowing = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TaskFormContext;
  organizers: Organizer[];
  event?: EventRow;
  /** Ação do evento, quando já existe. */
  task?: TaskRow;
  /** Abre já com "Acompanhar" marcado (botão Acompanhar da lista). */
  startFollowing?: boolean;
}) {
  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={event ? "Editar evento" : "Novo evento"}
      action={saveEvent}
      submitLabel={event ? "Salvar alterações" : "Cadastrar evento"}
      hidden={{}}
      validate={eventIssues}
      marksRequired
      footerStart={
        event?.toReview &&
        context.canReview && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox name="reviewed" defaultChecked />
            Marcar como revisado
          </label>
        )
      }
    >
      <EventFields
        context={context}
        organizers={organizers}
        event={event}
        task={task}
        startFollowing={startFollowing}
      />
    </ActionDialog>
  );
}

/**
 * Campos de um evento (do grupo ou de outro órgão) e da ação dele, acompanhada mês a mês desde o início do
 * acompanhamento (sugestão: 4 meses antes, editável) até o mês do evento, com responsáveis, origem e, nos de fora, quem
 * vai se inscrever. Evento de fora sem inscritos pode ficar sem ação (só na linha do tempo). Os campos ocultos vão
 * junto.
 */
export function EventFields({
  context,
  organizers,
  event,
  task,
  startFollowing = false,
}: {
  context: TaskFormContext;
  organizers: Organizer[];
  event?: EventRow;
  task?: TaskRow;
  startFollowing?: boolean;
}) {
  const { plan, areas, adults, sections } = context;
  const [title, setTitle] = useState(event?.title ?? "");
  const [shortName, setShortName] = useState(event?.short ?? "");
  const tip = shortNameTip(title, shortName);
  const [organizerId, setOrganizerId] = useState(event?.organizerId ?? organizers[0]?.id ?? "");
  const organizer = organizers.find((o) => o.id === organizerId);
  const external = organizer?.external ?? false;
  const courses = organizer?.courses ?? false;
  const [startsOn, setStartsOn] = useState(event?.startsOn ?? "");
  const [endsOn, setEndsOn] = useState(event?.endsOn ?? "");
  // outras datas possíveis ("17 ou 24.4"); ao salvar, a mais cedo vira a data do evento
  const [alternatives, setAlternatives] = useState<AltDate[]>(
    () =>
      event?.alternatives.map((a) => ({ key: crypto.randomUUID(), startsOn: a.startsOn, endsOn: a.endsOn ?? "" })) ??
      [],
  );
  const [datePending, setDatePending] = useState(event?.pendingFields.includes("data") ?? false);
  function keepAlternative(alt: AltDate) {
    setStartsOn(alt.startsOn);
    setEndsOn(alt.endsOn);
    setAlternatives([]);
    setDatePending(false);
  }
  // início do acompanhamento: o da ação; senão a sugestão (4 meses antes do mês do evento), editável
  const [followStart, setFollowStart] = useState<string | null>(task?.startsOn ?? null);
  const [follow, setFollow] = useState<boolean | null>(startFollowing ? true : null);
  // Excluir o acompanhamento é um comando próprio, separado de editar o evento.
  const shownFollow = Boolean(task) || (follow ?? (!event && !external));
  // partes EAD / Presencial: com elas, Data e Fim vêm das partes
  const [parts, setParts] = useState<PartDraft[]>(
    () =>
      event?.parts.map((p) => ({
        key: crypto.randomUUID(),
        mode: p.mode,
        startsOn: p.startsOn,
        endsOn: p.endsOn ?? "",
        location: p.location,
      })) ?? [],
  );
  const filledParts = parts.filter((p) => p.startsOn);
  const partsStart = filledParts.reduce((min, p) => (!min || p.startsOn < min ? p.startsOn : min), "");
  const partsEnd = filledParts.reduce((max, p) => ((p.endsOn || p.startsOn) > max ? p.endsOn || p.startsOn : max), "");
  const hasParts = parts.length > 0;
  const shownStart = hasParts ? partsStart : startsOn;
  const shownEnd = hasParts ? (partsEnd > partsStart ? partsEnd : "") : endsOn;
  const suggestedStart = shownStart ? addMonths(monthOf(shownStart), -DEFAULT_LEAD_MONTHS) : "";
  // data especial que é feriado: num cadastro novo, já vem marcada quando a data é um feriado conhecido
  const [holidayChoice, setHoliday] = useState<boolean | null>(event?.holiday ?? null);
  const holiday = holidayChoice ?? (Boolean(shownStart) && isKnownHoliday(shownStart));
  // campo de "Mais opções" a definir (ou partes): já abre aberto, para aparecer
  // cor no Calendário: vazia = a do responsável pela ação do evento (senão a da seção, senão azul)
  const [color, setColor] = useState<string>(event?.color ?? "");
  // responsáveis da ação do evento como estão no campo (a cor "Do responsável" segue o primeiro, ao vivo)
  const [owners, setOwners] = useState<string[]>(task?.responsibles.map(responsibleRef) ?? []);
  const branchOf = (sectionId: string) => sections.find((s) => s.id === sectionId)?.branch ?? null;
  const ownerColors = (shownFollow ? owners : []).map((ref) => {
    const area = areas.find((a) => `r:${a.id}` === ref);
    return {
      color: area?.color ?? null,
      sectionId: area?.sectionId ?? null,
      associateId: ref.startsWith("a:") ? ref.slice(2) : null,
    };
  });
  const automaticFill = ownerColors.length
    ? eventFill(taskFill(ownerColors, branchOf, scouterBranches(adults, sections)))
    : sectionFill(event?.sectionIds[0] ? branchOf(event.sectionIds[0]) : null);
  const [more, setMore] = useState(
    (event?.pendingFields.some((f) => f !== "data") ?? false) ||
      (event?.parts.length ?? 0) > 0 ||
      Boolean(event?.color),
  );
  const id = (name: string) => `event-${event?.id ?? "new"}-${name}`;
  const pending = (field: EventPendingField) => event?.pendingFields.includes(field) ?? false;

  const hidden = {
    eventId: event?.id ?? "",
    planId: plan.id,
    organizerId,
    follow: shownFollow ? "evento" : "",
    taskId: task?.id ?? "",
  };

  return (
    <>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Field id={id("title")} name="title" label="Nome do evento" required className="sm:col-span-2">
        <Input
          id={id("title")}
          name="title"
          data-autofocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
          placeholder="Ex.: Acampamento Geral de Grupo"
        />
      </Field>
      <Field
        id={id("organizer")}
        name="organizerId"
        label="Órgão"
        required
        hint={courses ? "Os eventos deste órgão são cursos e aparecem em Associados › Formação." : undefined}
      >
        <OptionSelect
          id={id("organizer")}
          value={organizerId}
          onValueChange={setOrganizerId}
          options={organizers.map((o) => ({ value: o.id, label: o.name, detail: o.external ? "externo" : undefined }))}
        />
      </Field>
      <Field
        id={id("short")}
        name="short"
        label="Nome curto"
        hint={
          tip ? <span className="text-caution">{tip}</span> : "Se ficar em branco, o Calendário usa o nome do evento."
        }
      >
        <Input
          id={id("short")}
          name="short"
          value={shortName}
          onChange={(e) => setShortName(e.target.value)}
          maxLength={SHORT_MAX}
          placeholder="Ex.: AGG"
        />
      </Field>
      <Field
        id={id("theme")}
        name="theme"
        label="Tema"
        hint="Aparece no acompanhamento e nas referências ao evento."
        className="sm:col-span-2"
        aside={<PendingToggle id={id("pending-theme")} field="tema" label="Tema" defaultChecked={pending("tema")} />}
      >
        <Input id={id("theme")} name="theme" defaultValue={event?.theme ?? ""} maxLength={120} />
      </Field>
      <Field
        id={id("starts")}
        name="startsOn"
        label="Data (ou início)"
        required
        aside={
          <PendingToggle
            id={id("pending-date")}
            field="data"
            label="Data"
            forced={alternatives.length > 0}
            checked={datePending}
            onCheckedChange={setDatePending}
          />
        }
      >
        <Input
          id={id("starts")}
          name="startsOn"
          type="date"
          value={shownStart}
          onChange={(e) => setStartsOn(e.target.value)}
          className="num"
          readOnly={hasParts}
          required={!hasParts}
          aria-describedby={hasParts ? id("from-parts") : undefined}
        />
      </Field>
      <Field id={id("ends")} name="endsOn" label="Fim (se mais de um dia)">
        <Input
          id={id("ends")}
          name="endsOn"
          type="date"
          value={shownEnd}
          onChange={(e) => setEndsOn(e.target.value)}
          className="num"
          readOnly={hasParts}
          aria-describedby={hasParts ? id("from-parts") : undefined}
        />
      </Field>
      {hasParts ? (
        <p id={id("from-parts")} className="m-0 text-xs text-muted-foreground sm:col-span-2">
          Calculado das partes (em Mais opções): do início da primeira ao fim da última.
        </p>
      ) : (
        <AlternativeDates
          idPrefix={id("alt")}
          dates={alternatives}
          onChange={setAlternatives}
          onKeep={keepAlternative}
        />
      )}
      {!external && (
        <SuperSaturdayField
          id={id("super")}
          day={shownStart}
          months={context.superSaturdays ?? {}}
          canEdit={context.canManagePlan}
        />
      )}
      <input type="hidden" name="holidayField" value="on" />
      {organizer?.commemorative && (
        <div className="grid gap-1 sm:col-span-2">
          <div className="flex items-center gap-1.5">
            <Checkbox
              id={id("holiday")}
              name="holiday"
              checked={holiday}
              onCheckedChange={(v) => setHoliday(v === true)}
              aria-describedby={id("holiday-hint")}
            />
            <Label htmlFor={id("holiday")} className="font-normal">
              Feriado
            </Label>
          </div>
          <p id={id("holiday-hint")} className="m-0 text-xs text-muted-foreground">
            O sábado próximo fica em cinza no Calendário.
          </p>
        </div>
      )}
      {external || event?.registrationUntil ? (
        <Field id={id("registration")} name="registrationUntil" label="Inscrições até">
          <Input
            id={id("registration")}
            name="registrationUntil"
            type="date"
            defaultValue={event?.registrationUntil ?? ""}
            className="num"
          />
        </Field>
      ) : null}

      <div className="grid gap-1 sm:col-span-2">
        <div className="flex items-center gap-1.5">
          <Checkbox
            id={id("follow")}
            checked={shownFollow}
            disabled={Boolean(task)}
            onCheckedChange={(v) => setFollow(v === true)}
          />
          <Label htmlFor={id("follow")} className="font-normal">
            {external ? "Acompanhar as inscrições" : "Acompanhar a preparação mês a mês"}
          </Label>
        </div>
      </div>
      {shownFollow && (
        <>
          <Field
            id={id("followTitle")}
            name="followTitle"
            label="Nome do acompanhamento"
            required
            hint="Este nome aparece na lista de ações."
            className="sm:col-span-2"
          >
            <TaskTitleField
              id={id("followTitle")}
              name="followTitle"
              defaultValue={task?.title ?? (external ? event?.title : "")}
              placeholder={external ? "Acompanhamento das inscrições" : "Preparação do evento"}
            />
          </Field>
          <Field
            id={id("responsible")}
            name="responsible"
            label="Responsáveis"
            required
            className="sm:col-span-2"
            aside={
              <PendingToggle
                id={id("pending-responsible")}
                name="taskPending"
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
          <Field
            id={id("followStarts")}
            name="followStartsOn"
            label="Início do acompanhamento"
            required
            hint={`Sugerimos começar ${DEFAULT_LEAD_MONTHS} meses antes do evento.`}
          >
            <Input
              id={id("followStarts")}
              name="followStartsOn"
              type="date"
              value={followStart ?? suggestedStart}
              onChange={(e) => setFollowStart(e.target.value)}
              className="num"
              required
            />
          </Field>
          <OriginField
            id={id("origins")}
            choices={context.origins}
            value={task ? task.origins : parseOrigins(context.defaultOrigins ?? "")}
          />
          <Field
            id={id("eventDateLabel")}
            name="eventDateLabel"
            label="Data como na planilha"
            hint="Rótulo exibido no lugar da data calculada. Deixe em branco para exibir a data calculada."
            className="sm:col-span-2"
          >
            <Input
              id={id("eventDateLabel")}
              name="eventDateLabel"
              defaultValue={task?.eventDateLabel ?? ""}
              maxLength={40}
            />
          </Field>
          {(external || task?.unit === "pessoa" || courses) && (
            <Field
              id={id("person")}
              name="person"
              label="Quem vai se inscrever"
              hint={
                courses
                  ? "Selecione os adultos previstos para o curso; eles aparecem em Associados › Formação."
                  : "Selecione quem deve se inscrever. Deixe em branco para acompanhar o grupo em uma única linha."
              }
              className="sm:col-span-2"
            >
              <input type="hidden" name="personField" value="on" />
              <MultiPicker
                id={id("person")}
                name="person"
                options={adults.filter((a) => a.active).map((a) => adultOption(a))}
                defaultValue={task?.people.map((p) => p.associateId) ?? []}
                placeholder="Buscar pessoa…"
              />
            </Field>
          )}
        </>
      )}

      <div className="sm:col-span-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setMore((v) => !v)} aria-expanded={more}>
          {more ? <IconChevronDown aria-hidden /> : <IconChevronRight aria-hidden />}
          Mais opções
        </Button>
      </div>
      {more && (
        <>
          <Field
            id={id("time")}
            name="timeText"
            label="Horário"
            aside={
              <PendingToggle
                id={id("pending-time")}
                field="horario"
                label="Horário"
                defaultChecked={pending("horario")}
              />
            }
          >
            <Input
              id={id("time")}
              name="timeText"
              defaultValue={event?.timeText ?? ""}
              maxLength={40}
              placeholder="Ex.: 9h–12h"
            />
          </Field>
          <Field
            id={id("location")}
            name="location"
            label="Local"
            aside={
              <PendingToggle
                id={id("pending-location")}
                field="local"
                label="Local"
                defaultChecked={pending("local")}
              />
            }
          >
            <Input id={id("location")} name="location" defaultValue={event?.location ?? ""} maxLength={120} />
          </Field>
          <ColorSwatches
            legend="Cor no Calendário"
            className="sm:col-span-2"
            value={color}
            onChange={setColor}
            colors={EVENT_COLORS}
            automatic={{ label: "Do responsável", fill: automaticFill }}
          />
          <CheckList
            name="section"
            legend="Seções"
            className="sm:col-span-2"
            options={sections.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))}
            defaultValue={event?.sectionIds ?? []}
          />
          {alternatives.length === 0 && <EventParts idPrefix={id("part")} parts={parts} onChange={setParts} />}
          <Field id={id("link")} name="link" label="Link (inscrição, site)" className="sm:col-span-2">
            <Input id={id("link")} name="link" type="url" defaultValue={event?.link ?? ""} maxLength={500} />
          </Field>
          {!(external || event?.registrationUntil) && (
            <Field id={id("registration2")} name="registrationUntil" label="Inscrições até">
              <Input id={id("registration2")} name="registrationUntil" type="date" className="num" />
            </Field>
          )}
          <Field id={id("notes")} name="notes" label="Observação" className="sm:col-span-2">
            <Textarea id={id("notes")} name="notes" defaultValue={event?.notes ?? ""} rows={2} maxLength={2000} />
          </Field>
        </>
      )}
      <input type="hidden" name="color" value={color} />
      {!more && (
        <>
          {event?.sectionIds.map((s) => (
            <input key={s} type="hidden" name="section" value={s} />
          ))}
          {event?.timeText && <input type="hidden" name="timeText" value={event.timeText} />}
          {event?.location && <input type="hidden" name="location" value={event.location} />}
          {event?.link && <input type="hidden" name="link" value={event.link} />}
          {event?.notes && <input type="hidden" name="notes" value={event.notes} />}
          {parts.map((p) => (
            <Fragment key={p.key}>
              <input type="hidden" name="partMode" value={p.mode} />
              <input type="hidden" name="partStartsOn" value={p.startsOn} />
              <input type="hidden" name="partEndsOn" value={p.endsOn} />
              <input type="hidden" name="partLocation" value={p.location} />
            </Fragment>
          ))}
          {event?.pendingFields
            .filter((f) => f !== "data" && f !== "tema")
            .map((f) => (
              <input key={f} type="hidden" name="pending" value={f} />
            ))}
        </>
      )}
    </>
  );
}

type AltDate = { key: string; startsOn: string; endsOn: string };

/**
 * Datas alternativas do evento (como o Doc 04: "17 ou 24.4"): mesmo órgão, responsáveis e preparação, só a data em
 * aberto. Enquanto houver alguma, a data fica a definir. "Ficar com esta" passa a alternativa para a data do evento e
 * apaga as outras (vale ao salvar).
 */
function AlternativeDates({
  idPrefix,
  dates,
  onChange,
  onKeep,
}: {
  idPrefix: string;
  dates: AltDate[];
  onChange: (dates: AltDate[]) => void;
  onKeep: (date: AltDate) => void;
}) {
  const update = (key: string, changes: Partial<AltDate>) =>
    onChange(dates.map((d) => (d.key === key ? { ...d, ...changes } : d)));
  return (
    <div className="grid gap-1.5 sm:col-span-2" data-field="altStartsOn">
      {dates.length > 0 && (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-x-2">
            <Label htmlFor={`${idPrefix}-${dates[0].key}-start`}>Data alternativa (ou início)</Label>
            <Label htmlFor={`${idPrefix}-${dates[0].key}-end`}>Fim</Label>
            {/* reserva a largura dos botões da linha */}
            <span aria-hidden className="invisible flex h-0 items-center gap-1 overflow-hidden">
              <span className="px-2.5 text-sm">Ficar com esta</span>
              <span className="size-6" />
            </span>
          </div>
          <ul className="m-0 grid list-none gap-2 p-0">
            {dates.map((d, index) => (
              <li
                key={d.key}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2"
                data-issue-row=""
              >
                <label htmlFor={`${idPrefix}-${d.key}-start`} className="sr-only">
                  Data alternativa {index + 1}
                </label>
                <Input
                  id={`${idPrefix}-${d.key}-start`}
                  name="altStartsOn"
                  type="date"
                  value={d.startsOn}
                  onChange={(e) => update(d.key, { startsOn: e.target.value })}
                  className="num"
                  required
                />
                <label htmlFor={`${idPrefix}-${d.key}-end`} className="sr-only">
                  Fim da data alternativa {index + 1}
                </label>
                <Input
                  id={`${idPrefix}-${d.key}-end`}
                  name="altEndsOn"
                  type="date"
                  value={d.endsOn}
                  onChange={(e) => update(d.key, { endsOn: e.target.value })}
                  className="num"
                />
                <span className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!d.startsOn}
                    onClick={() => onKeep(d)}
                    title="Esta passa a ser a data do evento; as alternativas somem ao salvar"
                  >
                    Ficar com esta
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remover data alternativa ${index + 1}`}
                    onClick={() => onChange(dates.filter((x) => x.key !== d.key))}
                  >
                    <IconX aria-hidden />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {dates.length < 5 && (
        <div className="grid justify-items-start gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([...dates, { key: crypto.randomUUID(), startsOn: "", endsOn: "" }])}
          >
            <IconCalendarPlus data-icon="inline-start" /> Data alternativa
          </Button>
          <p className="m-0 text-xs text-muted-foreground">
            Para datas distintas (17 ou 24.4). Só a semana definida? Informe o período em Data e Fim e marque “a
            definir”.
          </p>
        </div>
      )}
    </div>
  );
}

type PartDraft = { key: string; mode: PartMode; startsOn: string; endsOn: string; location: string };

const PART_OPTIONS = PART_MODES.map((m) => ({ value: m, label: PART_MODE_LABELS[m] }));

/**
 * Partes EAD / Presencial do evento (um curso com EAD e encontro presencial, em qualquer ordem). Cada parte tem bloco
 * próprio no Calendário; a data do evento passa a ir do início da primeira ao fim da última.
 */
function EventParts({
  idPrefix,
  parts,
  onChange,
}: {
  idPrefix: string;
  parts: PartDraft[];
  onChange: (parts: PartDraft[]) => void;
}) {
  const update = (key: string, changes: Partial<PartDraft>) =>
    onChange(parts.map((p) => (p.key === key ? { ...p, ...changes } : p)));
  const cols = "grid grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] gap-2";
  return (
    <fieldset className="m-0 grid min-w-0 gap-1.5 border-0 p-0 sm:col-span-2">
      <legend className="mb-1.5 p-0 text-sm font-medium">Partes (EAD / Presencial)</legend>
      {parts.length > 0 && (
        <div className="grid gap-2 overflow-x-auto">
          <div className={cn(cols, "min-w-[34rem] items-end")}>
            <Label htmlFor={`${idPrefix}-${parts[0].key}-mode`}>Modalidade</Label>
            <Label htmlFor={`${idPrefix}-${parts[0].key}-start`}>Início</Label>
            <Label htmlFor={`${idPrefix}-${parts[0].key}-end`}>Fim</Label>
            <Label htmlFor={`${idPrefix}-${parts[0].key}-location`}>Local</Label>
            <span className="size-6" aria-hidden />
          </div>
          <ul className="m-0 grid min-w-[34rem] list-none gap-2 p-0">
            {parts.map((p, index) => (
              <li key={p.key} className={cn(cols, "items-center")} data-issue-row="">
                <input type="hidden" name="partMode" value={p.mode} />
                {index > 0 && (
                  <label htmlFor={`${idPrefix}-${p.key}-mode`} className="sr-only">
                    Modalidade da parte {index + 1}
                  </label>
                )}
                <OptionSelect
                  id={`${idPrefix}-${p.key}-mode`}
                  value={p.mode}
                  options={PART_OPTIONS}
                  onValueChange={(value) => update(p.key, { mode: value as PartMode })}
                />
                {index > 0 && (
                  <label htmlFor={`${idPrefix}-${p.key}-start`} className="sr-only">
                    Início da parte {index + 1}
                  </label>
                )}
                <Input
                  id={`${idPrefix}-${p.key}-start`}
                  name="partStartsOn"
                  type="date"
                  value={p.startsOn}
                  onChange={(e) => update(p.key, { startsOn: e.target.value })}
                  className="num"
                  required
                />
                {index > 0 && (
                  <label htmlFor={`${idPrefix}-${p.key}-end`} className="sr-only">
                    Fim da parte {index + 1}
                  </label>
                )}
                <Input
                  id={`${idPrefix}-${p.key}-end`}
                  name="partEndsOn"
                  type="date"
                  value={p.endsOn}
                  onChange={(e) => update(p.key, { endsOn: e.target.value })}
                  className="num"
                />
                {index > 0 && (
                  <label htmlFor={`${idPrefix}-${p.key}-location`} className="sr-only">
                    Local da parte {index + 1}
                  </label>
                )}
                <Input
                  id={`${idPrefix}-${p.key}-location`}
                  name="partLocation"
                  value={p.location}
                  onChange={(e) => update(p.key, { location: e.target.value })}
                  maxLength={120}
                  placeholder={p.mode === "ead" ? "Ex.: Moodle" : "Ex.: Novo Hamburgo"}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remover parte ${index + 1}`}
                  onClick={() => onChange(parts.filter((x) => x.key !== p.key))}
                >
                  <IconX aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {parts.length < 6 && (
        <div className="grid justify-items-start gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange([
                ...parts,
                {
                  key: crypto.randomUUID(),
                  mode: parts.some((p) => p.mode === "ead") ? "presencial" : "ead",
                  startsOn: "",
                  endsOn: "",
                  location: "",
                },
              ])
            }
          >
            <IconCalendarPlus data-icon="inline-start" /> Parte
          </Button>
          <p className="m-0 text-xs text-muted-foreground">
            Cursos com EAD e presencial, em qualquer ordem. Cada parte tem seu bloco no Calendário.
          </p>
        </div>
      )}
    </fieldset>
  );
}

const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Supersábado do mês na data do evento. O supersábado é do mês (Configurações › Plano do ano, um por mês); um evento do
 * grupo que começa nesse sábado é "do supersábado". Aqui quem planeja liga ou troca o do mês pela data do evento; os outros
 * só veem. Some quando a data não é um sábado.
 */
function SuperSaturdayField({
  id,
  day,
  months,
  canEdit,
}: {
  id: string;
  day: string;
  months: Record<string, string>;
  canEdit: boolean;
}) {
  const month = day ? monthOf(day) : "";
  const current = month ? (months[month] ?? null) : null;
  const isCurrent = current === day;
  const [checked, setChecked] = useState(isCurrent);
  // a data mudou: a marca volta a refletir o mês da nova data
  const [seenDay, setSeenDay] = useState(day);
  if (seenDay !== day) {
    setSeenDay(day);
    setChecked(isCurrent);
  }
  if (!day || weekday(day) !== 6) return null;
  const name = monthName(month).toLowerCase();
  if (!canEdit) {
    if (!isCurrent) return null;
    return (
      <p className="m-0 flex items-center gap-1.5 text-sm sm:col-span-2">
        <IconStarFilled aria-hidden className="size-4 text-muted-foreground" />
        Supersábado de {name}
        <span className="text-xs text-muted-foreground">(definido no Plano do ano)</span>
      </p>
    );
  }
  const hint = checked
    ? current && !isCurrent
      ? `Troca o supersábado de ${name}: hoje é ${dayMonth(current)}.`
      : "Fica em destaque no Calendário. É o mesmo supersábado do Plano do ano."
    : isCurrent
      ? `${dayMonth(day)} deixa de ser o supersábado de ${name}.`
      : current
        ? `O supersábado de ${name} é ${dayMonth(current)}.`
        : `${name.charAt(0).toUpperCase() + name.slice(1)} ainda não tem supersábado.`;
  return (
    <div className="grid gap-0.5 sm:col-span-2">
      <input type="hidden" name="superSaturday" value={checked ? "on" : "off"} />
      <div className="flex items-center gap-1.5">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(v) => setChecked(v === true)}
          aria-describedby={`${id}-hint`}
        />
        <Label htmlFor={id} className="font-normal">
          Supersábado de {name}
        </Label>
      </div>
      <p id={`${id}-hint`} className="m-0 pl-6 text-xs text-muted-foreground">
        {hint}
      </p>
    </div>
  );
}
