"use server";

import { revalidatePath } from "next/cache";
import { InputError, runAction } from "@/lib/action";
import { ADULT_MARKS } from "@/lib/associates/attendance";
import { memberOrError } from "@/lib/server/session";
import { setForecast, type ForecastMark } from "@/lib/server/associates/attendance-forecast";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_CELLS = 500;

export type ForecastInput = { sessionId: string; associateId: string; dateRevision: number; note: string };

/** Mesma resposta em uma ou várias células; `mark` nulo limpa (volta a "sem resposta"). */
export async function saveForecasts(cells: ForecastInput[], mark: ForecastMark | null) {
  return runAction(memberOrError, async ({ db, groupId }) => {
    if (!Array.isArray(cells) || !cells.length || cells.length > MAX_CELLS)
      throw new InputError("Seleção inválida. Recarregue a página.");
    if (mark !== null && !ADULT_MARKS.includes(mark)) throw new InputError("Escolha Sim, Não ou –.");
    for (const cell of cells) {
      if (
        !UUID.test(cell?.sessionId) ||
        !UUID.test(cell.associateId) ||
        !Number.isSafeInteger(cell.dateRevision) ||
        cell.dateRevision < 0
      )
        throw new InputError("Seleção inválida. Recarregue a página.");
      if (typeof cell.note !== "string" || cell.note.trim().length > 500)
        throw new InputError("Escreva até 500 caracteres na observação.");
    }
    for (const cell of cells)
      await setForecast(db, groupId, cell.sessionId, cell.associateId, cell.dateRevision, mark, cell.note);
    revalidatePath("/presenca");
    revalidatePath("/rapido/presenca");
    revalidatePath("/");
  });
}
