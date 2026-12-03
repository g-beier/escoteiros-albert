"use client";

import { Fragment, useActionState, useEffect, useState } from "react";
import { IconExternalLink, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { deleteEvent } from "@/app/(acoes)/acoes/actions";
import { EventDialog } from "@/components/tasks/event-dialog";
import { NewDialog } from "@/components/tasks/new-task-button";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { daysBetween, shortRange } from "@/lib/tasks/dates";
import { eventDatesLabel } from "@/lib/tasks/labels";
import {
  PART_MODE_LABELS,
  PART_MODE_SHORT,
  PENDING_FIELD_LABELS,
  type EventRow,
  type Organizer,
  type TaskRow,
  EVENT_OUTCOME_LABELS,
} from "@/lib/tasks/model";

/** `past`: já passou (tachado; datas comemorativas nunca). */
export type EventLine = EventRow & { taskCount: number; canEdit: boolean; past: boolean; task: TaskRow | null };

/** Eventos do plano com órgão, local, prazo de inscrição e quantas ações os acompanham; editar, apagar e acompanhar. */
export function EventsTable({
  events,
  context,
  organizers,
  canCreate,
  showRegistration,
}: {
  events: EventLine[];
  context: TaskFormContext;
  organizers: Organizer[];
  canCreate: boolean;
  showRegistration: boolean;
}) {
  const [editing, setEditing] = useState<{ event: EventLine; follow: boolean } | null>(null);
  const [creating, setCreating] = useState(false);
  const [state, action, pending] = useActionState(deleteEvent, {});
  // "Ver evento" (linha do tempo, detalhe da ação) chega com #evento-<id>: destaca e leva até a linha. :target sozinho
  // não basta, porque a navegação do Next não o atualiza.
  useEffect(() => {
    const row = window.location.hash.startsWith("#evento-")
      ? document.getElementById(window.location.hash.slice(1))
      : null;
    if (!row) return;
    row.dataset.focused = "true";
    row.scrollIntoView({ block: "center" });
  }, []);
  useActionToast(state);
  const { plan, today } = context;
  return (
    <>
      {canCreate && (
        <div className="mb-3 flex justify-end">
          <Button size="lg" onClick={() => setCreating(true)}>
            <IconPlus data-icon="inline-start" aria-hidden /> Novo
          </Button>
        </div>
      )}
      {events.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Nenhum evento cadastrado neste plano.</p>
      ) : (
        <div className="overflow-x-auto surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-32">Data</TableHead>
                <TableHead>Evento</TableHead>
                <TableHead className="w-36">Órgão</TableHead>
                {showRegistration && <TableHead className="w-40">Inscrições até</TableHead>}
                <TableHead className="w-28 text-center">Ações</TableHead>
                <TableHead className="w-36">
                  <span className="sr-only">Opções</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => {
                const days = e.registrationUntil ? daysBetween(today, e.registrationUntil) : null;
                const toDefine = new Set(e.pendingFields);
                // horário, local e tema: o que está a definir fica em vermelho (vazio: "local a definir")
                const details = (
                  [
                    ["horario", e.timeText],
                    ["local", e.location],
                    ["tema", e.theme],
                  ] as const
                )
                  .map(([field, value]) => ({
                    field,
                    pending: toDefine.has(field),
                    text: value || (toDefine.has(field) ? `${PENDING_FIELD_LABELS[field]} a definir` : ""),
                  }))
                  .filter((d) => d.text);
                return (
                  <TableRow
                    key={e.id}
                    id={`evento-${e.id}`}
                    className={cn(
                      "scroll-mt-24 data-[focused=true]:bg-primary/10 data-[focused=true]:outline-2 data-[focused=true]:-outline-offset-2 data-[focused=true]:outline-primary",
                      e.past && "text-muted-foreground [&_td:not(:last-child)]:line-through",
                    )}
                  >
                    <TableCell
                      className={cn("num font-medium", toDefine.has("data") && "font-semibold text-destructive")}
                      title={toDefine.has("data") ? "Data a definir" : undefined}
                    >
                      {e.parts.length > 0
                        ? e.parts.map((part) => (
                            <span key={`${part.mode}-${part.startsOn}`} className="block whitespace-nowrap">
                              {PART_MODE_SHORT[part.mode]} {shortRange(part.startsOn, part.endsOn, plan.year)}
                            </span>
                          ))
                        : eventDatesLabel(e, plan.year)}
                      {toDefine.has("data") && <span className="sr-only"> (data a definir)</span>}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{e.title}</span>
                        {e.short && e.short !== e.title && (
                          <span className="text-xs text-muted-foreground">{e.short}</span>
                        )}
                        {e.highlight && <Badge variant="info">Supersábado</Badge>}
                        {e.attendance && <Badge variant="muted">Presença</Badge>}
                        {e.outcome && (
                          <Badge variant={e.outcome === "cancelado" ? "destructive" : "muted"}>
                            {EVENT_OUTCOME_LABELS[e.outcome]}
                          </Badge>
                        )}
                        {e.toReview && <Badge variant="caution">Para revisar</Badge>}
                        {e.link && (
                          <a
                            href={e.link}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary"
                            aria-label={`Link de ${e.title}`}
                          >
                            <IconExternalLink className="size-4" aria-hidden />
                          </a>
                        )}
                      </div>
                      {e.parts.some((part) => part.location) && (
                        <div className="text-xs text-muted-foreground">
                          {e.parts
                            .filter((part) => part.location)
                            .map((part) => `${PART_MODE_LABELS[part.mode]}: ${part.location}`)
                            .join(" · ")}
                        </div>
                      )}
                      {details.length > 0 && (
                        <div className="text-xs text-muted-foreground">
                          {details.map((d, i) => (
                            <Fragment key={d.field}>
                              {i > 0 && " · "}
                              <span
                                className={cn(d.pending && "font-semibold text-destructive")}
                                title={d.pending ? `${PENDING_FIELD_LABELS[d.field]} a definir` : undefined}
                              >
                                {d.text}
                              </span>
                            </Fragment>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>{e.organizerName}</TableCell>
                    {showRegistration && (
                      <TableCell className="num">
                        {e.registrationUntil ? (
                          <span className="flex items-center gap-2">
                            {shortRange(e.registrationUntil, null, plan.year)}
                            {days !== null && days >= 0 && days <= 15 && (
                              <Badge variant={days <= 3 ? "destructive" : "caution"}>
                                {days === 0 ? "hoje" : `${days} d`}
                              </Badge>
                            )}
                            {days !== null && days < 0 && <Badge variant="muted">encerradas</Badge>}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    )}
                    <TableCell className="text-center">
                      {e.taskCount > 0 ? (
                        <span className="num">{e.taskCount}</span>
                      ) : canCreate ? (
                        <Button variant="ghost" size="sm" onClick={() => setEditing({ event: e, follow: true })}>
                          Acompanhar
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {e.canEdit && (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => setEditing({ event: e, follow: false })}
                            aria-label={`Editar ${e.title}`}
                          >
                            <IconPencil aria-hidden />
                          </Button>
                          <form
                            action={action}
                            onSubmit={(ev) => {
                              const extra = e.taskCount ? ` e a ação vinculada, com todo o acompanhamento` : "";
                              if (!confirm(`Excluir o evento “${e.title}”${extra}?`)) ev.preventDefault();
                            }}
                          >
                            <input type="hidden" name="eventId" value={e.id} />
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              type="submit"
                              disabled={pending}
                              aria-label={`Excluir evento: ${e.title}`}
                            >
                              <IconTrash aria-hidden />
                            </Button>
                          </form>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {creating && (
        <NewDialog
          open
          onOpenChange={(open) => !open && setCreating(false)}
          context={{ ...context, organizers }}
          defaultKind="evento"
        />
      )}
      {editing && (
        <EventDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          context={context}
          organizers={organizers}
          event={editing.event}
          task={editing.event.task ?? undefined}
          startFollowing={editing.follow}
        />
      )}
    </>
  );
}
