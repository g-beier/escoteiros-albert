"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction, zodInputError } from "@/lib/action";
import { undoReview } from "@/lib/server/review-undo";
import { memberOrError } from "@/lib/server/session";

const schema = z.object({
  area: z.enum(["finance", "associate", "inventory", "taskCheck", "task", "taskEvent"]),
  id: z.string(),
  reason: z.string().trim().min(1, "Informe o motivo.").max(400),
});

export async function undoPendingReview(_previous: ActionResult, data: FormData): Promise<ActionResult> {
  return runAction(memberOrError, async ({ db }) => {
    const parsed = schema.safeParse(Object.fromEntries(data));
    if (!parsed.success) throw zodInputError(parsed.error);
    const { area, id, reason } = parsed.data;
    const validId = area === "inventory" ? /^\d{1,18}$/.test(id) : z.uuid().safeParse(id).success;
    if (!validId) throw new InputError("Registro inválido.");
    await undoReview(db, area, id, reason);
    revalidatePath("/", "layout");
    return "Alteração desfeita.";
  });
}
