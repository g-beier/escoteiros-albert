"use client";

import { Fragment, useEffect, useState } from "react";
import { IconExternalLink } from "@tabler/icons-react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Badge } from "@geas/ui/components/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@geas/ui/components/dialog";
import { Link } from "@geas/ui/components/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { DeleteEventDialog, type EventDeletionAction } from "@/components/tasks/delete-event-dialog";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { NewDialog } from "@/components/tasks/new-task-button";
import { useDeleteTask } from "@/components/tasks/task-card";
import { EventDialog } from "@/components/tasks/event-dialog";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { daysBetween, shortRange } from "@/lib/tasks/dates";
import { eventDatesLabel, eventThemeLabel, responsiblesLabel } from "@/lib/tasks/labels";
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
export type EventLine = EventRow & {
  canEdit: boolean;
  canDeleteTracking: boolean;
  past: boolean;
  task: TaskRow | null;
  linkedActions: EventDeletionAction[];
};

/** Eventos do plano com órgão, local, prazo de inscrição e quantas ações os acompanham; editar, apagar e acompanhar. */
export function EventsTable({
  events,
  context,
  organizers,
  canCreate,
  showRegistration,
  filtered,
}: {
  events: EventLine[];
  context: TaskFormContext;
  organizers: Organizer[];
  canCreate: boolean;
  showRegistration: boolean;
  filtered: boolean;
}) {
  const [editing, setEditing] = useState<{ event: EventLine; follow: boolean } | null>(null);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  const { onDelete: removeTracking, removing } = useDeleteTask();
  const [deletingId, setDeletingId] = useState<string | null>(null);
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
  const { plan, today } = context;
  const viewing = events.find((event) => event.id === viewingId);

  const deleting = events.find((event) => event.id === deletingId);

  return (
    <>
      {events.length === 0 ? (
        <div className="surface">
          <EmptyState
            title={filtered ? "Nenhum evento com esses filtros." : "Nenhum evento cadastrado neste plano."}
            description={
              filtered
                ? "Tente outro nome, órgão ou período, ou limpe os filtros."
                : canCreate
                  ? "Use “Novo” no alto da página para cadastrar o primeiro."
                  : undefined
            }
          />
        </div>
      ) : (
        <div className="overflow-x-auto surface">
          <Table className="min-w-4xl">
            <TableHeader>
              <TableRow>
                <TableHead className="w-32">Data</TableHead>
                <TableHead>Evento</TableHead>
                <TableHead className="w-44">Local</TableHead>
                <TableHead className="w-44">Responsável</TableHead>
                <TableHead className="w-36">Órgão</TableHead>
                {showRegistration && <TableHead className="w-40">Inscrições até</TableHead>}
                <TableHead className="w-10">
                  <span className="sr-only">Opções</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => {
                const days = e.registrationUntil ? daysBetween(today, e.registrationUntil) : null;
                const toDefine = new Set(e.pendingFields);
                // a definir = só texto vermelho: o valor provisório em vermelho, ou "horário a definir" quando vazio
                const details = (
                  [
                    ["horario", e.timeText],
                    ["tema", e.theme],
                  ] as const
                )
                  .map(([field, value]) => ({
                    field,
                    pending: toDefine.has(field),
                    text: value || (toDefine.has(field) ? `${PENDING_FIELD_LABELS[field]} a definir` : ""),
                  }))
                  .filter((d) => d.text);
                const locations = e.parts.length
                  ? e.parts
                      .filter((part) => part.location)
                      .map((part) => `${PART_MODE_LABELS[part.mode]}: ${part.location}`)
                  : e.location
                    ? [e.location]
                    : [];
                // o responsável a definir é da ação que acompanha o evento (não há coluna Responsável aqui)
                const responsiblePending = Boolean(e.task?.pendingFields.includes("responsavel"));
                const groups: RowActionGroups = [
                  [
                    { label: "Ver ações", onSelect: () => setViewingId(e.id) },
                    canCreate && { label: "Criar ação vinculada…", onSelect: () => setCreating(e.id) },
                    e.canEdit &&
                      !e.task && {
                        label: "Iniciar acompanhamento…",
                        onSelect: () => setEditing({ event: e, follow: true }),
                      },
                    e.canEdit && { label: "Editar evento…", onSelect: () => setEditing({ event: e, follow: false }) },
                  ],
                  [
                    e.canDeleteTracking &&
                      e.task && {
                        label: "Excluir acompanhamento…",
                        destructive: true,
                        disabled: removing,
                        onSelect: () => removeTracking(e.task!),
                      },
                    e.canEdit && {
                      label: "Excluir evento…",
                      destructive: true,
                      onSelect: () => setDeletingId(e.id),
                    },
                  ],
                ];
                return (
                  <RowContextMenu
                    key={e.id}
                    groups={groups}
                    render={
                      <TableRow
                        id={`evento-${e.id}`}
                        className={cn(
                          "scroll-mt-24 data-[focused=true]:bg-primary/10 data-[focused=true]:outline-2 data-[focused=true]:-outline-offset-2 data-[focused=true]:outline-primary",
                          e.past && "text-muted-foreground",
                        )}
                      />
                    }
                  >
                    <TableCell
                      className={cn(
                        "num font-medium",
                        e.past && "line-through",
                        toDefine.has("data") && "font-semibold text-destructive",
                      )}
                      title={toDefine.has("data") ? "Data a definir" : undefined}
                    >
                      {e.parts.length > 0
                        ? e.parts.map((part) => (
                            <span key={`${part.mode}-${part.startsOn}`} className="block whitespace-nowrap">
                              {PART_MODE_SHORT[part.mode]} {shortRange(part.startsOn, part.endsOn, plan.year)}
                            </span>
                          ))
                        : eventDatesLabel(e, plan.year)}
                      {toDefine.has("data") && <ToDefine />}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium" data-copy>
                          {e.title}
                        </span>
                        {e.short && e.short !== e.title && (
                          <span className="text-xs text-muted-foreground">{e.short}</span>
                        )}
                        {e.superSaturday && <Badge variant="info">Supersábado</Badge>}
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
                      {details.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                          {details.map((d, i) => (
                            <Fragment key={d.field}>
                              {i > 0 && <span aria-hidden>·</span>}
                              <span
                                className={cn(d.pending && "font-medium text-destructive")}
                                title={d.pending ? `${PENDING_FIELD_LABELS[d.field]} a definir` : undefined}
                              >
                                {d.text}
                                {d.pending && d.text !== `${PENDING_FIELD_LABELS[d.field]} a definir` && <ToDefine />}
                              </span>
                            </Fragment>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-normal">
                      {locations.map((text) => (
                        <span
                          key={text}
                          className={cn("block", toDefine.has("local") && "font-medium text-destructive")}
                          title={toDefine.has("local") ? "Local a definir" : undefined}
                        >
                          {text}
                        </span>
                      ))}
                      {toDefine.has("local") ? (
                        <ToDefine visible={!locations.length} />
                      ) : (
                        !locations.length && <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs whitespace-normal">
                      {e.task?.responsibles.length ? (
                        <span
                          className={cn("block", responsiblePending && "font-medium text-destructive")}
                          title={responsiblePending ? "Responsável a definir" : undefined}
                        >
                          {responsiblesLabel(e.task.responsibles)}
                        </span>
                      ) : (
                        !responsiblePending && (
                          <span className="text-muted-foreground" title="Evento sem ação de acompanhamento">
                            —
                          </span>
                        )
                      )}
                      {responsiblePending && <ToDefine visible={!e.task?.responsibles.length} />}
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
                    <TableCell className="px-1 text-right">
                      <RowActionsButton groups={groups} label={`Mais ações de ${e.title}`} />
                    </TableCell>
                  </RowContextMenu>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {deleting && (
        <DeleteEventDialog
          key={deleting.id}
          event={deleting}
          actions={
            deleting.task
              ? [
                  { id: deleting.task.id, title: deleting.task.title, canDelete: deleting.canDeleteTracking },
                  ...deleting.linkedActions,
                ]
              : deleting.linkedActions
          }
          onClose={() => setDeletingId(null)}
        />
      )}
      {viewing && (
        <Dialog open onOpenChange={(open) => !open && setViewingId(null)} confirmDiscard={false}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Ações de {viewing.title}</DialogTitle>
              <DialogDescription>
                {[eventThemeLabel(viewing.theme, viewing.pendingFields), eventDatesLabel(viewing, plan.year)]
                  .filter(Boolean)
                  .join(" · ")}
              </DialogDescription>
            </DialogHeader>
            {viewing.task && (
              <section className="grid gap-1.5">
                <h3 className="m-0 text-sm font-semibold">Acompanhamento</h3>
                <Link href={`/acoes/${viewing.task.id}`} className="w-fit text-primary hover:underline">
                  {viewing.external ? "Acompanhar inscrições" : "Acompanhar preparação"}
                </Link>
              </section>
            )}
            {viewing.linkedActions.length > 0 && (
              <section className="grid gap-1.5">
                <h3 className="m-0 text-sm font-semibold">Ações vinculadas</h3>
                <ul className="m-0 grid list-none gap-1.5 p-0">
                  {viewing.linkedActions.map((task) => (
                    <li key={task.id}>
                      <Link href={`/acoes/${task.id}`} className="text-primary hover:underline">
                        {task.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!viewing.task && !viewing.linkedActions.length && (
              <p className="m-0 text-muted-foreground">Este evento ainda não tem ações vinculadas.</p>
            )}
          </DialogContent>
        </Dialog>
      )}
      {creating && (
        <NewDialog
          open
          onOpenChange={(open) => !open && setCreating(null)}
          context={context}
          linkedEventId={creating}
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

/** Selo "a definir" do campo pendente (como o texto vermelho do Doc 04), dentro da própria célula. */
/**
 * "A definir" compacto: só texto vermelho. Com valor provisório (já em vermelho), fica só para o leitor de tela;
 * sem valor, `visible` mostra "a definir" no lugar.
 */
function ToDefine({ visible = false }: { visible?: boolean }) {
  return visible ? (
    <span className="font-medium text-destructive">a definir</span>
  ) : (
    <span className="sr-only"> (a definir)</span>
  );
}
