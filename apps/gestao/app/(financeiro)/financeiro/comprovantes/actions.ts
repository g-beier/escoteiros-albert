"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction, zodInputError } from "@/lib/action";
import { cnpjValid, cpfDigits, cpfValid, documentValid, PAYMENT_KINDS, paymentReference } from "@/lib/finance/receipts";
import { parseMoneyToCents } from "@/lib/money";
import * as receipts from "@/lib/server/finance/receipts";
import { saveInvoiceGroup } from "@/lib/server/finance/revenue-invoices";
import { permissionOrError } from "@/lib/server/session";

export type ReceiptResult = ActionResult & { receiptId?: string };

const cpf = (label: string) =>
  z
    .string()
    .trim()
    .transform(cpfDigits)
    .refine(cpfValid, { message: `${label}: CPF inválido.` });

const issueSchema = z
  .object({
    entryId: z.uuid(),
    kind: z.enum(["doacao", "pagamento"]).default("doacao"),
    donorName: z.string().trim().min(3, "Informe o nome completo.").max(160),
    donorDocument: z.string().trim().transform(cpfDigits).refine(documentValid, { message: "CPF ou CNPJ inválido." }),
    amount: z.string().transform((value, ctx) => {
      const cents = parseMoneyToCents(value);
      if (cents === null || cents <= 0) {
        ctx.addIssue({ code: "custom", message: "Informe o valor." });
        return z.NEVER;
      }
      return cents;
    }),
    // o recibo fecha a frase com ponto final: grava sem a pontuação do fim
    description: z.string().max(300, "No máximo 300 caracteres.").default("").transform(paymentReference),
    receivedOn: z.iso.date({ message: "Informe a data do recebimento." }),
    paymentKind: z.enum(PAYMENT_KINDS, { message: "Escolha a forma de pagamento." }),
    paymentOther: z.string().trim().max(60).default(""),
  })
  .refine((data) => data.paymentKind !== "outra" || data.paymentOther.length >= 2, {
    message: "Especifique a outra forma de pagamento.",
    path: ["paymentOther"],
  })
  .refine((data) => data.kind !== "pagamento" || data.description.length >= 3, {
    message: "Informe a que se refere o pagamento.",
    path: ["description"],
  });

/** Emite o recibo de doação (lançamento de receita) ou de pagamento (despesa). */
export async function issueReceipt(_previous: ReceiptResult, formData: FormData): Promise<ReceiptResult> {
  let receiptId: string | undefined;
  const result = await runAction(
    () => permissionOrError("recibos:emitir", "Você não tem permissão para emitir recibos."),
    async ({ db }) => {
      const parsed = issueSchema.safeParse(Object.fromEntries(formData));
      if (!parsed.success) throw zodInputError(parsed.error);
      const data = parsed.data;
      const input = {
        entryId: data.entryId,
        donorName: data.donorName,
        donorDocument: data.donorDocument,
        amountCents: data.amount,
        receivedOn: data.receivedOn,
        paymentKind: data.paymentKind,
        paymentOther: data.paymentKind === "outra" ? data.paymentOther : null,
      };
      receiptId =
        data.kind === "pagamento"
          ? await receipts.issuePayment(db, { ...input, description: data.description })
          : await receipts.issue(db, input);
      revalidatePath(`/financeiro/lancamentos/${data.entryId}`);
      revalidatePath("/financeiro/comprovantes");
      return "Recibo emitido.";
    },
  );
  return { ...result, receiptId };
}

/** Cancela um recibo com motivo (o número não volta). */
export async function cancelReceipt(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("recibos:emitir", "Você não tem permissão para cancelar recibos."),
    async ({ db }) => {
      const parsed = z
        .object({
          receiptId: z.uuid(),
          reason: z.string().trim().min(3, "Informe o motivo do cancelamento.").max(300),
          entryId: z.union([z.uuid(), z.literal("")]).default(""),
        })
        .safeParse(Object.fromEntries(formData));
      if (!parsed.success) throw zodInputError(parsed.error);
      await receipts.cancel(db, parsed.data.receiptId, parsed.data.reason);
      if (parsed.data.entryId) revalidatePath(`/financeiro/lancamentos/${parsed.data.entryId}`);
      revalidatePath("/financeiro/comprovantes");
      return { success: "Recibo cancelado.", tone: "neutral" };
    },
  );
}

/** Dispensa o recibo: doação de empresa, registrada com nome e CNPJ. */
export async function waiveReceipt(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("recibos:emitir", "Você não tem permissão para dispensar recibos."),
    async ({ db }) => {
      const parsed = z
        .object({
          entryId: z.uuid(),
          donorName: z.string().trim().min(3, "Informe o nome da empresa doadora.").max(160),
          donorCnpj: z.string().trim().transform(cpfDigits).refine(cnpjValid, { message: "CNPJ inválido." }),
        })
        .safeParse(Object.fromEntries(formData));
      if (!parsed.success) throw zodInputError(parsed.error);
      const { entryId, ...input } = parsed.data;
      await receipts.waive(db, entryId, input);
      revalidatePath(`/financeiro/lancamentos/${entryId}`);
      revalidatePath("/financeiro/comprovantes");
      return "Recibo dispensado: doação de empresa.";
    },
  );
}

/** Desfaz a dispensa: o lançamento volta a pedir recibo. */
export async function removeReceiptWaiver(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("recibos:emitir", "Você não tem permissão para mudar a dispensa de recibo."),
    async ({ db }) => {
      const entryId = z.uuid().safeParse(formData.get("entryId"));
      if (!entryId.success) throw new InputError("Lançamento inválido.");
      await receipts.removeWaiver(db, entryId.data);
      revalidatePath(`/financeiro/lancamentos/${entryId.data}`);
      revalidatePath("/financeiro/comprovantes");
      return { success: "Dispensa desfeita: o lançamento volta a pedir recibo.", tone: "neutral" };
    },
  );
}

const MAX_SIGNATURE_BYTES = 1024 * 1024;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Nome, CPF e assinatura (PNG) do presidente nos recibos. */
export async function saveReceiptSignature(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("recibos:configurar", "Você não tem permissão para trocar a assinatura dos recibos."),
    async ({ db, groupId }) => {
      const parsed = z
        .object({
          presidentName: z.string().trim().min(3, "Informe o nome do presidente.").max(120),
          presidentCpf: cpf("Presidente"),
        })
        .safeParse({ presidentName: formData.get("presidentName"), presidentCpf: formData.get("presidentCpf") });
      if (!parsed.success) throw zodInputError(parsed.error);
      const file = formData.get("signature");
      let png: Uint8Array | null = null;
      if (file instanceof File && file.size > 0) {
        if (file.size > MAX_SIGNATURE_BYTES) throw new InputError("Assinatura: no máximo 1 MB.", "signature");
        png = new Uint8Array(await file.arrayBuffer());
        if (!PNG_MAGIC.every((byte, i) => png![i] === byte))
          throw new InputError("A assinatura precisa ser um arquivo PNG.", "signature");
      }
      await receipts.setSignature(db, groupId, { ...parsed.data, png });
      revalidatePath("/financeiro/configuracoes/comprovantes");
      return "Assinatura dos recibos salva.";
    },
  );
}

export async function saveRevenueInvoiceGroup(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("recibos:emitir"),
    async ({ db, groupId }) => {
      const parsed = z
        .object({
          id: z.union([z.uuid(), z.literal("").transform(() => null)]),
          name: z.string().trim().min(2, "Informe o nome do grupo.").max(100),
          categories: z.array(z.uuid()),
        })
        .safeParse({ ...Object.fromEntries(formData), categories: formData.getAll("categories") });
      if (!parsed.success) throw zodInputError(parsed.error);
      await saveInvoiceGroup(db, groupId, parsed.data);
      revalidatePath("/financeiro/configuracoes/comprovantes");
      revalidatePath("/financeiro/comprovantes");
      revalidatePath("/financeiro");
      return "Grupo de notas fiscais salvo.";
    },
  );
}
