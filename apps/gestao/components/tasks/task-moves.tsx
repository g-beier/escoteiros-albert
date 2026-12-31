"use client";

import { useState } from "react";
import { Textarea } from "@geas/ui/components/textarea";
import { flagEvent, moveTask, reviewItems, setEventOutcome } from "@/app/(acoes)/acoes/actions";
import { ActionDialog, ActionSuccessContext } from "@/components/shell/action-dialog";
import { useCatalogCommand } from "@/components/shell/catalog-row";
import type { RowActionGroups } from "@/components/shell/row-actions";
import { Field } from "@/components/tasks/fields";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { taskMoves } from "@/lib/tasks/access";
import { OUTCOME_NOTE_MAX, type TaskRow } from "@/lib/tasks/model";
import type { TaskState } from "@/lib/tasks/periods";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
};

/** Cancelar um evento (com confirmação) e desfazer; o menu do evento e o da ação dele usam o mesmo. */
export function useEventCancel(onDone?: () => void) {
  const [run, pending] = useCatalogCommand();
  const send = async (eventId: string, outcome: "cancelado" | "") => {
    const result = await setEventOutcome({}, form({ eventId, outcome }));
    if (result.success) onDone?.();
    return result;
  };
  return {
    pending,
    cancel: (eventId: string, title: string) =>
      run(() => send(eventId, "cancelado"), {
        title: `Cancelar “${title}”?`,
        description: "O evento e a ação dele continuam nas listas como cancelados, sem avisos. Dá para desfazer.",
        confirmLabel: "Cancelar evento",
        destructive: false,
      }),
    restore: (eventId: string) => run(() => send(eventId, "")),
  };
}

/** Sinalizar um evento para revisar e marcar como revisado, no menu do evento. */
export function useEventReview() {
  const [run, pending] = useCatalogCommand();
  return {
    pending,
    flag: (eventId: string) => run(() => flagEvent({}, form({ eventId }))),
    review: (eventId: string) => run(() => reviewItems({}, form({ event: eventId }))),
  };
}

/** Cancelar e desfazer no menu ⋯ de uma ação: os itens, e a janela aberta por eles (`dialog`). */
export function useTaskMoves(
  {
    task,
    state,
    canEdit,
    canCancelEvent,
  }: { task: TaskRow; state: TaskState; canEdit: boolean; canCancelEvent: boolean },
  onDone?: () => void,
) {
  const [open, setOpen] = useState(false);
  const [run, pending] = useCatalogCommand();
  const event = useEventCancel(onDone);
  const moves = canEdit ? taskMoves(task, state) : null;
  const send = async (move: string): Promise<ActionResult> => {
    const result = await moveTask({}, form({ taskId: task.id, move }));
    if (result.success) onDone?.();
    return result;
  };
  const items: RowActionGroups[number] = [
    moves?.cancel && { label: "Cancelar ação…", onSelect: () => setOpen(true) },
    moves?.undo && {
      label: "Desfazer o cancelamento",
      disabled: pending,
      onSelect: () => run(() => send("reabrir")),
    },
    canCancelEvent &&
      !task.eventOutcome && {
        label: "Cancelar evento…",
        disabled: event.pending,
        onSelect: () => event.cancel(task.eventId!, task.eventTitle ?? task.title),
      },
    canCancelEvent &&
      task.eventOutcome === "cancelado" && {
        label: "Desfazer o cancelamento",
        disabled: event.pending,
        onSelect: () => event.restore(task.eventId!),
      },
  ];
  const dialog = open && moves && (
    <ActionSuccessContext.Provider value={onDone ?? null}>
      <CancelDialog task={task} onClose={() => setOpen(false)} />
    </ActionSuccessContext.Provider>
  );
  return { items, dialog };
}

const Note = ({ id }: { id: string }) => (
  <Field id={id} name="note" label="Observação (opcional)" className="sm:col-span-2">
    <Textarea id={id} name="note" maxLength={OUTCOME_NOTE_MAX} rows={2} />
  </Field>
);

function CancelDialog({ task, onClose }: { task: TaskRow; onClose: () => void }) {
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Cancelar ação"
      description={`“${task.title}” sai das pendências e dos avisos e continua nas listas e no Plano de Grupo como cancelada. Dá para desfazer.`}
      action={moveTask}
      submitLabel="Cancelar ação"
      dismissLabel="Voltar"
      hidden={{ taskId: task.id, move: "cancelar" }}
    >
      <Note id={`cancel-${task.id}-note`} />
    </ActionDialog>
  );
}
