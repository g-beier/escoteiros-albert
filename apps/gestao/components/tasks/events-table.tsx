"use client";

import { Fragment, useEffect, useState } from "react";
import { IconExternalLink } from "@tabler/icons-react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Badge } from "@geas/ui/components/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { DuplicateEventDialog } from "@/components/tasks/duplicate-event-dialog";
import { DeleteEventDialog, type EventDeletionAction } from "@/components/tasks/delete-event-dialog";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { NewDialog } from "@/components/tasks/new-task-button";
import { useDeleteTask } from "@/components/tasks/task-card";
import { useEventCancel, useEventReview } from "@/components/tasks/task-moves";
import { EventDialog } from "@/components/tasks/event-dialog";
import { COMMENT_MARK_BUTTON, CommentMark } from "@/components/tasks/comment-mark";
import { TrackingButton, useOpenTracking } from "@/components/tasks/tracking-dialog";
import { useFocusedEvent } from "@/components/tasks/focused-event";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { daysBetween, shortRange } from "@/lib/tasks/dates";
import { eventDatesLabel, responsiblesLabel } from "@/lib/tasks/labels";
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
  canCancel: boolean;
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
  canFlag,
  canReview,
  showRegistration,
  filtered,
}: {
  events: EventLine[];
  context: TaskFormContext;
  organizers: Organizer[];
  canCreate: boolean;
  /** Sinalizar para revisar; marcar como revisado. */
  canFlag: boolean;
  canReview: boolean;
  showRegistration: boolean;
  filtered: boolean;
}) {
  const [editing, setEditing] = useState<{ event: EventLine; follow: boolean } | null>(null);
  const openTracking = useOpenTracking();
  const [creating, setCreating] = useState<string | null>(null);
  const { onDelete: removeTracking, removing } = useDeleteTask();
  const cancelling = useEventCancel();
  const reviewing = useEventReview();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<EventLine | null>(null);
  const { focusedId, clearFocus } = useFocusedEvent();
  useEffect(() => {
    if (!focusedId) return;
    document.getElementById(`evento-${focusedId}`)?.scrollIntoView({ block: "center" });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Esc num campo, menu ou janela aberta é deles
      if (event.target instanceof Element && event.target.closest("input, textarea, select")) return;
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu], [role=listbox]")) return;
      clearFocus();
    };
    // captura: decide antes de o menu ou a janela fechar com a mesma tecla
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [focusedId, clearFocus]);
  const { plan, today } = context;
  const deleting = events.find((event) => event.id === deletingId);

  return (
    <>
      {events.length === 0 ? (
        <div className="surface">
          <EmptyState
            art={filtered ? "filtered" : "start"}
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
                <TableHead className="w-14">
                  <span className="sr-only">Comentários</span>
                </TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Opções</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.map((e) => {
                const days = e.registrationUntil ? daysBetween(today, e.registrationUntil) : null;
                const toDefine = new Set(e.outcome === "cancelado" ? [] : e.pendingFields);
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
                // duas partes no mesmo local aparecem uma vez só
                const locations = e.parts.length
                  ? [
                      ...new Set(
                        e.parts
                          .filter((part) => part.location)
                          .map((part) => `${PART_MODE_LABELS[part.mode]}: ${part.location}`),
                      ),
                    ]
                  : e.location
                    ? [e.location]
                    : [];
                // o responsável a definir é da ação que acompanha o evento (não há coluna Responsável aqui)
                const responsiblePending = Boolean(e.task?.pendingFields.includes("responsavel"));
                const groups: RowActionGroups = [
                  [
                    (e.task || e.linkedActions.length > 0) && {
                      label: "Ver ações",
                      onSelect: () => openTracking({ eventId: e.id }),
                    },
                    {
                      label: "Comentários…",
                      onSelect: () => openTracking({ eventId: e.id }, null, true),
                    },
                    context.creates.some((kind) => kind !== "evento") && {
                      label: "Criar ação vinculada…",
                      onSelect: () => setCreating(e.id),
                    },
                    e.canEdit &&
                      !e.task && {
                        label: "Iniciar acompanhamento…",
                        onSelect: () => setEditing({ event: e, follow: true }),
                      },
                    e.canEdit && { label: "Editar evento…", onSelect: () => setEditing({ event: e, follow: false }) },
                    context.creates.includes("evento") && {
                      label: "Duplicar evento…",
                      onSelect: () => setDuplicating(e),
                    },
                    canFlag &&
                      !e.toReview && {
                        label: "Sinalizar para revisar",
                        disabled: reviewing.pending,
                        onSelect: () => reviewing.flag(e.id),
                      },
                    canReview &&
                      e.toReview && {
                        label: "Marcar como revisado",
                        disabled: reviewing.pending,
                        onSelect: () => reviewing.review(e.id),
                      },
                    e.canCancel &&
                      !e.outcome && {
                        label: "Cancelar evento…",
                        disabled: cancelling.pending,
                        onSelect: () => cancelling.cancel(e.id, e.title),
                      },
                    e.canCancel &&
                      e.outcome === "cancelado" && {
                        label: "Desfazer o cancelamento",
                        disabled: cancelling.pending,
                        onSelect: () => cancelling.restore(e.id),
                      },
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
                        data-focused={e.id === focusedId || undefined}
                        aria-current={e.id === focusedId || undefined}
                        className={cn(
                          // só o fundo: um contorno na linha é cortado pelos cantos arredondados do cartão
                          "scroll-mt-24 data-focused:bg-primary/10",
                          (e.past || e.outcome === "cancelado") && "text-muted-foreground",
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
                        ? e.parts.map((part, index) => (
                            <span key={index} className="block whitespace-nowrap">
                              {PART_MODE_SHORT[part.mode]} {shortRange(part.startsOn, part.endsOn, plan.year)}
                            </span>
                          ))
                        : eventDatesLabel(e, plan.year)}
                      {toDefine.has("data") && <ToDefine />}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={e.outcome === "cancelado" ? "line-through" : "font-medium"} data-copy>
                          {e.title}
                        </span>
                        {e.short && e.short !== e.title && (
                          <span className="text-xs text-muted-foreground">{e.short}</span>
                        )}
                        {e.superSaturday && <Badge variant="info">Supersábado</Badge>}
                        {e.outcome && <Badge variant="muted">{EVENT_OUTCOME_LABELS[e.outcome]}</Badge>}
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
                    <TableCell className="px-0 text-right">
                      {Boolean(e.comments) && (
                        <TrackingButton eventId={e.id} comments className={COMMENT_MARK_BUTTON}>
                          <CommentMark count={e.comments} />
                        </TrackingButton>
                      )}
                    </TableCell>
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
      {duplicating && (
        <DuplicateEventDialog
          event={duplicating}
          plan={plan}
          events={context.events}
          followed={Boolean(duplicating.task)}
          onClose={() => setDuplicating(null)}
        />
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
