"use client";

import { confirmSubmit } from "@geas/ui/components/confirm-dialog";
import { useActionState } from "react";
import { IconTrash } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { deleteTask } from "@/app/(acoes)/acoes/actions";

/** Apaga a ação (com as marcas) e volta para a lista. */
export function DeleteTaskButton({ taskId, title, back }: { taskId: string; title: string; back: string }) {
  const [state, action, pending] = useActionState(deleteTask, {});
  useActionToast(state);
  return (
    <form
      onSubmit={(e) =>
        confirmSubmit(
          e,
          {
            title: `Excluir a ação “${title}”?`,
            description: "Todo o acompanhamento (marcas, datas e observações) vai junto.",
            confirmLabel: "Excluir ação",
            destructive: true,
          },
          action,
        )
      }
    >
      <input type="hidden" name="taskId" value={taskId} />
      <input type="hidden" name="voltar" value={back} />
      <Button type="submit" variant="destructive" disabled={pending}>
        <IconTrash data-icon="inline-start" aria-hidden /> {pending ? "Excluindo…" : "Excluir ação"}
      </Button>
    </form>
  );
}
