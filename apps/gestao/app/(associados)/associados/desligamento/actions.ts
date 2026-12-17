"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { todayISO } from "@/lib/associates/model";
import * as associates from "@/lib/server/associates/associates";
import * as controls from "@/lib/server/associates/controls";
import { associatesEditorOrError, associatesWriterOrError } from "@/lib/server/session";
import { date, ids, notes } from "../form-data";

// Assistente de desligamento (/associados/desligamento): grava a saída (uma pessoa: Colaborador+, pela função de
// sempre; várias: Editor, numa transação só) e marca cada acesso removido (Editor, situação do item de controle).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const revalidate = () => {
  revalidatePath("/associados", "layout");
  revalidatePath("/");
};

/** Passo "Confirmar": desliga todos na data, com o motivo. O trigger abre os "a remover". */
export async function leaveAssociates(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const people = ids(formData, "associateId");
  const guard =
    people.length > 1
      ? () => associatesEditorOrError("Desligar vários de uma vez é para o Editor do Associados.")
      : () => associatesWriterOrError();
  return runAction(guard, async ({ db, groupId }) => {
    if (!people.length) throw new InputError("Escolha quem desligar.");
    const day = date(formData, "date", "a data do desligamento", true);
    const reason = notes(formData, "reason", 120, "Motivo");
    if (people.length === 1) await associates.leave(db, people[0]!, day, reason);
    else await associates.bulkEdit(db, groupId, people, { operation: "leave", date: day, reason });
    revalidate();
    return {
      success: people.length === 1 ? "Associado desligado." : `${people.length} associados desligados.`,
      tone: "neutral",
    };
  });
}

/**
 * Passo "Remover acessos": marca o acesso removido (situação "removido" com a data de hoje) ou volta a "a remover"
 * (`removed` falso; `since` = a data que estava, a do desligamento).
 */
export async function setAccessRemoved(input: {
  personId: string;
  relative: boolean;
  itemId: string;
  removed: boolean;
  since: string | null;
  /** Observação que a célula já tem (mantida). */
  note: string | null;
}): Promise<ActionResult> {
  return runAction(
    () => associatesEditorOrError("Marcar acessos removidos é para o Editor do Associados."),
    async ({ db }) => {
      if (!UUID.test(input?.personId ?? "") || !UUID.test(input?.itemId ?? ""))
        throw new InputError("Registro inválido. Recarregue a página.");
      if (input.since !== null && !/^\d{4}-\d{2}-\d{2}$/.test(input.since))
        throw new InputError("Data inválida. Recarregue a página.");
      await controls.setStatus(db, {
        person: { id: input.personId, relative: input.relative },
        itemId: input.itemId,
        status: input.removed ? "removido" : "a_remover",
        statusDate: input.removed ? todayISO() : input.since,
        validUntil: null,
        valueYear: null,
        note: typeof input.note === "string" ? input.note.slice(0, 500) : null,
      });
      revalidate();
    },
  );
}
