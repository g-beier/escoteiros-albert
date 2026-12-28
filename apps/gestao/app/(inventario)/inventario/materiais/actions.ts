"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { DataError } from "@/lib/server/db";
import {
  BULK_ACTIONS,
  type BulkAction,
  type BulkTarget,
  type EntryInput,
  type MergeCandidate,
} from "@/lib/inventory/model";
import type { Condition, Origin, Tracking, WriteOffReason } from "@/lib/inventory/vocabulary";
import { variantRows, type VariantRow, type VariantSave } from "@/lib/inventory/variants";
import { parseMoneyToCents } from "@/lib/money";
import { locationOptions } from "@/lib/inventory/locations";
import * as locations from "@/lib/server/inventory/locations";
import * as families from "@/lib/server/inventory/families";
import * as materials from "@/lib/server/inventory/materials";
import type { Permission } from "@/lib/permissions";
import { canOpenVariants, stockPermissions } from "@/lib/inventory/access";
import { inventoryReaderOrError, memberOrError, permissionOrError } from "@/lib/server/session";

// Validação dos formulários aqui; as escritas são as funções inventory_* (lib/server/inventory/materials.ts),
// auditadas, e as do chefe ficam para revisar.

const CONDITIONS: Condition[] = ["novo", "bom", "regular", "ruim", "manutencao", "inservivel"];
const ORIGINS: Origin[] = ["compra", "doacao", "fabricacao", "nao_informada"];
const REASONS: WriteOffReason[] = ["perda", "extravio", "descarte", "doacao", "consumo"];

const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const optional = (data: FormData, key: string) => text(data, key) || null;
const id = (data: FormData, key: string) => {
  const value = text(data, key);
  if (!/^[0-9a-f-]{36}$/i.test(value)) throw new InputError("Registro inválido. Recarregue a página.");
  return value;
};
const optionalId = (data: FormData, key: string) => (text(data, key) ? id(data, key) : null);
function integer(data: FormData, key: string, label: string): number;
function integer(data: FormData, key: string, label: string, required: false): number | null;
function integer(data: FormData, key: string, label: string, required = true) {
  const value = text(data, key);
  if (!value) {
    if (required) throw new InputError(`Informe ${label}.`, key);
    return null;
  }
  if (!/^\d+$/.test(value))
    throw new InputError(`${label[0].toUpperCase()}${label.slice(1)} deve ser um número inteiro.`, key);
  return Number(value);
}
function cents(data: FormData, key: string) {
  const value = text(data, key);
  if (!value) return null;
  const parsed = parseMoneyToCents(value, { allowNegative: false });
  if (parsed === null) throw new InputError("Valor inválido. Use o formato 12,50.", key);
  return parsed;
}
function date(data: FormData, key: string) {
  const value = text(data, key);
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new InputError("Data inválida.", key);
  return value;
}
function oneOf<T extends string>(data: FormData, key: string, values: T[], fallback: T | null = null): T | null {
  const value = text(data, key);
  if (!value) return fallback;
  if (!values.includes(value as T)) throw new InputError("Opção inválida.", key);
  return value as T;
}
function reason(data: FormData) {
  const value = oneOf(data, "reason", REASONS);
  if (!value) throw new InputError("Escolha o motivo da baixa.", "reason");
  return value;
}

const entry = (data: FormData): EntryInput => ({
  unitValueCents: cents(data, "value"),
  acquiredOn: date(data, "acquiredOn"),
  origin: oneOf(data, "origin", ORIGINS, "nao_informada"),
  supplier: optional(data, "supplier"),
  invoice: optional(data, "invoice"),
  notes: optional(data, "notes"),
});

/** Registra no estoque (ou a venda, com `permission`) e atualiza a lista, o material e o resumo. */
function record(
  data: FormData,
  work: (db: Parameters<typeof materials.addLot>[0]) => Promise<string>,
  permission: Permission = "inventario:movimentar",
) {
  return runAction(
    () => permissionOrError(permission),
    async ({ db }) => {
      const message = await work(db);
      const materialId = text(data, "materialId");
      revalidatePath("/inventario/materiais");
      if (materialId) revalidatePath(`/inventario/materiais/${materialId}`);
      revalidatePath("/inventario");
      return message;
    },
  );
}

const materialsEditorOrError = () => permissionOrError("inventario:editar-materiais");
const NO_MERGE = "Você não tem permissão para unificar materiais.";

/** Peças de uma vez no cadastro (entram sem etiqueta). */
const MAX_UNITS_ON_CREATE = 50;

/** Primeira entrada pedida no cadastro, já validada (antes de gravar o material). */
function firstEntry(formData: FormData, tracking: Tracking) {
  const locationId = optionalId(formData, "locationId");
  if (!locationId) throw new InputError("Escolha a divisão da primeira entrada.", "locationId");
  const quantity = integer(formData, "quantity", "a quantidade");
  if (quantity < 1) throw new InputError("A quantidade deve ser pelo menos 1.", "quantity");
  if (tracking === "unit" && quantity > MAX_UNITS_ON_CREATE)
    throw new InputError(`No cadastro, registre até ${MAX_UNITS_ON_CREATE} peças; as demais, no detalhe do material.`);
  return {
    locationId,
    quantity,
    condition: oneOf(formData, "condition", CONDITIONS),
    expiresOn: date(formData, "expiresOn"),
    ...entry(formData),
  };
}

/** Nome repetido: o material que já existe e se dá para unificar o que está sendo editado nele. */
export type MaterialDuplicate = MergeCandidate & {
  /** Editando (não cadastrando), mesmo controle e quem configura o Inventário. */
  canMerge: boolean;
  /** Por que não dá para unificar, quando editando. */
  blocked?: string;
};
export type MaterialSaveResult = ActionResult & { duplicate?: MaterialDuplicate };

/**
 * Edição na lista confirma no diálogo; cadastro e edição em página própria voltam ao detalhe.
 * No cadastro, com "Registrar a primeira entrada", grava também um lote (por quantidade) ou as peças (por peça).
 * Nome repetido não grava: devolve o material existente (`duplicate`) para o formulário oferecer unificar ou abri-lo.
 */
export async function saveMaterial(_previous: MaterialSaveResult, formData: FormData): Promise<MaterialSaveResult> {
  let savedId = "";
  const result = await runAction(materialsEditorOrError, async ({ db, groupId, can }) => {
    const tracking = oneOf<Tracking>(formData, "tracking", ["unit", "lot"]);
    if (!tracking) throw new InputError("Escolha se o material é controlado por peça ou por quantidade.", "tracking");
    const id = optionalId(formData, "id");
    const twin = await materials.findByName(db, groupId, text(formData, "name"), id);
    if (twin) {
      const blocked = !id
        ? undefined
        : !can("inventario:configurar")
          ? NO_MERGE
          : twin.tracking !== tracking
            ? "Os dois têm controles diferentes (por peça e por quantidade): converta um deles antes."
            : undefined;
      const duplicate: MaterialSaveResult = {
        error: `Já existe o material “${twin.name}”.`,
        field: "name",
        duplicate: { ...twin, canMerge: !!id && !blocked, blocked },
      };
      return duplicate;
    }
    const stock = !id && formData.get("withStock") === "on" ? firstEntry(formData, tracking) : null;
    savedId = await materials.save(db, groupId, {
      id,
      familyId: optionalId(formData, "familyId"),
      name: text(formData, "name"),
      tracking,
      consumable: tracking === "lot" && formData.get("consumable") === "on",
      minimumQuantity: integer(formData, "minimum", "o estoque mínimo", false),
      description: optional(formData, "description"),
      active: formData.get("active") !== "off",
    });
    revalidatePath("/inventario/materiais");
    revalidatePath(`/inventario/materiais/${savedId}`);
    revalidatePath("/inventario");
    if (!stock) return;
    // O material já existe: uma falha aqui não o desfaz, só avisa (a entrada pode ser feita no detalhe).
    try {
      if (tracking === "lot") {
        await materials.addLot(db, { materialId: savedId, ...stock });
      } else {
        for (let i = 0; i < stock.quantity; i++) {
          await materials.addUnit(db, {
            materialId: savedId,
            ...stock,
            tag: null,
            legacyCode: null,
            description: null,
          });
        }
      }
    } catch (error) {
      if (!(error instanceof DataError)) throw error;
      savedId = "";
      throw new DataError(
        `Material cadastrado, mas a primeira entrada falhou: ${error.message} Registre-a no detalhe do material.`,
      );
    }
  });
  if (result.error || !savedId) return result;
  if (text(formData, "id") && formData.get("inline") === "1") {
    return { success: "Cadastro do material salvo." };
  }
  redirect(`/inventario/materiais/${savedId}`);
}

export async function addLot(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    const { merged } = await materials.addLot(db, {
      materialId: id(formData, "materialId"),
      locationId: optionalId(formData, "locationId"),
      quantity: integer(formData, "quantity", "a quantidade"),
      condition: oneOf(formData, "condition", CONDITIONS),
      expiresOn: date(formData, "expiresOn"),
      variant: optional(formData, "variant"),
      ...entry(formData),
      ...sale(formData),
    });
    return merged ? "Somado ao lote igual que já existia." : "Lote adicionado.";
  });
}

/** Lojinha (021): "À venda" e preço do lote (campos só para quem define preços; a função SQL confere de novo). */
function sale(formData: FormData) {
  const forSale = formData.get("forSale") === "on";
  return { forSale, salePriceCents: forSale ? cents(formData, "salePrice") : null };
}

/** Lojinha (021): põe à venda, muda o preço ou tira da venda o lote inteiro ou parte dele. */
export async function setLotSale(_previous: ActionResult, formData: FormData) {
  return record(
    formData,
    async (db) => {
      const { forSale, salePriceCents } = sale(formData);
      await materials.setLotSale(
        db,
        id(formData, "lotId"),
        forSale,
        salePriceCents,
        integer(formData, "quantity", "a quantidade"),
      );
      return forSale ? "Lote à venda na Lojinha." : "Lote retirado da venda.";
    },
    "lojinha:definir-precos",
  );
}

export async function addUnit(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.addUnit(db, {
      materialId: id(formData, "materialId"),
      locationId: optionalId(formData, "locationId"),
      tag: optional(formData, "tag"),
      legacyCode: optional(formData, "legacyCode"),
      description: optional(formData, "description"),
      condition: oneOf(formData, "condition", CONDITIONS),
      ...entry(formData),
    });
    return "Peça adicionada.";
  });
}

export async function transferLot(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.transferLot(
      db,
      id(formData, "lotId"),
      optionalId(formData, "locationId"),
      integer(formData, "quantity", "a quantidade"),
      optional(formData, "notes"),
    );
    return "Lote transferido.";
  });
}

export async function transferUnit(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.transferUnit(
      db,
      id(formData, "unitId"),
      optionalId(formData, "locationId"),
      optional(formData, "notes"),
    );
    return "Peça transferida.";
  });
}

export async function setLotCondition(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.setLotCondition(
      db,
      id(formData, "lotId"),
      oneOf(formData, "condition", CONDITIONS),
      integer(formData, "quantity", "a quantidade"),
      optional(formData, "notes"),
    );
    return "Condição registrada.";
  });
}

export async function setUnitCondition(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.setUnitCondition(
      db,
      id(formData, "unitId"),
      oneOf(formData, "condition", CONDITIONS),
      optional(formData, "notes"),
    );
    return "Condição registrada.";
  });
}

export async function adjustLot(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.adjustLot(
      db,
      id(formData, "lotId"),
      integer(formData, "quantity", "a quantidade contada"),
      optional(formData, "notes"),
    );
    return "Contagem ajustada.";
  });
}

/** Permissão de cada ação em massa; `inventory_bulk` confere a mesma. */
const BULK_PERMISSION: Record<BulkAction, Permission> = {
  transferir: "inventario:movimentar",
  condicao: "inventario:movimentar",
  baixa: "inventario:movimentar",
  familia: "inventario:editar-materiais",
  consumivel: "inventario:editar-materiais",
  venda: "lojinha:definir-precos",
};

/**
 * Edição em massa da lista de Materiais. `targets`: JSON com as linhas `"material|divisão"` (divisão vazia = sem
 * estoque). Ações de estoque (transferir, condição, baixa) mexem em tudo o que o material tem naquela divisão;
 * família e consumível valem para o material inteiro.
 */
export async function bulkEdit(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(memberOrError, async ({ db, groupId, can }) => {
    const action = oneOf<BulkAction>(formData, "action", [...BULK_ACTIONS]);
    if (!action) throw new InputError("Escolha a ação.");
    if (!can(BULK_PERMISSION[action])) throw new InputError("Você não tem permissão para esta alteração.");
    let keys: unknown;
    try {
      keys = JSON.parse(text(formData, "targets") || "[]");
    } catch {
      keys = null;
    }
    const uuid = /^[0-9a-f-]{36}$/i;
    if (!Array.isArray(keys) || !keys.length) throw new InputError("Selecione pelo menos um material.");
    const targets: BulkTarget[] = keys.map((key) => {
      const [materialId = "", locationId = ""] = String(key).split("|");
      if (!uuid.test(materialId) || (locationId && !uuid.test(locationId)))
        throw new InputError("Seleção inválida. Recarregue a página.");
      return { materialId, locationId: locationId || null };
    });
    const stock = action === "transferir" || action === "condicao" || action === "baixa" || action === "venda";
    if (stock && !targets.some((t) => t.locationId)) throw new InputError("As linhas escolhidas não têm estoque.");
    const args: Record<string, string | boolean | null> =
      action === "transferir"
        ? { to_location_id: id(formData, "locationId") }
        : action === "condicao"
          ? {
              condition:
                oneOf(formData, "condition", CONDITIONS) ??
                (() => {
                  throw new InputError("Escolha a condição.");
                })(),
            }
          : action === "baixa"
            ? { reason: reason(formData) }
            : action === "familia"
              ? { family_id: optionalId(formData, "familyId") }
              : action === "venda"
                ? {
                    value: (() => {
                      const v = text(formData, "forSale");
                      if (v !== "sim" && v !== "nao") throw new InputError("Escolha se fica à venda.");
                      return v === "sim";
                    })(),
                  }
                : {
                    value: (() => {
                      const v = text(formData, "consumable");
                      if (v !== "sim" && v !== "nao") throw new InputError("Escolha consumível ou não.");
                      return v === "sim";
                    })(),
                  };
    const changed = await materials.bulk(db, groupId, action, targets, args, optional(formData, "notes"));
    revalidatePath("/inventario/materiais");
    revalidatePath("/inventario");
    const what =
      action === "venda"
        ? changed === 1
          ? "lote"
          : "lotes"
        : stock
          ? changed === 1
            ? "lote ou peça"
            : "lotes ou peças"
          : changed === 1
            ? "material"
            : "materiais";
    return changed ? `${BULK_DONE[action]}: ${changed} ${what}.` : "Nada mudou: as linhas escolhidas já estavam assim.";
  });
}

const BULK_DONE: Record<BulkAction, string> = {
  transferir: "Transferido",
  condicao: "Condição registrada",
  baixa: "Baixa registrada",
  familia: "Família alterada",
  consumivel: "Consumível alterado",
  venda: "Lojinha atualizada",
};

/** Ficha operacional da lista. O histórico continua na rota do material. */
export async function loadMaterialSheet(materialId: string) {
  const member = await inventoryReaderOrError();
  if ("error" in member) return { error: member.error } as const;
  if (typeof materialId !== "string" || !/^[0-9a-f-]{36}$/i.test(materialId)) {
    return { error: "Registro inválido. Recarregue a página." } as const;
  }
  const { db, groupId } = member;
  const can = stockPermissions(member);
  const material = await materials.get(db, groupId, materialId);
  if (!material) return { error: "Material não encontrado." } as const;
  const isLot = material.tracking === "lot";
  const [paths, lots, units, edit, nextTag] = await Promise.all([
    locations.listPaths(db, groupId),
    isLot ? materials.lots(db, materialId) : [],
    isLot ? [] : materials.units(db, materialId),
    can.edit ? materials.getForEdit(db, groupId, materialId) : null,
    !isLot && material.family_id && can.move ? materials.nextTag(db, material.family_id) : null,
  ]);
  const pathOf = new Map(paths.map((row) => [row.id, row.path]));
  const withPath = <T extends { location_id: string }>(rows: T[]) =>
    rows
      .map((row) => ({ ...row, path: pathOf.get(row.location_id) ?? "—" }))
      .sort((a, b) => a.path.localeCompare(b.path, "pt-BR"));
  return {
    material,
    lots: withPath(lots),
    units: withPath(units),
    locations: locationOptions(paths),
    can,
    nextTag,
    edit: edit && { ...edit, families: await families.listOptions(db, groupId, edit.material.family_id) },
  };
}

/**
 * Unifica `dropId` em `keepId`: lotes, peças, contagens e histórico passam como estão; `dropId` é excluído.
 * Devolve o endereço do material que fica, para onde a tela vai.
 */
export async function mergeMaterials(keepId: string, dropId: string): Promise<ActionResult & { href?: string }> {
  const uuid = /^[0-9a-f-]{36}$/i;
  // runAction devolve o objeto de `work` como está (com o `href`)
  return runAction(
    () => permissionOrError("inventario:configurar", NO_MERGE),
    async ({ db }) => {
      if (!uuid.test(keepId) || !uuid.test(dropId)) throw new InputError("Registro inválido. Recarregue a página.");
      const name = await materials.merge(db, keepId, dropId);
      revalidatePath("/inventario/materiais");
      revalidatePath(`/inventario/materiais/${keepId}`);
      revalidatePath("/inventario");
      return { success: `“${name}” unificado neste material.`, href: `/inventario/materiais/${keepId}` };
    },
  ) as Promise<ActionResult & { href?: string }>;
}

/** Ações em lote: os materiais marcados (`materials`, JSON) passam para `keepId`, com lotes e peças como estão. */
export async function bulkMergeMaterials(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("inventario:configurar", NO_MERGE),
    async ({ db }) => {
      const uuid = /^[0-9a-f-]{36}$/i;
      const keepId = text(formData, "keepId");
      let ids: unknown;
      try {
        ids = JSON.parse(text(formData, "materials"));
      } catch {
        ids = null;
      }
      if (!uuid.test(keepId)) throw new InputError("Escolha o material que fica.", "keepId");
      if (!Array.isArray(ids) || !ids.every((value) => typeof value === "string" && uuid.test(value)))
        throw new InputError("Seleção inválida. Recarregue a página.");
      const drops = [...new Set(ids as string[])].filter((value) => value !== keepId);
      if (!drops.length) throw new InputError("Marque linhas de pelo menos dois materiais.");
      const merged = await materials.mergeMany(db, keepId, drops);
      revalidatePath("/inventario/materiais");
      revalidatePath(`/inventario/materiais/${keepId}`);
      revalidatePath("/inventario");
      return merged === 1 ? "1 material unificado." : `${merged} materiais unificados.`;
    },
  );
}

export async function convertMaterialToUnits(_previous: ActionResult, formData: FormData) {
  return record(
    formData,
    async (db) => {
      const materialId = id(formData, "materialId");
      const expected: Record<string, [string, number]> = Object.fromEntries(
        formData.getAll("lot").map((value) => {
          const [lotId, locationId, quantity, extra] = String(value).split("|");
          const uuid = /^[0-9a-f-]{36}$/i;
          const count = Number(quantity);
          if (
            extra !== undefined ||
            !uuid.test(lotId) ||
            !uuid.test(locationId) ||
            !Number.isSafeInteger(count) ||
            count <= 0
          ) {
            throw new InputError("Conferência inválida. Reabra a ficha e tente novamente.");
          }
          return [lotId, [locationId, count]];
        }),
      );
      const converted = await materials.convertToUnits(db, materialId, expected);
      return converted === 1
        ? "Material convertido. 1 peça criada."
        : `Material convertido. ${converted ?? 0} peças criadas.`;
    },
    "inventario:editar-materiais",
  );
}

export async function writeOffLot(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.writeOffLot(
      db,
      id(formData, "lotId"),
      integer(formData, "quantity", "a quantidade"),
      reason(formData),
      optional(formData, "notes"),
    );
    return "Baixa registrada.";
  });
}

export async function writeOffUnit(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.writeOffUnit(db, id(formData, "unitId"), reason(formData), optional(formData, "notes"));
    return "Baixa registrada.";
  });
}

export async function updateLot(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.updateLot(db, {
      lotId: id(formData, "lotId"),
      expiresOn: date(formData, "expiresOn"),
      variant: optional(formData, "variant"),
      ...entry(formData),
    });
    return "Dados do lote salvos.";
  });
}

export async function updateUnit(_previous: ActionResult, formData: FormData) {
  return record(formData, async (db) => {
    await materials.updateUnit(db, {
      unitId: id(formData, "unitId"),
      tag: optional(formData, "tag"),
      legacyCode: optional(formData, "legacyCode"),
      description: optional(formData, "description"),
      ...entry(formData),
    });
    return "Dados da peça salvos.";
  });
}

/** Ordem dos materiais de uma divisão (tela Ordenar): a lista inteira, na ordem da tela. */
export async function orderMaterials(locationId: string, materialIds: string[]): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("inventario:configurar", "Você não tem permissão para ordenar os materiais."),
    async ({ db }) => {
      const uuid = /^[0-9a-f-]{36}$/i;
      if (!uuid.test(locationId) || !materialIds.every((value) => uuid.test(value)))
        throw new InputError("Registro inválido. Recarregue a página.");
      await materials.orderMaterials(db, locationId, materialIds);
      revalidatePath("/inventario/materiais");
      return "Ordem salva.";
    },
  );
}

/** Lojinha do material: quem ordena as variações ou define preços; `inventory_save_variants` confere cada parte. */
async function variantsEditorOrError() {
  const member = await memberOrError();
  if ("error" in member || canOpenVariants(stockPermissions(member))) return member;
  return { error: "Você não tem permissão para mudar a Lojinha." };
}

/** Linhas do diálogo Lojinha do material: variações com saldo ou com posição gravada, na ordem atual. */
export async function loadVariants(materialId: string): Promise<{ rows: VariantRow[] } | { error: string }> {
  const member = await variantsEditorOrError();
  if ("error" in member) return { error: member.error };
  if (typeof materialId !== "string" || !/^[0-9a-f-]{36}$/i.test(materialId))
    return { error: "Registro inválido. Recarregue a página." };
  const [lots, positions] = await Promise.all([
    materials.lots(member.db, materialId),
    materials.variantPositions(member.db, materialId),
  ]);
  return { rows: variantRows(lots, positions) };
}

/** Ordem das variações e venda das mexidas, de uma vez (diálogo Lojinha). */
export async function saveVariants(materialId: string, items: VariantSave[]): Promise<ActionResult> {
  return runAction(variantsEditorOrError, async ({ db }) => {
    if (!/^[0-9a-f-]{36}$/i.test(materialId) || !Array.isArray(items) || items.length > 200)
      throw new InputError("Registro inválido. Recarregue a página.");
    const clean = items.map((item) => {
      const variant = typeof item?.variant === "string" ? item.variant.trim() || null : null;
      const forSale = typeof item?.forSale === "boolean" ? item.forSale : null;
      const priceCents =
        forSale && Number.isSafeInteger(item.priceCents) && (item.priceCents as number) >= 0 ? item.priceCents : null;
      if (forSale && priceCents === null)
        throw new InputError(`Informe o preço de venda de ${variant ?? "Sem variação"}.`);
      return { variant, forSale, priceCents };
    });
    await materials.saveVariants(db, materialId, clean);
    revalidatePath("/inventario/materiais");
    revalidatePath(`/inventario/materiais/${materialId}`);
    return "Lojinha salva.";
  });
}
