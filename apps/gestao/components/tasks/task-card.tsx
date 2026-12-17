"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { Badge } from "@geas/ui/components/badge";
import { confirmAction } from "@geas/ui/components/confirm-dialog";
import { cn } from "@geas/ui/lib/utils";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { deleteTask } from "@/app/(acoes)/acoes/actions";
import { RowActionsButton } from "@/components/shell/row-actions";
import { CheckGrid } from "@/components/tasks/check-grid";
import { EventDialog } from "@/components/tasks/event-dialog";
import { TaskDialog, type TaskFormContext } from "@/components/tasks/task-dialog";
import type { MonthCard } from "@/lib/tasks/monthly";
import type { TaskState } from "@/lib/tasks/periods";
import { monthName } from "@/lib/tasks/dates";
import { taskEventContext } from "@/lib/tasks/labels";
import { taskPendingFields, type TaskRow } from "@/lib/tasks/model";

/** Cartão de acompanhamento com o que quem está logado pode fazer nele. */
export type TaskCard = MonthCard & { canMark: boolean; canEdit: boolean };

const LABEL = "flex shrink-0 items-center bg-muted px-3 text-xs font-semibold text-muted-foreground uppercase";

const STATE_BADGE: Partial<Record<TaskState, { label: string; variant: "destructive" | "caution" | "success" }>> = {
  atrasada: { label: "Atrasada", variant: "destructive" },
  sem_marca: { label: "Mês sem marca", variant: "caution" },
  feita: { label: "Feita", variant: "success" },
};

/**
 * Exclusão de uma ação sem sair da tela (a de um evento leva só o acompanhamento, o evento fica). `onDeleted` roda
 * quando o servidor confirma (a janela do Calendário fecha).
 */
export function useDeleteTask(onDeleted?: () => void) {
  const [result, remove, removing] = useActionState(deleteTask, {});
  useActionToast(result);
  const done = useRef(onDeleted);
  useEffect(() => {
    done.current = onDeleted;
  });
  useEffect(() => {
    if (result.success) done.current?.();
  }, [result]);
  const onDelete = async (task: TaskRow) => {
    const confirmed = await confirmAction(
      task.kind === "evento" && task.eventId
        ? {
            title: `Excluir o acompanhamento de “${task.title}”?`,
            description: "Todas as marcas vão junto. O evento continua em Eventos.",
            confirmLabel: "Excluir acompanhamento",
            destructive: true,
          }
        : {
            title: `Excluir a ação “${task.title}”?`,
            description: "Todo o acompanhamento (marcas, datas e observações) vai junto.",
            confirmLabel: "Excluir ação",
            destructive: true,
          },
    );
    if (!confirmed) return;
    const form = new FormData();
    form.set("taskId", task.id);
    startTransition(() => remove(form));
  };
  return { onDelete, removing };
}

/** Edição de uma ação: a de um evento abre o diálogo do evento (o evento é a ação). */
export function TaskEditDialog({
  task,
  context,
  plans,
  events = context.events,
  onClose,
}: {
  task: TaskRow;
  context: TaskFormContext;
  plans?: TaskFormContext["plan"][];
  events?: TaskFormContext["events"];
  onClose: () => void;
}) {
  const event = task.kind === "evento" && task.eventId ? events.find((e) => e.id === task.eventId) : undefined;
  const plan = plans?.find((p) => p.id === task.planId);
  const ctx = plan ? { ...context, plan, events: events.filter((e) => e.planId === plan.id) } : context;
  const onOpenChange = (open: boolean) => !open && onClose();
  return event ? (
    <EventDialog open onOpenChange={onOpenChange} context={ctx} organizers={ctx.organizers} event={event} task={task} />
  ) : (
    <TaskDialog open onOpenChange={onOpenChange} context={ctx} task={task} />
  );
}

/**
 * O cartão de uma ação, igual no Acompanhamento, na Lista, na página da ação e na janela do Calendário: responsável
 * colorido, o que é, a data e a origem; o menu ⋯ (editar, abrir, excluir) para quem pode editar; embaixo, a grade do
 * acompanhamento.
 */
export function TaskCardView({
  card,
  onEdit,
  onDelete,
  showPlan = false,
  showOpen = true,
  userId,
  canReview,
  onSaved,
}: {
  canReview: boolean;
  card: TaskCard;
  /** Sem ele, o menu não oferece "Editar…". */
  onEdit?: () => void;
  /** Ausente enquanto uma exclusão está em andamento. */
  onDelete?: () => void;
  showPlan?: boolean;
  /** "Abrir a ação" no menu (não na própria página da ação). */
  showOpen?: boolean;
  userId?: string;
  onSaved?: () => void;
}) {
  const { task } = card;
  const followsEvent = task.kind === "evento" && Boolean(task.eventId);
  const eventContext = taskEventContext(task);
  const badge = STATE_BADGE[card.state];
  const pending = taskPendingFields(task);
  const notes = task.notes?.trim();
  const menu = card.canEdit ? (
    <RowActionsButton
      label={`Mais ações de ${task.title}`}
      groups={[
        [
          onEdit && { label: followsEvent ? "Editar evento…" : "Editar…", onSelect: onEdit },
          showOpen && { label: "Abrir a ação", href: `/acoes/${task.id}` },
        ],
        [
          {
            label: followsEvent ? "Excluir acompanhamento…" : "Excluir ação…",
            destructive: true,
            disabled: !onDelete,
            onSelect: onDelete,
          },
        ],
      ]}
    />
  ) : null;
  return (
    <article className="@container overflow-hidden surface" aria-label={task.title}>
      {/* faixa de cima: quem responde, quando e de onde vem, cada um com o rótulo ao lado. Pela largura do cartão
          (container query): estreito, Data e Origem descem para uma segunda linha; largo, tudo numa linha só */}
      <div className="flex flex-col border-b @5xl:flex-row @5xl:items-stretch">
        <div className="flex min-w-0 items-stretch">
          <span className={LABEL}>Responsável</span>
          <span
            className={cn(
              "flex min-w-0 items-center px-3 py-1.5 text-sm font-bold",
              pending.has("responsavel") && "text-destructive",
            )}
            style={{ background: card.fill }}
            title={pending.has("responsavel") ? "Responsável a definir" : undefined}
          >
            <span className="truncate">{card.responsible}</span>
            {pending.has("responsavel") && <span className="sr-only"> (a definir)</span>}
          </span>
        </div>
        <div className="flex min-w-0 items-stretch border-t @5xl:ml-auto @5xl:border-t-0">
          <span className={LABEL}>Data</span>
          <span
            className={cn(
              // numa linha só, largura fixa (13rem, 16rem no cartão bem largo): Data e Origem alinhadas entre os cartões
              "flex flex-1 items-center px-3 py-1.5 num text-sm leading-tight font-semibold text-primary @5xl:w-52 @5xl:flex-none @5xl:justify-center @5xl:text-center @6xl:w-64",
              pending.has("data") && "text-destructive",
            )}
            title={pending.has("data") ? "Data a definir" : undefined}
          >
            {card.date || "—"}
            {pending.has("data") && <span className="sr-only"> (a definir)</span>}
          </span>
          <span className={LABEL}>Origem</span>
          <span className="flex flex-1 items-center px-3 py-1.5 text-sm leading-tight text-primary @5xl:w-52 @5xl:flex-none @5xl:justify-center @5xl:text-center @6xl:w-64">
            {card.origin || "—"}
          </span>
          {menu && <span className="flex shrink-0 items-center pr-1.5">{menu}</span>}
        </div>
      </div>
      {/* o que é (e a observação) à esquerda, a grade à direita; com muitas colunas, a grade desce para baixo */}
      <div className="flex flex-wrap items-start">
        <div className="min-w-0 flex-[1_1_22rem] px-3 pt-2.5 pb-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="m-0 text-base font-bold text-primary italic" data-copy>
              {task.title}
            </h3>
            {showPlan && <Badge variant="muted">Plano {task.planYear}</Badge>}
            {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
            {card.openSince && card.state === "em_dia" && (
              <Badge variant="caution" title="Não foi feita no mês marcado: continua aqui até ser feita">
                Em aberto desde {monthName(card.openSince).slice(0, 3).toLowerCase()}.
              </Badge>
            )}
          </div>
          {eventContext && <p className="m-0 text-xs text-muted-foreground">{eventContext}</p>}
          {notes && (
            <p
              className="m-0 mt-1.5 max-w-[75ch] text-sm leading-relaxed whitespace-pre-line text-foreground"
              data-copy
            >
              <span className="sr-only">Observação: </span>
              {notes}
            </p>
          )}
        </div>
        <div className="ml-auto max-w-full min-w-0">
          <CheckGrid card={card} canMark={card.canMark} canReview={canReview} userId={userId} onSaved={onSaved} />
        </div>
      </div>
    </article>
  );
}
