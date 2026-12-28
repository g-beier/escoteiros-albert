"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { runAction } from "@/lib/action";
import { permissionOrError } from "@/lib/server/session";
import { setAssociatesPublication } from "@/lib/server/site";

/** Configurações › Site: liga ou desliga a contagem de associados no site (`site:publicar-contagem`). */
export async function saveAssociatesPublication(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("site:publicar-contagem"),
    async ({ db, groupId }) => {
      const enabled = formData.get("enabled") === "1";
      await setAssociatesPublication(db, groupId, enabled);
      revalidatePath("/associados/configuracoes/site");
      return enabled ? "Contagem publicada. O site atualiza em até 5 minutos." : "Contagem fora do site.";
    },
  );
}
