"use client";

import { useState, type ReactNode } from "react";
import { IconPlus } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { NewDialog } from "@/components/tasks/new-task-button";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { TaskEditDialog, TaskGroups, TaskRowView, useDeleteTask, type TaskCard } from "@/components/tasks/task-card";
import type { PinnedGroup } from "@/lib/tasks/monthly";
import { MONTH_BLOCKS, type TaskKind, type TaskRow } from "@/lib/tasks/model";

export type { TaskCard };

export type BoardBlock = {
  key?: string;
  label: string;
  byResponsible?: boolean;
  /** Este bloco leva `training`, no fim deste grupo de responsável. */
  pinned?: PinnedGroup;
  cards: TaskCard[];
};

/**
 * Página do mês como a planilha: blocos por tipo (ou por responsável), um cartão por ação com responsável colorido,
 * o que é, a data e a origem; embaixo, a grade do acompanhamento (períodos × grupo, seções ou pessoas) alinhada à
 * direita. Quem responde pela ação (ou marca todas) marca OK / NÃO / — e escreve a observação ali mesmo.
 */
export function MonthBoard({
  blocks,
  context,
  canCreate,
  deleteToList = false,
  defaultKind,
  plans,
  events = context.events,
  emptyMessage = "Nenhuma ação neste mês.",
  userId,
  canReview = false,
  showOpen = true,
  training,
}: {
  /** Plano de formação do mês: a última linha do grupo do DME (`BoardBlock.pinned`). */
  training?: ReactNode;
  /** Falso na própria página da ação: o menu do cartão não oferece "Abrir a ação". */
  showOpen?: boolean;
  /** Quem revisa as Ações: revisa marcas para revisar direto na caixa. */
  canReview?: boolean;
  blocks: BoardBlock[];
  context: TaskFormContext;
  canCreate: boolean;
  /** Página da própria ação: excluir volta para a última lista. */
  deleteToList?: boolean;
  defaultKind?: TaskKind;
  plans?: TaskFormContext["plan"][];
  events?: TaskFormContext["events"];
  emptyMessage?: string;
  /** Quem está logado: com ele, a marca feita sem sinal vai para a fila do aparelho. */
  userId?: string;
}) {
  const [editing, setEditing] = useState<TaskRow | null>(null);
  const [creating, setCreating] = useState<TaskKind | null>(null);
  const { onDelete, removing } = useDeleteTask(undefined, deleteToList);
  return (
    <div className="relative grid gap-6">
      {/* respiro de 12px acima da faixa grudada: cobre as linhas que passam por trás, menos o 1px da borda dela */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-3 bottom-0 z-30">
        <div className="sticky top-0 h-[11px] bg-background" />
      </div>
      {blocks.map((block) => (
        <section key={block.key ?? block.label} aria-label={block.label} className="grid gap-3">
          {/* por responsável, cada bloco já é um grupo: o nome vai na faixa do grupo, sem título de bloco */}
          {!block.byResponsible && (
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
          )}
          {block.cards.length === 0 && !block.pinned ? (
            <p className="m-0 text-sm text-muted-foreground">{emptyMessage}</p>
          ) : (
            <TaskGroups
              cards={block.cards}
              pinned={block.pinned}
              pinnedRow={training}
              renderRow={(card) => (
                <TaskRowView
                  key={card.task.id}
                  card={card}
                  userId={userId}
                  canReview={canReview}
                  showPlan={Boolean(plans && plans.length > 1)}
                  showOpen={showOpen}
                  compactClosed={showOpen}
                  onEdit={() => setEditing(card.task)}
                  onDelete={removing ? undefined : () => onDelete(card.task)}
                />
              )}
            />
          )}
        </section>
      ))}
      {editing && (
        <TaskEditDialog
          task={editing}
          context={context}
          plans={plans}
          events={events}
          onClose={() => setEditing(null)}
        />
      )}
      {creating && (
        <NewDialog open onOpenChange={(open) => !open && setCreating(null)} context={context} defaultKind={creating} />
      )}
    </div>
  );
}
