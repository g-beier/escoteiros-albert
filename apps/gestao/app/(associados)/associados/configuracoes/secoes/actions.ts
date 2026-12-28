"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction, zodInputError } from "@/lib/action";
import { hasSections, SCOUT_BRANCHES } from "@/lib/associates/model";
import * as sections from "@/lib/server/associates/sections";
import { permissionOrError } from "@/lib/server/session";

// Seções e equipes (028–030): as regras de ramo e de quem se divide em equipes ficam nas funções SQL.

function valid<T>(
  result: { success: true; data: T } | { success: false; error: z.ZodError },
  fallback = "Dados inválidos.",
): T {
  if (!result.success) throw zodInputError(result.error, fallback);
  return result.data;
}

const sectionName = z
  .string()
  .trim()
  .min(2, "Informe um nome com 2 a 60 caracteres.")
  .max(60, "Informe um nome com 2 a 60 caracteres.");
const editor = () => permissionOrError("associados:configurar", "Sem permissão para gerir seções.");

function revalidate() {
  revalidatePath("/associados", "layout");
}

export async function createSection(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    const branch = valid(
      z.enum(SCOUT_BRANCHES, { message: "Escolha o ramo da seção." }).safeParse(formData.get("branch")),
    );
    if (!hasSections(branch)) throw new InputError("O ramo Adulto não tem seções.");
    const name = valid(sectionName.safeParse(formData.get("name") ?? ""));
    await sections.createSection(db, groupId, branch, name);
    revalidate();
    return `Seção “${name}” cadastrada.`;
  });
}

/** Renomeia (campo `name`) ou ativa/inativa (campo `active`) uma seção ou equipe. */
export async function updateSectionOrPatrol(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    const kind = formData.get("kind") === "patrol" ? "patrol" : "section";
    const name = valid(sectionName.safeParse(formData.get("name") ?? ""));
    const id = valid(
      z.uuid().safeParse(formData.get("id")),
      `${kind === "patrol" ? "Equipe inválida" : "Seção inválida"}. Recarregue a página.`,
    );
    const active = formData.has("active") ? formData.get("active") === "true" : null;
    await (kind === "patrol" ? sections.updatePatrol : sections.updateSection)(db, id, name, active);
    revalidate();
    const label = kind === "patrol" ? "Equipe" : "Seção";
    if (active === null) return `${label} “${name}” salva.`;
    return {
      success: `${label} “${name}” ${active ? "reativada" : "inativada"}.`,
      ...(active ? {} : { tone: "neutral" as const }),
    };
  });
}

export async function createPatrol(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    const sectionId = valid(z.uuid().safeParse(formData.get("sectionId")), "Seção inválida.");
    const name = valid(sectionName.safeParse(formData.get("name") ?? ""));
    await sections.createPatrol(db, sectionId, name);
    revalidate();
    return `Equipe “${name}” cadastrada.`;
  });
}

/** Exclui a seção (049); com vínculos, `targetId` (mesmo ramo, ativa) recebe tudo. */
export async function deleteSection(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    const id = valid(z.uuid().safeParse(formData.get("id")), "Seção inválida. Recarregue a página.");
    const name = String(formData.get("name") ?? "");
    const rawTarget = formData.get("targetId");
    const targetId = rawTarget
      ? valid(z.uuid().safeParse(rawTarget), "Escolha a seção que vai receber os vínculos.")
      : null;
    // Escotista com função nas duas seções: o diálogo pergunta (manter as duas ou só a anterior, a do destino).
    const functions = formData.get("functions") === "anterior" ? "anterior" : "ambas";
    const result = await sections.deleteSection(db, id, targetId, functions);
    revalidatePath("/associados", "layout");
    revalidatePath("/acoes", "layout");
    const notes = [
      result.dropped_functions > 0 &&
        `${result.dropped_functions} ${result.dropped_functions === 1 ? "função repetida removida" : "funções repetidas removidas"}`,
      result.discarded_checks > 0 &&
        `${result.discarded_checks} ${result.discarded_checks === 1 ? "marca repetida descartada" : "marcas repetidas descartadas"} nas Ações`,
    ].filter(Boolean);
    return `Seção “${name}” excluída.${notes.length ? ` ${notes.join("; ")}.` : ""}`;
  });
}
