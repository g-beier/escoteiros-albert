"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { z } from "zod";
import { InputError, runAction, zodFailure } from "@/lib/action";
import { isScoutBranch } from "@/lib/associates/model";
import { QUICK_DONE, type QuickKind } from "@/lib/inventory/quick";
import { quickDoneHref } from "@/lib/quick";
import {
  CONDITION_LABELS,
  MANUAL_WRITE_OFF_LABELS,
  type Condition,
  type Tracking,
  type WriteOffReason,
} from "@/lib/inventory/vocabulary";
import * as associates from "@/lib/server/associates/associates";
import * as entries from "@/lib/server/finance/entries";
import * as quick from "@/lib/server/inventory/quick";
import { permissionOrError } from "@/lib/server/session";
import * as submissions from "@/lib/server/submissions";

// Registro rápido comum (/rapido, celular): validação aqui; gravação por inventory_quick (045),
// create_quick_ledger_entry e associates_create_quick (049). Tudo fica para revisar, mesmo do gestor ou do
// administrador. Depois de gravar, volta para o registro rápido com a confirmação.

const UUID = /^[0-9a-f-]{36}$/i;
const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const optional = (data: FormData, key: string) => text(data, key) || null;
function id(data: FormData, key: string, message: string) {
  const value = text(data, key);
  if (!UUID.test(value)) throw new InputError(message, key);
  return value;
}
function quantity(data: FormData, key = "quantity", min = 1) {
  const value = text(data, key);
  if (!/^\d+$/.test(value) || Number(value) < min)
    throw new InputError(min === 0 ? "Informe a quantidade contada." : "Informe uma quantidade de pelo menos 1.", key);
  return Number(value);
}
function oneOf<T extends string>(data: FormData, key: string, labels: Record<T, string>, message: string): T {
  const value = text(data, key);
  if (!(value in labels)) throw new InputError(message, key);
  return value as T;
}
const optionalCondition = (data: FormData) =>
  text(data, "condition") ? oneOf<Condition>(data, "condition", CONDITION_LABELS, "Condição inválida.") : null;
function date(data: FormData, key: string) {
  const value = text(data, key);
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new InputError("Data inválida.", key);
  return value;
}

/** Item escolhido: `lot:<id>` ou `unit:<id>`. */
function item(data: FormData) {
  const [kind, value] = text(data, "item").split(":");
  if ((kind !== "lot" && kind !== "unit") || !UUID.test(value ?? ""))
    throw new InputError("Escolha o lote ou a peça.", "item");
  return { kind, id: value } as const;
}

function build(kind: QuickKind, data: FormData, groupId: string): quick.QuickAction {
  const notes = optional(data, "notes");
  switch (kind) {
    case "retirar": {
      const target = item(data);
      const reason = oneOf<Exclude<WriteOffReason, "venda">>(
        data,
        "reason",
        MANUAL_WRITE_OFF_LABELS,
        "Escolha o motivo da retirada.",
      );
      return target.kind === "lot"
        ? { action: "write_off_lot", lot_id: target.id, quantity: quantity(data), reason, notes }
        : { action: "write_off_unit", unit_id: target.id, reason, notes };
    }
    case "entrada": {
      const materialId = id(data, "materialId", "Material inválido. Recarregue a página.");
      const locationId = id(data, "locationId", "Escolha a divisão.");
      return text(data, "tracking") === "unit"
        ? {
            action: "add_unit",
            material_id: materialId,
            location_id: locationId,
            tag: optional(data, "tag"),
            condition: optionalCondition(data),
            notes,
          }
        : {
            action: "add_lot",
            material_id: materialId,
            location_id: locationId,
            quantity: quantity(data),
            condition: optionalCondition(data),
            expires_on: date(data, "expiresOn"),
            variant: optional(data, "variant"),
            notes,
          };
    }
    case "condicao": {
      const target = item(data);
      const condition = oneOf<Condition>(data, "condition", CONDITION_LABELS, "Escolha a nova condição.");
      return target.kind === "lot"
        ? { action: "set_lot_condition", lot_id: target.id, condition, quantity: quantity(data), notes }
        : { action: "set_unit_condition", unit_id: target.id, condition, notes };
    }
    case "transferir": {
      const target = item(data);
      const to = id(data, "locationId", "Escolha a divisão de destino.");
      return target.kind === "lot"
        ? { action: "transfer_lot", lot_id: target.id, to_location_id: to, quantity: quantity(data), notes }
        : { action: "transfer_unit", unit_id: target.id, to_location_id: to, notes };
    }
    case "ajustar": {
      const target = item(data);
      if (target.kind !== "lot")
        throw new InputError("Peças não têm contagem: use “Retirar / consumir” ou “Mudar condição”.");
      if (!notes) throw new InputError("Explique o ajuste na observação.", "notes");
      return { action: "adjust_lot", lot_id: target.id, quantity: quantity(data, "quantity", 0), notes };
    }
    case "novo": {
      const tracking = text(data, "tracking") === "unit" ? "unit" : ("lot" satisfies Tracking);
      const familyId = optional(data, "familyId");
      if (familyId && !UUID.test(familyId)) throw new InputError("Família inválida.", "familyId");
      const count = tracking === "unit" ? 1 : quantity(data);
      return {
        action: "new_material",
        group_id: groupId,
        name: text(data, "name"),
        tracking,
        consumable: tracking === "lot" && data.get("consumable") === "on",
        family_id: familyId,
        location_id: id(data, "locationId", "Escolha a divisão."),
        quantity: count,
        condition: optionalCondition(data),
        expires_on: tracking === "lot" ? date(data, "expiresOn") : null,
        tag: tracking === "unit" ? optional(data, "tag") : null,
        notes,
      };
    }
  }
}

/** Ações do inventário que podem vir da fila sem sinal, com o tipo do envio guardado (029, 030). */
const QUEUED_INVENTORY: Partial<Record<QuickKind, submissions.SubmissionKind>> = {
  retirar: "retirada",
  novo: "material",
};

/**
 * Grava uma ação do inventário (`kind` no campo oculto). Com `clientKey` (retirada ou material novo, também vindos da
 * fila sem sinal), um reenvio da mesma chave não grava de novo. Devolve o material (o criado, em "novo").
 */
async function recordInventory(formData: FormData): Promise<ActionResult & { materialId?: string; kind?: QuickKind }> {
  const kind = text(formData, "kind") as QuickKind;
  if (!(kind in QUICK_DONE)) return { error: "Ação inválida. Recarregue a página." };
  const clientKey = text(formData, "clientKey");
  const submission = QUEUED_INVENTORY[kind];
  if (clientKey && (!submission || !UUID.test(clientKey))) return { error: "Envio inválido." };
  let materialId = text(formData, "materialId");
  const result = await runAction(
    () => permissionOrError(kind === "novo" ? "inventario:editar-materiais" : "inventario:movimentar"),
    async ({ db, groupId }) => {
      const sent = clientKey && submission ? await submissions.previous(db, groupId, clientKey, submission) : null;
      if (sent) {
        materialId = sent;
        return;
      }
      const created = await quick.record(db, build(kind, formData, groupId));
      if (kind === "novo" && created) materialId = created;
      if (clientKey && submission) await submissions.remember(db, groupId, clientKey, submission, materialId);
      revalidatePath("/inventario", "layout");
      revalidatePath("/");
    },
  );
  return result.error ? result : { materialId, kind };
}

/** Inventário: grava e volta para o registro rápido com a confirmação. */
export async function quickRecord(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const result = await recordInventory(formData);
  if (result.error) return result;
  redirect(quickDoneHref(result.kind!, result.materialId));
}

const toFormData = (entries: [string, string][]) => {
  const formData = new FormData();
  for (const [key, value] of entries) formData.append(key, value);
  return formData;
};

/** Reenvio da fila sem sinal (retirada, material novo): grava sem sair da tela em que a pessoa está. */
export async function replayInventory(entries: [string, string][]): Promise<ActionResult> {
  const result = await recordInventory(toFormData(entries));
  return result.error ? { error: result.error, field: result.field } : { success: "Enviado." };
}

const quickEntrySchema = z.object({
  date: z.iso.date("Informe a data."),
  name: z
    .string()
    .trim()
    .min(2, "Informe o nome do lançamento (quem pagou ou recebeu).")
    .max(200, "Nome do lançamento: no máximo 200 caracteres."),
  paymentMethodId: z.uuid("Escolha a forma de pagamento."),
  totalCents: z
    .number()
    .int()
    .refine((value) => value !== 0, "Informe o valor."),
  description: z.string().trim().max(200, "Descrição: no máximo 200 caracteres.").nullable(),
  notes: z.string().trim().max(2000, "Observações: no máximo 2.000 caracteres.").nullable(),
  /** Chave do envio gerada no aparelho (fila sem sinal): reenviar com a mesma chave não cria outro lançamento. */
  clientKey: z.uuid().optional(),
});

/**
 * Financeiro: lançamento só como receita ou despesa (rubrica raiz pelo sinal do valor; quem revisa classifica); a conta é
 * a padrão da forma de pagamento (ou "A definir"). Devolve o id para o navegador anexar o comprovante antes de voltar.
 */
export async function quickEntry(payload: unknown): Promise<{ error?: string; id?: string }> {
  const parsed = quickEntrySchema.safeParse(payload);
  if (!parsed.success) return zodFailure(parsed.error, "Dados inválidos.");
  let id = "";
  const result = await runAction(
    () => permissionOrError("financeiro:lancar", "Sem permissão para registrar lançamentos."),
    async ({ db, groupId }) => {
      const { clientKey, ...input } = parsed.data;
      if (clientKey) {
        const sent = await submissions.previous(db, groupId, clientKey, "lancamento");
        if (sent) {
          id = sent;
          return;
        }
      }
      const kind = input.totalCents > 0 ? "receita" : "despesa";
      const categoryId = await entries.rootCategory(db, groupId, kind);
      if (!categoryId)
        throw new InputError(
          `A rubrica ${kind === "receita" ? "1 Receitas" : "2 Despesas"} não está ativa: fale com o administrador do Financeiro.`,
        );
      id = await entries.createQuick(db, groupId, {
        ...input,
        categoryId,
        description: input.description || null,
        notes: input.notes || null,
      });
      if (clientKey) await submissions.remember(db, groupId, clientKey, "lancamento", id);
      revalidatePath("/", "layout");
    },
  );
  return result.error ? { error: result.error } : { id };
}

/**
 * Associados: o cadastro do formulário normal, para quem revisa. Com `clientKey` (também vindo da fila sem sinal), um
 * reenvio da mesma chave devolve o cadastro já criado.
 */
async function recordAssociate(formData: FormData): Promise<ActionResult & { savedId?: string }> {
  const clientKey = text(formData, "clientKey");
  if (clientKey && !UUID.test(clientKey)) return { error: "Envio inválido." };
  let savedId = "";
  const result = await runAction(
    () => permissionOrError("associados:editar-cadastro"),
    async ({ db, groupId }) => {
      const sent = clientKey ? await submissions.previous(db, groupId, clientKey, "associado") : null;
      if (sent) {
        savedId = sent;
        return;
      }
      const name = text(formData, "name");
      if (name.length < 2 || name.length > 120) throw new InputError("Informe o nome (2 a 120 caracteres).");
      const branch = text(formData, "branch");
      if (!isScoutBranch(branch)) throw new InputError("Escolha o ramo, a seção ou a equipe.");
      const optionalId = (key: string) => {
        const value = optional(formData, key);
        if (value && !UUID.test(value)) throw new InputError("Seção ou patrulha inválida. Recarregue a página.");
        return value;
      };
      const notes = optional(formData, "notes");
      if (notes && notes.length > 500) throw new InputError("Observações: no máximo 500 caracteres.");
      savedId = await associates.createQuick(db, groupId, {
        name,
        branch,
        sectionId: optionalId("sectionId"),
        patrolId: optionalId("patrolId"),
        notes,
        birthDate: date(formData, "birthDate"),
        promiseDate: date(formData, "promiseDate"),
        joinedOn: date(formData, "joinedOn"),
      });
      if (clientKey) await submissions.remember(db, groupId, clientKey, "associado", savedId);
      revalidatePath("/associados", "layout");
      revalidatePath("/");
    },
  );
  return result.error ? result : { savedId };
}

export async function quickAssociate(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const result = await recordAssociate(formData);
  if (result.error || !result.savedId) return result;
  redirect(quickDoneHref("associado", result.savedId));
}

/** Reenvio da fila sem sinal (associado novo). */
export async function replayAssociate(entries: [string, string][]): Promise<ActionResult> {
  const result = await recordAssociate(toFormData(entries));
  return result.error ? { error: result.error, field: result.field } : { success: "Enviado." };
}
