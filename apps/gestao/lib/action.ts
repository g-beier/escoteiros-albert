import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import type { z } from "zod";
import { DataError } from "@/lib/server/db";
import type { Member } from "@/lib/server/session";

/**
 * Entrada inválida (validação na action): a mensagem vai para o usuário. Com `field` (o `name` do campo no
 * formulário), a mensagem aparece no próprio campo (ActionForm) em vez de num toast.
 */
export class InputError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

/**
 * Server Action padrão: confere a permissão (`guard`), executa e converte `InputError`/`DataError` em
 * `{ error }` para o `use-action-toast`. `work` devolve a mensagem de sucesso ou um `ActionResult` pronto.
 * Outros erros (inclusive o `redirect()` do Next) seguem adiante.
 */
export async function runAction(
  guard: () => Promise<Member | { error: string }>,
  work: (member: Member) => Promise<string | ActionResult | void>,
): Promise<ActionResult> {
  const member = await guard();
  if ("error" in member) return member;
  try {
    const result = await work(member);
    return typeof result === "string" ? { success: result } : (result ?? {});
  } catch (error) {
    if (error instanceof InputError)
      return error.field ? { error: error.message, field: error.field } : { error: error.message };
    if (error instanceof DataError) return { error: error.message };
    throw error;
  }
}

/** Campo de uma falha do zod, no formato do `name`/`data-field` dos formulários ("name", "splits.0.amount"). */
const issueField = (error: z.ZodError) => error.issues[0]?.path.map(String).join(".") || undefined;

/** Primeira mensagem de uma validação zod como InputError, com o campo (o formulário a mostra nele). */
export function zodInputError(error: z.ZodError, fallback = "Dados inválidos.") {
  return new InputError(error.issues[0]?.message ?? fallback, issueField(error));
}

/** O mesmo, como resultado de action (para quem devolve `{ error }` em vez de lançar). */
export function zodFailure(error: z.ZodError, fallback = "Dados inválidos."): ActionResult {
  const field = issueField(error);
  return field
    ? { error: error.issues[0]?.message ?? fallback, field }
    : { error: error.issues[0]?.message ?? fallback };
}
