"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { todayISO } from "@/lib/associates/model";
import { dateBR } from "@/lib/format";
import * as associates from "@/lib/server/associates/associates";
import * as controls from "@/lib/server/associates/controls";
import { latestEntry } from "@/lib/server/associates/leaving";
import { permissionOrError } from "@/lib/server/session";
import { date, ids, notes } from "../form-data";

// Assistente de desligamento (/associados/desligamento): grava a saída (uma pessoa: `associados:movimentar`; várias: também
// `associados:revisar-cadastro`, numa transação só) e marca cada acesso removido (`controle:editar`).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const revalidate = () => {
  revalidatePath("/associados", "layout");
  revalidatePath("/");
};

/**
 * Passo "Confirmar": desliga todos na data, com o motivo. O trigger abre os "a remover". Erros de data voltam com
 * `field: "date"` (o assistente reabre o primeiro passo com o erro no campo); sucesso sem mensagem: o passo seguinte
 * já mostra o desligamento.
 */
export async function leaveAssociates(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const people = ids(formData, "associateId");
  return runAction(
    () => permissionOrError("associados:movimentar"),
    async ({ db, groupId, can }) => {
      if (people.length > 1 && !can("associados:revisar-cadastro"))
        throw new InputError("Desligar vários de uma vez é para quem revisa cadastros. Desligue um por vez.");
      if (!people.length) throw new InputError("Escolha quem desligar.");
      const day = date(formData, "date", "a data do desligamento", true);
      if (day > todayISO()) throw new InputError("A data do desligamento não pode ser futura.", "date");
      const entry = await latestEntry(db, groupId, people);
      if (entry && day < entry)
        throw new InputError(`O desligamento não pode ser antes da última entrada (${dateBR(entry)}).`, "date");
      const reason = notes(formData, "reason", 120, "Motivo");
      if (people.length === 1) await associates.leave(db, people[0]!, day, reason);
      else await associates.bulkEdit(db, groupId, people, { operation: "leave", date: day, reason });
      revalidate();
      return {};
    },
  );
}

/** Um acesso de uma pessoa, no passo "Remover acessos". */
export type AccessMark = {
  personId: string;
  relative: boolean;
  itemId: string;
  /** Data do desligamento: desmarcar volta a "a remover" com ela. */
  since: string | null;
  /** Observação que a célula já tem (mantida). */
  note: string | null;
};

/**
 * Passo "Remover acessos": marca os acessos removidos (situação "removido" com a data de hoje) ou volta a "a remover"
 * (`removed` falso, com a data do desligamento). Um ou vários ("Marcar todos" de um item), numa chamada.
 */
export async function setAccessesRemoved(marks: AccessMark[], removed: boolean): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("controle:editar", "Você não tem permissão para marcar acessos removidos."),
    async ({ db }) => {
      if (!Array.isArray(marks) || !marks.length || marks.length > 500)
        throw new InputError("Registro inválido. Recarregue a página.");
      for (const mark of marks) {
        if (!UUID.test(mark?.personId ?? "") || !UUID.test(mark?.itemId ?? ""))
          throw new InputError("Registro inválido. Recarregue a página.");
        if (mark.since !== null && !/^\d{4}-\d{2}-\d{2}$/.test(mark.since))
          throw new InputError("Data inválida. Recarregue a página.");
      }
      const today = todayISO();
      for (const mark of marks)
        await controls.setStatus(db, {
          person: { id: mark.personId, relative: mark.relative === true },
          itemId: mark.itemId,
          status: removed ? "removido" : "a_remover",
          statusDate: removed ? today : mark.since,
          validUntil: null,
          valueYear: null,
          note: typeof mark.note === "string" ? mark.note.slice(0, 500) : null,
        });
      revalidate();
    },
  );
}
