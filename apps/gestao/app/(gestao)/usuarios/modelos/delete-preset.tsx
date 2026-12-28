"use client";

import { useActionState } from "react";
import { Button } from "@geas/ui/components/button";
import { confirmSubmit } from "@geas/ui/components/confirm-dialog";
import { deletePreset } from "../actions";
import { withToast } from "../with-toast";

export function DeletePresetButton({ id, name }: { id: string; name: string }) {
  const [, remove, removing] = useActionState(withToast(deletePreset), {});
  return (
    <form
      action={remove}
      onSubmit={(event) =>
        confirmSubmit(
          event,
          {
            title: `Excluir o modelo ${name}?`,
            description: "Quem já foi preenchido com ele continua com as permissões que tem.",
            confirmLabel: "Excluir modelo",
            destructive: true,
          },
          remove,
        )
      }
    >
      <input type="hidden" name="presetId" value={id} />
      <input type="hidden" name="name" value={name} />
      <Button type="submit" variant="destructive" size="sm" disabled={removing} aria-label={`Excluir o modelo ${name}`}>
        Excluir
      </Button>
    </form>
  );
}
