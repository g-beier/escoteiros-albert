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
import type { EventRow, Organizer } from "@/lib/tasks/model";

type Follow = "" | "preparacao" | "inscricao" | "evento";
const FOLLOW_OPTIONS: { value: Follow; label: string }[] = [
  { value: "preparacao", label: "Preparação (barra até o evento)" },
  { value: "inscricao", label: "Inscrições (teremos inscritos)" },
  { value: "evento", label: "O próprio evento, mês a mês" },
];

/**
 * Cadastro e edição de um evento (do grupo ou de outro órgão). No cadastro, já cria a ação que o acompanha (preparação,
 * inscrições ou o próprio evento), com responsáveis e origem, para o evento aparecer na página do mês.
 */
export function EventDialog({
  open,
  onOpenChange,
  context,
  organizers,
  event,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  context: TaskFormContext;
  organizers: Organizer[];
  event?: EventRow;
}) {
  const { plan, areas, adults, sections } = context;
  const [organizerId, setOrganizerId] = useState(event?.organizerId ?? organizers[0]?.id ?? "");
  const organizer = organizers.find((o) => o.id === organizerId);
  const external = organizer?.external ?? false;
  const [startsOn, setStartsOn] = useState(event?.startsOn ?? "");
  // antecedência do órgão (2 meses nos do grupo, 4 nos de fora): sugestão para o início do acompanhamento
  const [followStart, setFollowStart] = useState<string | null>(null);
  const suggestedStart = startsOn ? `${addMonths(monthOf(startsOn), -(organizer?.leadMonths ?? 2))}` : "";
  const [follow, setFollow] = useState<Follow>(event ? "" : "preparacao");
  const [followTouched, setFollowTouched] = useState(false);
  // de fora (regionais, cursos): só acompanha quando há inscritos, por isso o padrão é nenhuma ação
  const shownFollow: Follow = event ? "" : followTouched ? follow : external ? "" : "preparacao";
  const [more, setMore] = useState(false);
  const [highlight, setHighlight] = useState(event?.highlight ?? false);
  const [attendance, setAttendance] = useState(event?.attendance ?? false);
  const id = (name: string) => `event-${event?.id ?? "new"}-${name}`;

  return (
    <ActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={event ? "Editar evento" : "Novo evento"}
      description={
        event
          ? undefined
          : "Do grupo ou de outro órgão (Distrito, Região, cursos). A ação que o acompanha já sai junto."
      }
      action={saveEvent}
      submitLabel={event ? "Salvar" : "Cadastrar"}
      hidden={{
        eventId: event?.id ?? "",
        planId: plan.id,
        organizerId,
        follow: shownFollow,
        highlight: highlight ? "on" : "",
        attendance: attendance ? "on" : "",
      }}
    >
      <Field id={id("organizer")} name="organizerId" label="Órgão">
        <OptionSelect
          id={id("organizer")}
          value={organizerId}
          onValueChange={setOrganizerId}
          options={organizers.map((o) => ({ value: o.id, label: o.name, detail: o.external ? "externo" : undefined }))}
        />
      </Field>
      <Field id={id("short")} name="short" label="Nome curto" hint="Na linha do tempo e nos PDFs (CDE, AGG).">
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

      {!event && (
        <>
          <Field
            id={id("follow")}
            name="follow"
            label="Acompanhar com"
            className={external ? undefined : "sm:col-span-2"}
          >
            <OptionSelect
              id={id("follow")}
              value={shownFollow}
              onValueChange={(value) => {
                setFollow(value as Follow);
                setFollowTouched(true);
              }}
              options={FOLLOW_OPTIONS}
              emptyLabel={external ? "Nenhuma (sem inscritos)" : "Nenhuma ação"}
            />
          </Field>
          {shownFollow && (
            <>
              <Field id={id("responsible")} name="responsible" label="Responsáveis" className="sm:col-span-2">
                <MultiPicker
                  id={id("responsible")}
                  name="responsible"
                  options={responsibleOptions(areas, adults)}
                  placeholder="Buscar área ou pessoa…"
                />
              </Field>
              <Field
                id={id("followStarts")}
                name="followStartsOn"
                label="Acompanhar a partir de"
                hint={`Sugestão: ${organizer?.leadMonths ?? 2} meses antes (antecedência do órgão).`}
              >
                <Input
                  id={id("followStarts")}
                  name="followStartsOn"
                  type="date"
                  value={followStart ?? suggestedStart}
                  onChange={(e) => setFollowStart(e.target.value)}
                  className="num"
                />
              </Field>
              {shownFollow === "inscricao" && (
                <Field
                  id={id("person")}
                  name="person"
                  label="Quem vai se inscrever"
                  hint="Uma linha por pessoa no acompanhamento; pode completar depois."
                  className="sm:col-span-2"
                >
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
                    placeholder="Buscar pessoa…"
                  />
                </Field>
              )}
              <Field
                id={id("origins")}
                name="origins"
                label="Origem"
                hint="Indicadores (059), calendário ou documento."
              >
                <Input id={id("origins")} name="origins" placeholder="Ex.: calendário" />
              </Field>
            </>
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
            legend="Seções (cor na linha do tempo)"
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
    </ActionDialog>
  );
}
