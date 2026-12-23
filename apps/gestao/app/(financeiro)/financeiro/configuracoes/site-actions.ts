"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { runAction, zodInputError } from "@/lib/action";
import { financeAdminOrError } from "@/lib/server/session";
import { setFinancePublication } from "@/lib/server/site";

const schema = z.object({ until: z.union([z.iso.date("Escolha o mês."), z.literal("").transform(() => null)]) });

/** Configurações › Site: último mês das contas publicado (Administrador do Financeiro). */
export async function saveFinancePublication(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => financeAdminOrError("Só o Administrador do Financeiro publica as contas."),
    async ({ db, groupId }) => {
      const parsed = schema.safeParse(Object.fromEntries(formData));
      if (!parsed.success) throw zodInputError(parsed.error);
      await setFinancePublication(db, groupId, parsed.data.until);
      revalidatePath("/financeiro/configuracoes/site");
      return parsed.data.until ? "Contas publicadas. O site atualiza em até 5 minutos." : "Contas fora do site.";
    },
  );
}
