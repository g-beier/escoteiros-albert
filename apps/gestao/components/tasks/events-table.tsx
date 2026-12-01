"use client";

import { useActionState, useEffect, useState } from "react";
import { IconExternalLink, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { deleteEvent } from "@/app/(acoes)/acoes/actions";
import { EventDialog } from "@/components/tasks/event-dialog";
import { TaskDialog, type TaskFormContext } from "@/components/tasks/task-dialog";
import { daysBetween, shortRange } from "@/lib/tasks/dates";
import type { EventRow, Organizer, TaskKind } from "@/lib/tasks/model";

/** `past`: já passou (tachado; datas comemorativas nunca). */
export type EventLine = EventRow & { taskCount: number; canEdit: boolean; past: boolean };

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
  const [editing, setEditing] = useState<EventRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [follow, setFollow] = useState<{ event: EventRow; kind: TaskKind } | null>(null);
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
          <Button onClick={() => setCreating(true)}>
            <IconPlus aria-hidden /> Novo evento
          </Button>
        </div>
      )}
      {events.length === 0 ? (
        <p className="py-8 text-center text-xs text-muted-foreground">Nenhum evento aqui.</p>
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
                return (
                  <TableRow
                    key={e.id}
                    id={`evento-${e.id}`}
                    className={cn(
                      "scroll-mt-24 data-[focused=true]:bg-primary/10 data-[focused=true]:outline-2 data-[focused=true]:-outline-offset-2 data-[focused=true]:outline-primary",
                      e.past && "text-muted-foreground [&_td:not(:last-child)]:line-through",
                    )}
                  >
                    <TableCell className="num font-medium">{shortRange(e.startsOn, e.endsOn, plan.year)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{e.title}</span>
                        {e.short && e.short !== e.title && (
                          <span className="text-xs text-muted-foreground">{e.short}</span>
                        )}
                        {e.highlight && <Badge variant="info">Supersábado</Badge>}
                        {e.attendance && <Badge variant="muted">Presença</Badge>}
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
                      {(e.location || e.theme || e.timeText) && (
                        <div className="text-xs text-muted-foreground">
                          {[e.timeText, e.location, e.theme].filter(Boolean).join(" · ")}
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
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setFollow({ event: e, kind: e.external ? "inscricao" : "preparacao" })}
                        >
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
                            onClick={() => setEditing(e)}
                            aria-label={`Editar ${e.title}`}
                          >
                            <IconPencil aria-hidden />
                          </Button>
                          <form
                            action={action}
                            onSubmit={(ev) => {
                              const extra = e.taskCount ? ` e as ${e.taskCount} ações que o acompanham` : "";
                              if (!confirm(`Apagar o evento “${e.title}”${extra}?`)) ev.preventDefault();
                            }}
                          >
                            <input type="hidden" name="eventId" value={e.id} />
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              type="submit"
                              disabled={pending}
                              aria-label={`Apagar ${e.title}`}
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
        <EventDialog
          open
          onOpenChange={(open) => !open && setCreating(false)}
          context={context}
          organizers={organizers}
        />
      )}
      {editing && (
        <EventDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          context={context}
          organizers={organizers}
          event={editing}
        />
      )}
      {follow && (
        <TaskDialog
          open
          onOpenChange={(open) => !open && setFollow(null)}
          context={context}
          defaultKind={follow.kind}
          defaultEventId={follow.event.id}
        />
      )}
    </>
  );
}
