"use client";

import { useState } from "react";
import { IconPencil, IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { cn } from "@geas/ui/lib/utils";
import { EventDialog } from "@/components/tasks/event-dialog";
import { NewDialog } from "@/components/tasks/new-task-button";
import { TaskDialog, type TaskFormContext } from "@/components/tasks/task-dialog";
import type { MonthCard } from "@/lib/tasks/monthly";
import { CheckGrid } from "@/components/tasks/check-grid";
import type { TaskState } from "@/lib/tasks/periods";
import { MONTH_BLOCKS, taskPendingFields, type TaskKind, type TaskRow } from "@/lib/tasks/model";

/** Cartão da página do mês, com o que quem está logado pode fazer nele. */
export type TaskCard = MonthCard & { canMark: boolean; canEdit: boolean };

export type BoardBlock = { label: string; cards: TaskCard[] };

const STATE_BADGE: Partial<Record<TaskState, { label: string; variant: "destructive" | "caution" | "success" }>> = {
  atrasada: { label: "Atrasada", variant: "destructive" },
  sem_marca: { label: "Mês sem marca", variant: "caution" },
  feita: { label: "Feita", variant: "success" },
};

/**
 * Página do mês como a planilha: blocos por tipo (ou por responsável), um cartão por ação com responsável colorido,
 * o que é, a data e a origem; embaixo, a grade do acompanhamento (períodos × grupo, seções ou pessoas) alinhada à
 * direita. Quem responde pela ação (ou um Editor) marca OK / NÃO / — e escreve a observação ali mesmo.
 */
export function MonthBoard({
  blocks,
  context,
  canCreate,
  defaultKind,
  plans,
  events = context.events,
  emptyMessage = "Nenhuma ação neste mês.",
  userId,
  canReview = false,
}: {
  /** Editor das Ações: revisa marcas para revisar direto na caixa. */
  canReview?: boolean;
  blocks: BoardBlock[];
  context: TaskFormContext;
  canCreate: boolean;
  defaultKind?: TaskKind;
  plans?: TaskFormContext["plan"][];
  events?: TaskFormContext["events"];
  emptyMessage?: string;
  /** Quem está logado: com ele, a marca feita sem sinal vai para a fila do aparelho. */
  userId?: string;
}) {
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [creating, setCreating] = useState<TaskKind | null>(null);
  const editingEvent =
    editing?.kind === "evento" && editing.eventId ? events.find((e) => e.id === editing.eventId) : undefined;
  const editingPlan = editing && plans?.find((plan) => plan.id === editing.planId);
  const editContext = editingPlan
    ? { ...context, plan: editingPlan, events: events.filter((event) => event.planId === editingPlan.id) }
    : context;
  return (
    <div className="grid gap-6">
      {blocks.map((block) => (
        <section key={block.label} aria-label={block.label} className="grid gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="m-0 text-base font-bold tracking-wide uppercase">{block.label}</h2>
            {canCreate && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setCreating(
                    MONTH_BLOCKS.find((b) => b.label === block.label)?.kinds[0] ??
                      block.cards[0]?.task.kind ??
                      defaultKind ??
                      "evento",
                  )
                }
              >
                <IconPlus aria-hidden /> Novo
              </Button>
            )}
          </div>
          {block.cards.length === 0 ? (
            <p className="m-0 text-xs text-muted-foreground">{emptyMessage}</p>
          ) : (
            block.cards.map((card) => (
              <Card
                key={card.task.id}
                card={card}
                userId={userId}
                canReview={canReview}
                showPlan={Boolean(plans && plans.length > 1)}
                onEdit={() => setEditing(card.task)}
              />
            ))
          )}
        </section>
      ))}
      {/* o evento é a ação: a ação de um evento se edita (e um evento novo se cadastra) no diálogo do evento */}
      {editing && editingEvent && (
        <EventDialog
          open
          onOpenChange={(open) => !open && setEditing(null)}
          context={editContext}
          organizers={editContext.organizers}
          event={editingEvent}
          task={editing}
        />
      )}
      {editing && !editingEvent && (
        <TaskDialog open onOpenChange={(open) => !open && setEditing(null)} context={editContext} task={editing} />
      )}
      {creating && (
        <NewDialog open onOpenChange={(open) => !open && setCreating(null)} context={context} defaultKind={creating} />
      )}
    </div>
  );
}

function Card({
  card,
  onEdit,
  showPlan,
  userId,
  canReview,
}: {
  canReview: boolean;
  card: TaskCard;
  onEdit: () => void;
  showPlan: boolean;
  userId?: string;
}) {
  const { task } = card;
  const badge = STATE_BADGE[card.state];
  const pending = taskPendingFields(task);
  return (
    <article className="overflow-hidden surface" aria-label={task.title}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] border-b sm:grid-cols-[minmax(0,1fr)_8rem_10rem]">
        <div className="flex min-w-0 items-stretch">
          <span className="flex items-center bg-muted px-3 text-[11px] font-semibold text-muted-foreground uppercase">
            Responsável
          </span>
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
        <div className="hidden items-center justify-center bg-muted text-[11px] font-semibold text-muted-foreground uppercase sm:flex">
          Data
        </div>
        <div className="hidden items-center justify-center bg-muted text-[11px] font-semibold text-muted-foreground uppercase sm:flex">
          Origem
        </div>
      </div>
      <div className="grid grid-cols-1 border-b sm:grid-cols-[minmax(0,1fr)_8rem_10rem]">
        <div className="flex min-w-0 items-center gap-2 px-3 py-2">
          <h3 className="m-0 min-w-0 text-base font-bold text-primary italic">{task.title}</h3>
          {showPlan && <Badge variant="muted">Plano {task.planYear}</Badge>}
          {badge && <Badge variant={badge.variant}>{badge.label}</Badge>}
          {card.canEdit && (
            <Button
              variant="ghost"
              size="icon-xs"
              className="ml-auto shrink-0"
              onClick={onEdit}
              aria-label={`Editar ${task.title}`}
            >
              <IconPencil aria-hidden />
            </Button>
          )}
        </div>
        <div className="flex items-center px-3 pb-2 num text-sm font-semibold text-primary sm:justify-center sm:border-l sm:pb-0">
          <span className="sr-only sm:hidden">Data: </span>
          {/* rótulos longos ("A cada ciclo de programa") quebram em duas linhas: juntas e centralizadas */}
          <span
            className={cn("text-center leading-tight", pending.has("data") && "text-destructive")}
            title={pending.has("data") ? "Data a definir" : undefined}
          >
            {card.date || "—"}
            {pending.has("data") && <span className="sr-only"> (a definir)</span>}
          </span>
        </div>
        <div className="flex items-center px-3 pb-2 text-sm text-primary sm:justify-center sm:border-l sm:pb-0">
          <span className="sr-only sm:hidden">Origem: </span>
          {card.origin || "—"}
        </div>
      </div>
      <CheckGrid card={card} canMark={card.canMark} canReview={canReview} userId={userId} />
    </article>
  );
}
