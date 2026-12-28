import { toast } from "sonner";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";

export type FormAction = (previous: ActionResult, formData: FormData) => Promise<ActionResult>;

/** Mostra o resultado antes de a tela recarregar ou trocar (a linha removida some antes de um efeito rodar). */
export function withToast(action: FormAction, onSuccess?: () => void): FormAction {
  return async (previous, formData) => {
    const result = await action(previous, formData);
    if (result.error && !result.field) toast.error(result.error);
    else if (result.success) {
      (result.tone === "neutral" ? toast.info : toast.success)(result.success);
      onSuccess?.();
    }
    return result;
  };
}
