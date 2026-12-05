"use client";

import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { deleteEvent } from "@/app/(acoes)/acoes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";

export type EventDeletionAction = { id: string; title: string; canDelete: boolean };

export function DeleteEventDialog({
  event,
  actions,
  onClose,
}: {
  event: { id: string; title: string };
  actions: EventDeletionAction[];
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(() => new Set<string>());
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Excluir o evento “${event.title}”?`}
      description={
        actions.length
          ? "Escolha o destino de cada ação. Desvincular mantém a ação e suas marcas. Excluir também apaga a ação e suas marcas."
          : undefined
      }
      action={deleteEvent}
      submitLabel="Excluir evento"
      hidden={{ eventId: event.id }}
      destructive
    >
      {actions.length > 0 && (
        <ul className="m-0 grid list-none divide-y p-0 sm:col-span-2">
          {actions.map(({ id, title, canDelete }) => {
            const alsoDelete = canDelete && selected.has(id);
            return (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2">
                <span className="min-w-0 flex-1 basis-40 font-medium break-words">{title}</span>
                <ToggleGroup
                  aria-label={`Destino de ${title}`}
                  variant="outline"
                  spacing={0}
                  value={[alsoDelete ? "excluir" : "desvincular"]}
                  onValueChange={([choice]) => {
                    if (!choice) return;
                    setSelected((previous) => {
                      const next = new Set(previous);
                      if (choice === "excluir" && canDelete) next.add(id);
                      else next.delete(id);
                      return next;
                    });
                  }}
                >
                  <ToggleGroupItem type="button" value="desvincular">
                    Desvincular
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    type="button"
                    value="excluir"
                    disabled={!canDelete}
                    title={!canDelete ? "Você pode desvincular esta ação." : undefined}
                    className="aria-pressed:border-destructive aria-pressed:bg-destructive aria-pressed:text-destructive-foreground aria-pressed:hover:bg-destructive/90 aria-pressed:hover:text-destructive-foreground"
                  >
                    Excluir também
                  </ToggleGroupItem>
                </ToggleGroup>
                {alsoDelete && <input type="hidden" name="deleteTaskId" value={id} />}
              </li>
            );
          })}
        </ul>
      )}
    </ActionDialog>
  );
}
