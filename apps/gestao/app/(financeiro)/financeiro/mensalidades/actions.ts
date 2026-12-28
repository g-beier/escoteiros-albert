"use server";

import { zodFailure } from "@/lib/action";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseMoneyToCents } from "@/lib/money";
import { DataError, type Db } from "@/lib/server/db";
import * as debts from "@/lib/server/finance/debts";
import * as fees from "@/lib/server/finance/fees";
import type { Permission } from "@/lib/permissions";
import { permissionOrError } from "@/lib/server/session";

export type FeeResult = { error?: string; field?: string; success?: string };

const year = z.number().int().min(2000).max(2100);
const month = z.number().int().min(3).max(12);

function done(success?: string): FeeResult {
  revalidatePath("/financeiro/mensalidades", "layout");
  revalidatePath("/");
  return { success };
}

/** Escreve com a permissão pedida; devolve a mensagem de erro (permissão ou banco), ou nada. */
async function write(
  [permission, denied]: readonly [Permission, string],
  work: (db: Db, groupId: string) => Promise<void>,
): Promise<string | undefined> {
  const ctx = await permissionOrError(permission, denied);
  if ("error" in ctx) return ctx.error;
  try {
    await work(ctx.db, ctx.groupId);
  } catch (error) {
    if (error instanceof DataError) return error.message;
    throw error;
  }
}

const FEES = ["mensalidades:editar", "Sem permissão para registrar mensalidades."] as const;
const SETTINGS = ["mensalidades:configurar", "Sem permissão para alterar as configurações."] as const;
const MOVEMENTS = ["mensalidades:editar", "Sem permissão para registrar movimentações."] as const;
const DEBTS = ["dividas:editar", "Sem permissão para anotar dívidas."] as const;

/** Registra a caixinha: pago, atenção, não pago ou isento (com nota e rateios) ou limpa (status nulo). */
export async function setFeeRecord(payload: unknown): Promise<FeeResult> {
  const parsed = z
    .object({
      associateId: z.uuid(),
      year,
      month,
      status: z.enum(["pago", "atencao", "nao_pago", "isento"]).nullable(),
      note: z.string().trim().max(200, "Observação: no máximo 200 caracteres.").optional(),
      splitIds: z.array(z.uuid()).max(50).default([]),
    })
    .safeParse(payload);
  if (!parsed.success) return zodFailure(parsed.error, "Dados inválidos.");
  const error = await write(FEES, (db) => fees.setRecord(db, { ...parsed.data, note: parsed.data.note || null }));
  return error ? { error } : done();
}

const suggestionItems = z
  .array(
    z.object({
      associateId: z.uuid(),
      year,
      month,
      splitId: z.uuid(),
      status: z.enum(["pago", "atencao"]).default("pago"),
      note: z.string().max(200).optional(),
    }),
  )
  .min(1)
  .max(5000);

const mensalidades = (count: number) => `${count} ${count === 1 ? "mensalidade" : "mensalidades"}`;

/** Confirma sugestões (pago + vínculo ao rateio) em lote. */
export async function confirmFeeSuggestions(items: unknown): Promise<FeeResult> {
  const parsed = suggestionItems.safeParse(items);
  if (!parsed.success) return { error: "Nenhuma sugestão para confirmar." };
  let count = 0;
  const error = await write(FEES, async (db) => {
    count = await fees.confirmSuggestions(db, parsed.data);
  });
  return error ? { error } : done(`${mensalidades(count)} ${count === 1 ? "confirmada" : "confirmadas"}.`);
}

/** Desfaz sugestões recém-confirmadas (os meses mexidos depois ficam como estão). */
export async function undoFeeSuggestions(items: unknown): Promise<FeeResult> {
  const parsed = suggestionItems.safeParse(items);
  if (!parsed.success) return { error: "Nada para desfazer." };
  let count = 0;
  const error = await write(FEES, async (db) => {
    count = await fees.undoSuggestions(db, parsed.data);
  });
  if (error) return { error };
  const kept = parsed.data.length - count;
  return done(
    `${mensalidades(count)} ${count === 1 ? "desfeita" : "desfeitas"}` +
      (kept > 0
        ? `; ${kept} já ${kept === 1 ? "tinha sido alterada e ficou" : "tinham sido alteradas e ficaram"}.`
        : "."),
  );
}

/** Adulto (isento por padrão, 070) passa a pagar mensalidade no ano, ou volta a ser isento. */
export async function setFeeAdultPays(associateId: unknown, yearValue: unknown, pays: unknown): Promise<FeeResult> {
  const parsed = z
    .object({ associateId: z.uuid(), year, pays: z.boolean() })
    .safeParse({ associateId, year: yearValue, pays });
  if (!parsed.success) return { error: "Dados inválidos." };
  const { associateId: id, year: y, pays: on } = parsed.data;
  const error = await write(FEES, (db) => fees.setAdultPays(db, id, y, on));
  if (error) return { error };
  return done(on ? `Passa a pagar mensalidade em ${y}.` : `Volta a ser isento em ${y}.`);
}

/** Isenta o associado no ano (motivo) ou remove a isenção (motivo vazio). */
export async function setFeeExemption(associateId: unknown, yearValue: unknown, reason: unknown): Promise<FeeResult> {
  const parsed = z
    .object({ associateId: z.uuid(), year, reason: z.string().trim().max(120, "Motivo: no máximo 120 caracteres.") })
    .safeParse({ associateId, year: yearValue, reason });
  if (!parsed.success) return zodFailure(parsed.error, "Dados inválidos.");
  if (parsed.data.reason && parsed.data.reason.length < 2) return { error: "Informe o motivo." };
  const error = await write(FEES, (db) =>
    fees.setExemption(db, parsed.data.associateId, parsed.data.year, parsed.data.reason || null),
  );
  return error ? { error } : done(parsed.data.reason ? "Isenção registrada." : "Isenção removida.");
}

export type BillingSettingsState = FeeResult & { editYear?: number };

const optionalCategory = z.union([z.uuid(), z.literal("")]).transform((value) => value || null);
const feeSettingsSchema = z.object({
  dueRule: z.enum(["dia_fixo", "dia_util", "fim_do_mes"], { message: "Escolha a regra de vencimento." }),
  dueDay: z.coerce.number().int().min(1).max(28),
  categoryId: optionalCategory,
});
const registrationCategoriesSchema = z.object({
  expenseCategoryId: optionalCategory,
  incomeCategoryId: optionalCategory,
});
const yearSettingsSchema = z.object({
  year,
  monthly: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const cents = parseMoneyToCents(value);
      if (cents === null || cents <= 0) {
        ctx.addIssue({ code: "custom", message: "Informe um valor mensal maior que zero, como 60,00." });
        return z.NEVER;
      }
      return cents;
    }),
  discount: z
    .string()
    .trim()
    .transform((value) => Number(value.replace(",", ".")))
    .pipe(
      z
        .number({ message: "Informe o desconto como percentual, por exemplo, 10 para 10%." })
        .min(0, "Informe um desconto entre 0 e 100%.")
        .max(100, "Informe um desconto entre 0 e 100%."),
    ),
  deadline: z
    .union([z.iso.date({ message: "Informe uma data válida para o fim do desconto." }), z.literal("")])
    .transform((value) => value || null),
  siblingDiscount: z
    .string()
    .trim()
    .default("0")
    .transform((value) => Number(value.replace(",", ".") || "0"))
    .pipe(
      z
        .number({ message: "Informe o desconto de irmãos como percentual, por exemplo, 20 para 20%." })
        .min(0, "Informe um desconto de irmãos entre 0 e 100%.")
        .max(100, "Informe um desconto de irmãos entre 0 e 100%."),
    ),
  siblingFrom: z.coerce
    .number()
    .int()
    .min(2, "O desconto de irmãos começa do 2º ao 10º irmão.")
    .max(10, "O desconto de irmãos começa do 2º ao 10º irmão.")
    .default(2),
});

export async function saveBillingSettings(
  _previous: BillingSettingsState,
  formData: FormData,
): Promise<BillingSettingsState> {
  const changes: Parameters<typeof fees.saveBillingSettings>[2] = { years: [] };
  if (formData.get("saveFees") === "1") {
    const parsed = feeSettingsSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return zodFailure(parsed.error, "Confira o vencimento e a rubrica da mensalidade.");
    if (parsed.data.dueRule === "dia_util" && parsed.data.dueDay > 20) {
      return { error: "Informe um dia útil de 1 a 20.", field: "dueDay" };
    }
    changes.fees = parsed.data;
  }
  if (formData.get("saveRegistration") === "1") {
    const amounts = {} as Record<"amount" | "provisionalAmount", number | null>;
    for (const field of ["amount", "provisionalAmount"] as const) {
      const raw = String(formData.get(field) ?? "").trim();
      const cents = raw ? parseMoneyToCents(raw) : null;
      if (raw && (cents === null || cents <= 0 || cents > 2147483647)) {
        return { error: "Informe um valor maior que zero, como 83,50, ou deixe o campo em branco.", field };
      }
      amounts[field] = cents;
    }
    const parsed = registrationCategoriesSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return zodFailure(parsed.error, "Escolha novamente as rubricas de renovação e recebimento.");
    changes.registration = {
      ...parsed.data,
      amountCents: amounts.amount,
      provisionalAmountCents: amounts.provisionalAmount,
    };
  }

  let candidates: unknown;
  try {
    candidates = JSON.parse(String(formData.get("yearDrafts") ?? "[]"));
  } catch {
    return { error: "Confira os valores das mensalidades por ano." };
  }
  const drafts = z.array(z.object({ year }).passthrough()).max(101).safeParse(candidates);
  if (!drafts.success) return { error: "Confira os anos das mensalidades." };
  for (const draft of drafts.data) {
    const parsed = yearSettingsSchema.safeParse(draft);
    if (!parsed.success) return { ...zodFailure(parsed.error, "Confira os valores do ano."), editYear: draft.year };
    const { year: settingsYear, monthly, discount, deadline, siblingDiscount, siblingFrom } = parsed.data;
    if (discount > 0 && !deadline) {
      return {
        error: "Informe até que data o pagamento integral tem desconto.",
        field: "deadline",
        editYear: settingsYear,
      };
    }
    changes.years.push({
      year: settingsYear,
      monthlyCents: monthly,
      discountPct: discount,
      deadline,
      siblingDiscountPct: siblingDiscount,
      siblingDiscountFrom: siblingFrom,
    });
  }
  if (!changes.fees && !changes.registration && !changes.years.length) return {};

  const error = await write(SETTINGS, (db, groupId) => fees.saveBillingSettings(db, groupId, changes));
  if (error) return { error };
  revalidatePath("/financeiro/configuracoes/mensalidades");
  revalidatePath("/financeiro/lancamentos/novo");
  return done("Configurações salvas.");
}

/** Valor individual da mensalidade do associado no ano (vazio remove e volta ao valor do ano). */
export async function setFeeAssociatePrice(
  associateId: unknown,
  yearValue: unknown,
  monthly: unknown,
  reason: unknown,
): Promise<FeeResult> {
  const parsed = z
    .object({
      associateId: z.uuid(),
      year,
      monthly: z.string().trim(),
      reason: z.string().trim().max(120, "Motivo: no máximo 120 caracteres."),
    })
    .safeParse({ associateId, year: yearValue, monthly, reason });
  if (!parsed.success) return zodFailure(parsed.error, "Dados inválidos.");
  const remove = parsed.data.monthly === "";
  const cents = remove ? null : parseMoneyToCents(parsed.data.monthly);
  if (!remove && (cents === null || cents < 0)) return { error: "Informe o valor mensal (ex.: 40,00)." };
  if (!remove && parsed.data.reason.length < 2) return { error: "Informe o motivo (ex.: irmãos)." };
  const error = await write(FEES, (db) =>
    fees.setAssociatePrice(db, parsed.data.associateId, parsed.data.year, cents, remove ? null : parsed.data.reason),
  );
  return error ? { error } : done(remove ? "Valor individual removido." : "Valor individual salvo.");
}

/** Entrada (ou retorno) e saída do associado: definem os meses cobrados na grade. */
export async function addAssociateMovement(
  associateId: unknown,
  date: unknown,
  kind: unknown,
  reason: unknown,
): Promise<FeeResult> {
  const parsed = z
    .object({
      associateId: z.uuid(),
      date: z.iso.date({ message: "Informe a data." }),
      kind: z.enum(["entrada", "saida"], { message: "Escolha entrada ou saída." }),
      reason: z.string().trim().max(120, "Motivo: no máximo 120 caracteres."),
    })
    .safeParse({ associateId, date, kind, reason });
  if (!parsed.success) return zodFailure(parsed.error, "Dados inválidos.");
  const error = await write(MOVEMENTS, (db) =>
    fees.addMovement(db, parsed.data.associateId, parsed.data.date, parsed.data.kind, parsed.data.reason || null),
  );
  if (error) return { error };
  revalidatePath("/associados", "layout");
  return done(parsed.data.kind === "saida" ? "Saída registrada." : "Entrada registrada.");
}

export async function deleteAssociateMovement(movementId: unknown): Promise<FeeResult> {
  const id = z.uuid().safeParse(movementId);
  if (!id.success) return { error: "Movimentação inválida." };
  const error = await write(MOVEMENTS, (db) => fees.deleteMovement(db, id.data));
  if (error) return { error };
  revalidatePath("/associados", "layout");
  return done("Movimentação removida.");
}

// Devedores ---------------------------------------------------------------------------------

const debtLineSchema = z.object({
  id: z.uuid({ message: "Dívida inválida." }),
  date: z.iso.date({ message: "Informe a data." }),
  amount: z
    .string()
    .trim()
    .transform((value, ctx) => {
      const cents = parseMoneyToCents(value);
      if (cents === null || cents <= 0) {
        ctx.addIssue({ code: "custom", message: "Informe o valor (ex.: 50,00)." });
        return z.NEVER;
      }
      return cents;
    }),
  categoryId: z.uuid({ message: "Escolha a rubrica da dívida (mensalidade, lojinha, atividade…)." }),
  description: z
    .string()
    .trim()
    .min(2, "Descrição: ao menos 2 caracteres.")
    .max(200, "Descrição: no máximo 200 caracteres."),
});

/** Edita uma linha da conta: data, valor, rubrica e descrição (024). */
export async function updateDebtLine(payload: unknown): Promise<FeeResult> {
  const parsed = debtLineSchema.safeParse(payload);
  if (!parsed.success) return zodFailure(parsed.error, "Dados inválidos.");
  const { id, date, amount, categoryId, description } = parsed.data;
  const error = await write(DEBTS, (db) =>
    debts.updateLine(db, { id, date, amountCents: amount, categoryId, description }),
  );
  return error ? { error } : done("Dívida salva.");
}

/** Acordo de pagamento da conta do associado (024). */
export async function setDebtAgreement(associateId: unknown, agreement: unknown): Promise<FeeResult> {
  const id = z.uuid().safeParse(associateId);
  const text = z
    .string()
    .trim()
    .max(300, "Acordo: no máximo 300 caracteres.")
    .safeParse(agreement ?? "");
  if (!id.success) return { error: "Associado inválido." };
  if (!text.success) return { ...zodFailure(text.error, "Acordo inválido."), field: "agreement" };
  const error = await write(DEBTS, (db, groupId) => debts.setAgreement(db, groupId, id.data, text.data || null));
  return error ? { error } : done("Acordo salvo.");
}

export async function deleteDebt(debtId: unknown): Promise<FeeResult> {
  const id = z.uuid().safeParse(debtId);
  if (!id.success) return { error: "Dívida inválida." };
  const error = await write(DEBTS, (db) => debts.remove(db, id.data));
  return error ? { error } : done("Dívida excluída.");
}
