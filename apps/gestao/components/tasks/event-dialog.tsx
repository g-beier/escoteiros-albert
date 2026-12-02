"use client";

import { useState } from "react";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { saveEvent } from "@/app/(acoes)/acoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { CheckList, Field, MultiPicker, responsibleOptions } from "@/components/tasks/fields";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { addMonths, monthOf } from "@/lib/tasks/dates";
import { originsInput } from "@/lib/tasks/labels";
import { DEFAULT_LEAD_MONTHS, type EventRow, type Organizer, type TaskRow } from "@/lib/tasks/model";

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
  const [organizerId, setOrganizerId] = useState(event?.organizerId ?? organizers[0]?.id ?? "");
  const organizer = organizers.find((o) => o.id === organizerId);
  const external = organizer?.external ?? false;
  const [startsOn, setStartsOn] = useState(event?.startsOn ?? "");
  // início do acompanhamento: o da ação; senão a sugestão (4 meses antes do mês do evento), editável
  const [followStart, setFollowStart] = useState<string | null>(task?.startsOn ?? null);
  const suggestedStart = startsOn ? addMonths(monthOf(startsOn), -DEFAULT_LEAD_MONTHS) : "";
  const [follow, setFollow] = useState<boolean | null>(startFollowing ? true : null);
  // com ação, sempre acompanha; sem ação, os do grupo acompanham e os de fora só quando houver inscritos
  const shownFollow = !!task || (follow ?? (!event && !external));
  const [more, setMore] = useState(false);
  const [highlight, setHighlight] = useState(event?.highlight ?? false);
  const [attendance, setAttendance] = useState(event?.attendance ?? false);
  const id = (name: string) => `event-${event?.id ?? "new"}-${name}`;

  const hidden = {
    eventId: event?.id ?? "",
    planId: plan.id,
    organizerId,
    follow: shownFollow ? "evento" : "",
    taskId: task?.id ?? "",
    highlight: highlight ? "on" : "",
    attendance: attendance ? "on" : "",
  };

  return (
    <>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Field id={id("organizer")} name="organizerId" label="Órgão">
        <OptionSelect
          id={id("organizer")}
          value={organizerId}
          onValueChange={setOrganizerId}
          options={organizers.map((o) => ({ value: o.id, label: o.name, detail: o.external ? "externo" : undefined }))}
        />
      </Field>
      <Field id={id("short")} name="short" label="Nome curto" hint="Usado no Calendário e nos PDFs. Ex.: CDE, AGG.">
        <Input id={id("short")} name="short" defaultValue={event?.short ?? ""} maxLength={24} />
      </Field>
      <Field id={id("title")} name="title" label="Nome do evento" className="sm:col-span-2">
        <Input
          id={id("title")}
          name="title"
          defaultValue={event?.title}
          maxLength={120}
          required
          placeholder="Ex.: Acampamento Geral de Grupo"
        />
      </Field>
      <Field id={id("starts")} name="startsOn" label="Data (ou início)">
        <Input
          id={id("starts")}
          name="startsOn"
          type="date"
          value={startsOn}
          onChange={(e) => setStartsOn(e.target.value)}
          className="num"
          required
        />
      </Field>
      <Field id={id("ends")} name="endsOn" label="Fim (se mais de um dia)">
        <Input id={id("ends")} name="endsOn" type="date" defaultValue={event?.endsOn ?? ""} className="num" />
      </Field>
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

      {!task && (
        <div className="flex items-center gap-1.5 sm:col-span-2">
          <Checkbox id={id("follow")} checked={shownFollow} onCheckedChange={(v) => setFollow(v === true)} />
          <Label htmlFor={id("follow")} className="font-normal">
            {external ? "Acompanhar as inscrições" : "Acompanhar a preparação mês a mês"}
          </Label>
        </div>
      )}
      {shownFollow && (
        <>
          <Field id={id("responsible")} name="responsible" label="Responsáveis" className="sm:col-span-2">
            <MultiPicker
              id={id("responsible")}
              name="responsible"
              options={responsibleOptions(areas, adults)}
              defaultValue={task?.responsibles.map((r) => (r.areaId ? `r:${r.areaId}` : `a:${r.associateId}`)) ?? []}
              placeholder="Buscar área ou pessoa…"
            />
          </Field>
          <Field
            id={id("followStarts")}
            name="followStartsOn"
            label="Início do acompanhamento"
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
          <Field id={id("origins")} name="origins" label="Origem" hint="Indicadores (059), calendário ou documento.">
            <Input
              id={id("origins")}
              name="origins"
              defaultValue={task ? originsInput(task.origins) : ""}
              placeholder="Ex.: calendário"
            />
          </Field>
          {(external || task?.unit === "pessoa") && (
            <Field
              id={id("person")}
              name="person"
              label="Quem vai se inscrever"
              hint="Selecione quem deve se inscrever. Deixe em branco para acompanhar o grupo em uma única linha."
              className="sm:col-span-2"
            >
              <input type="hidden" name="personField" value="on" />
              <MultiPicker
                id={id("person")}
                name="person"
                options={adults
                  .filter((a) => a.active)
                  .map((a) => ({
                    value: a.id,
                    label: a.nickname ?? a.name,
                    detail: a.nickname ? a.name : undefined,
                  }))}
                defaultValue={task?.people.map((p) => p.associateId) ?? []}
                placeholder="Buscar pessoa…"
              />
            </Field>
          )}
        </>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2">
        <div className="flex items-center gap-1.5">
          <Checkbox id={id("attendance")} checked={attendance} onCheckedChange={(v) => setAttendance(v === true)} />
          <Label htmlFor={id("attendance")} className="font-normal">
            Pedir previsão de presença dos adultos
          </Label>
        </div>
        {!external && (
          <div className="flex items-center gap-1.5">
            <Checkbox id={id("highlight")} checked={highlight} onCheckedChange={(v) => setHighlight(v === true)} />
            <Label htmlFor={id("highlight")} className="font-normal">
              Supersábado (destaque)
            </Label>
          </div>
        )}
      </div>

      <div className="sm:col-span-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setMore((v) => !v)} aria-expanded={more}>
          {more ? <IconChevronDown aria-hidden /> : <IconChevronRight aria-hidden />}
          Mais opções
        </Button>
      </div>
      {more && (
        <>
          <Field id={id("time")} name="timeText" label="Horário">
            <Input
              id={id("time")}
              name="timeText"
              defaultValue={event?.timeText ?? ""}
              maxLength={40}
              placeholder="Ex.: 9h–12h"
            />
          </Field>
          <Field id={id("location")} name="location" label="Local">
            <Input id={id("location")} name="location" defaultValue={event?.location ?? ""} maxLength={120} />
          </Field>
          <Field id={id("theme")} name="theme" label="Tema" className="sm:col-span-2">
            <Input id={id("theme")} name="theme" defaultValue={event?.theme ?? ""} maxLength={120} />
          </Field>
          <CheckList
            name="section"
            legend="Seções (cor no Calendário)"
            className="sm:col-span-2"
            options={sections.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))}
            defaultValue={event?.sectionIds ?? []}
          />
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
      {!more && (
        <>
          {event?.sectionIds.map((s) => (
            <input key={s} type="hidden" name="section" value={s} />
          ))}
          {event?.timeText && <input type="hidden" name="timeText" value={event.timeText} />}
          {event?.location && <input type="hidden" name="location" value={event.location} />}
          {event?.theme && <input type="hidden" name="theme" value={event.theme} />}
          {event?.link && <input type="hidden" name="link" value={event.link} />}
          {event?.notes && <input type="hidden" name="notes" value={event.notes} />}
        </>
      )}
    </>
  );
}
