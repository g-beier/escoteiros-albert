"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { CONDITION_LABELS, type Condition } from "@/lib/inventory/vocabulary";
import * as movements from "@/lib/server/inventory/movements";
import { permissionOrError } from "@/lib/server/session";

/** Até quantos movimentos de uma vez (a lista mostra no máximo 200). */
const MAX_IDS = 200;

function refresh() {
  revalidatePath("/inventario/movimentacoes");
  revalidatePath("/inventario/materiais", "layout");
  revalidatePath("/inventario");
  revalidatePath("/");
}

/**
 * Revisão pelo gestor: marca como revisados os movimentos escolhidos (`ids`, um ou vários), com nota opcional.
 * O que está errado se corrige (`correctMovement`) ou se recusa (`refuseMovement`), e já fica revisado.
 */
export async function reviewMovements(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("inventario:revisar-movimentacoes", "Você não tem permissão para revisar movimentações."),
    async ({ db, groupId }) => {
      const ids = formData
        .getAll("ids")
        .map(String)
        .filter((id) => /^\d+$/.test(id))
        .map(Number);
      if (ids.length === 0) throw new InputError("Escolha as movimentações a revisar.");
      if (ids.length > MAX_IDS) throw new InputError(`Revise até ${MAX_IDS} movimentações de uma vez.`);
      const notes = String(formData.get("notes") ?? "").trim() || null;
      if (notes && notes.length > 500) throw new InputError("Nota: no máximo 500 caracteres.", "notes");
      const marked = await movements.review(db, groupId, ids, notes);
      refresh();
      if (marked === 0) return { success: "Nada a revisar: as movimentações já estavam revisadas.", tone: "neutral" };
      return marked === 1 ? "Movimentação revisada." : `${marked} movimentações revisadas.`;
    },
  );
}

/** Id e motivo de quem corrige ou recusa uma movimentação. */
function answer(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!/^\d{1,15}$/.test(id)) throw new InputError("Movimentação inválida. Recarregue a página.");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!reason) throw new InputError("Informe o motivo.", "reason");
  if (reason.length > 400) throw new InputError("Motivo: no máximo 400 caracteres.", "reason");
  return { id: Number(id), reason };
}

const stockReviewerOrError = () =>
  permissionOrError("inventario:revisar-movimentacoes", "Você não tem permissão para revisar movimentações.");

/** Recusa: o que foi registrado deixa de valer. */
export async function refuseMovement(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(stockReviewerOrError, async ({ db }) => {
    const { id, reason } = answer(formData);
    await movements.refuse(db, id, reason);
    refresh();
    return "Movimentação recusada.";
  });
}

/** Correção: grava o que a movimentação deveria ter dito. */
export async function correctMovement(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(stockReviewerOrError, async ({ db }) => {
    const { id, reason } = answer(formData);
    const quantity = String(formData.get("quantity") ?? "");
    if (quantity && !/^\d{1,9}$/.test(quantity)) throw new InputError("Informe um número inteiro.", "quantity");
    const locationId = String(formData.get("locationId") ?? "") || null;
    if (locationId && !/^[0-9a-f-]{36}$/i.test(locationId)) throw new InputError("Divisão inválida.", "locationId");
    const condition = String(formData.get("condition") ?? "") || null;
    if (condition && !(condition in CONDITION_LABELS)) throw new InputError("Condição inválida.", "condition");
    await movements.correct(
      db,
      id,
      { quantity: quantity ? Number(quantity) : null, locationId, condition: condition as Condition | null },
      reason,
    );
    refresh();
    return "Movimentação corrigida.";
  });
}
