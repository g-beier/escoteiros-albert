"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { clearFieldErrors, markFieldError, type FieldIds } from "@geas/ui/lib/field-error";

/** `field`: nome do campo do formulário que causou o erro; o ActionForm mostra a mensagem nele, sem toast. */
export type ActionResult = { error?: string; field?: string; success?: string; tone?: "success" | "neutral" };

/**
 * Mostra o resultado de uma Server Action (useActionState) como toast:
 * erro em vermelho, sucesso em verde e `tone: "neutral"` (ex.: inativação) em cinza.
 * Erro de um campo (`field`) não vira toast: aparece no próprio campo (ActionForm + useFieldError).
 */
export function useActionToast(state: ActionResult) {
  useEffect(() => {
    if (state.error && !state.field) toast.error(state.error);
    else if (state.success) (state.tone === "neutral" ? toast.info : toast.success)(state.success);
    // dispara uma vez por resultado: useActionState devolve um objeto novo a cada envio
  }, [state]);
}

/**
 * Erro de uma action chamada por um formulário próprio (sem ActionForm): no campo, quando a action diz qual e ele
 * está na tela (`ids` liga os campos da action aos ids dos controles); senão, toast. Sem erro, limpa as marcas.
 */
export function showActionError(form: HTMLElement | null, result: { error?: string; field?: string }, ids?: FieldIds) {
  if (!result.error) {
    clearFieldErrors(form);
    return;
  }
  if (result.field && markFieldError(form, result.field, result.error, ids)) return;
  clearFieldErrors(form);
  toast.error(result.error);
}
