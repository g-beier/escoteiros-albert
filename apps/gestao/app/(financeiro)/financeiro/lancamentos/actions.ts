"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { DataError } from "@/lib/server/db";
import * as attachments from "@/lib/server/finance/attachments";
import { permissionOrError } from "@/lib/server/session";
import { ATTACHMENT_KINDS, attachmentProblem, type AttachmentKind } from "@/lib/finance/attachments";
import { ATTACHMENTS_DISABLED_MESSAGE, ATTACHMENTS_ENABLED } from "@/lib/features";

type Result = { error?: string; success?: boolean };
export type UploadTicket = { error: string } | { path: string; uploadUrl: string; contentType: string };

const fileSchema = z.object({
  name: z.string().min(1).max(500),
  type: z.string().max(200),
  size: z.number().int().nonnegative(),
});

const kindSchema = z.enum(Object.keys(ATTACHMENT_KINDS) as [AttachmentKind, ...AttachmentKind[]]);
/** Tipo e rateio do anexo; `splitId` nulo = o lançamento inteiro. */
const targetSchema = z.object({ kind: kindSchema, splitId: z.uuid().nullable() });

const failure = (error: unknown) => {
  if (error instanceof DataError) return { error: error.message };
  throw error;
};

/**
 * 1º passo do envio: valida e devolve uma URL de envio assinada para o navegador mandar o arquivo
 * direto ao storage (o arquivo não passa pelo servidor do app).
 */
export async function prepareAttachmentUpload(entryId: unknown, file: unknown): Promise<UploadTicket> {
  if (!ATTACHMENTS_ENABLED) return { error: ATTACHMENTS_DISABLED_MESSAGE };
  const id = z.uuid().safeParse(entryId);
  const parsed = fileSchema.safeParse(file);
  if (!id.success || !parsed.success) return { error: "Dados inválidos." };
  const problem = attachmentProblem(parsed.data);
  if (problem) return { error: problem };
  const ctx = await permissionOrError("financeiro:lancar", "Sem permissão para anexar arquivos.");
  if ("error" in ctx) return ctx;
  try {
    return await attachments.prepareUpload(ctx.db, ctx.groupId, id.data, parsed.data);
  } catch (error) {
    return failure(error);
  }
}

/** 2º passo: registra o arquivo já enviado (sem `target`, o tipo sai do sinal do lançamento). Se falhar, o arquivo é apagado. */
export async function registerAttachment(
  entryId: unknown,
  path: unknown,
  fileName: unknown,
  target?: unknown,
): Promise<Result> {
  if (!ATTACHMENTS_ENABLED) return { error: ATTACHMENTS_DISABLED_MESSAGE };
  const id = z.uuid().safeParse(entryId);
  const storagePath = z.string().min(1).max(300).safeParse(path);
  const name = z.string().min(1).max(500).safeParse(fileName);
  const to = targetSchema.optional().safeParse(target);
  if (!id.success || !storagePath.success || !name.success || !to.success) return { error: "Dados inválidos." };
  const ctx = await permissionOrError("financeiro:lancar", "Sem permissão para anexar arquivos.");
  if ("error" in ctx) return ctx;
  try {
    await attachments.register(ctx.db, ctx.groupId, id.data, storagePath.data, name.data, to.data);
  } catch (error) {
    return failure(error);
  }
  revalidatePath(`/financeiro/lancamentos/${id.data}`);
  revalidatePath("/financeiro/lancamentos", "layout");
  return { success: true };
}

/** Muda o tipo ou o rateio de um anexo já enviado. */
export async function updateAttachment(attachmentId: unknown, target: unknown): Promise<Result> {
  if (!ATTACHMENTS_ENABLED) return { error: ATTACHMENTS_DISABLED_MESSAGE };
  const id = z.uuid().safeParse(attachmentId);
  const to = targetSchema.safeParse(target);
  if (!id.success || !to.success) return { error: "Dados inválidos." };
  const ctx = await permissionOrError("financeiro:lancar", "Sem permissão para mudar anexos.");
  if ("error" in ctx) return ctx;
  try {
    await attachments.update(ctx.db, id.data, to.data);
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/financeiro/lancamentos", "layout");
  return { success: true };
}

export async function removeAttachment(attachmentId: unknown): Promise<Result> {
  if (!ATTACHMENTS_ENABLED) return { error: ATTACHMENTS_DISABLED_MESSAGE };
  const id = z.uuid().safeParse(attachmentId);
  if (!id.success) return { error: "Anexo inválido." };
  const ctx = await permissionOrError("financeiro:lancar", "Sem permissão para excluir anexos.");
  if ("error" in ctx) return ctx;
  try {
    await attachments.remove(ctx.db, id.data);
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/financeiro/lancamentos", "layout");
  return { success: true };
}
