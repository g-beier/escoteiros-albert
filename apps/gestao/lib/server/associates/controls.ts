import {
  sortAudiences,
  controlValueKind,
  type ControlItem,
  type ControlItemKind,
  type ControlStatus,
  type ControlStatusRow,
  type ControlValueKind,
  type Directorate,
  type ItemAudience,
} from "@/lib/associates/controls";
import { DataError, type Db } from "@/lib/server/db";
import { rows, rpc, run } from "@/lib/server/pg/db";

// Controle de dados pessoais (041): leituras de `control_items`, `control_item_audiences` e `control_status_rows`;
// escritas só pelas funções auditadas control_item_* e control_status_* (conferem `can_manage_associates`).

const ITEM_COLUMNS =
  "id, name, kind, value_kind, directorate, validity_months, remove_on_leave, removal_hint, removal_url, active, position";
const STATUS_COLUMNS =
  "associate_id, relative_id, item_id, status, effective_status, status_date, valid_until, value_year, note, updated_at";

/** Itens de controle do grupo (ativos e inativos), na ordem escolhida, com os públicos e o valor inicial de cada um. */
export async function items(db: Db, groupId: string): Promise<ControlItem[]> {
  const { list, audiences } = await run(db, async (sql) => {
    const [list, audiences] = await Promise.all([
      sql`select ${sql.unsafe(ITEM_COLUMNS)} from public.control_items where group_id = ${groupId} order by position, name`,
      sql`select item_id, audience, initial_status from public.control_item_audiences where group_id = ${groupId} limit 10000`,
    ]);
    return {
      list: [...list].map((row) => {
        try {
          return {
            ...(row as Omit<ControlItem, "audiences">),
            value_kind: controlValueKind(row.value_kind),
          };
        } catch (error) {
          console.error("item de controle", error);
          throw new DataError(
            `O item de controle "${String(row.name)}" está com um formato que o app não conhece. Avise um administrador do Gestão.`,
          );
        }
      }),
      audiences: [...audiences] as unknown as ({ item_id: string } & ItemAudience)[],
    };
  });
  const byItem = new Map<string, ItemAudience[]>();
  for (const a of audiences)
    byItem.set(a.item_id, [
      ...(byItem.get(a.item_id) ?? []),
      { audience: a.audience, initial_status: a.initial_status },
    ]);
  return list.map((row) => ({ ...row, audiences: sortAudiences(byItem.get(row.id) ?? []) }));
}

/** Situações registradas no grupo (com a efetiva, que considera a validade). */
export async function statuses(db: Db, groupId: string): Promise<ControlStatusRow[]> {
  return rows<ControlStatusRow>(
    db,
    (sql) =>
      sql`select ${sql.unsafe(STATUS_COLUMNS)} from public.control_status_rows where group_id = ${groupId} limit 100000`,
  );
}

/** Situações de um associado. */
export async function statusesOf(db: Db, associateId: string): Promise<ControlStatusRow[]> {
  return rows<ControlStatusRow>(
    db,
    (sql) =>
      sql`select ${sql.unsafe(STATUS_COLUMNS)} from public.control_status_rows where associate_id = ${associateId}`,
  );
}

export type ItemInput = {
  name: string;
  kind: ControlItemKind;
  valueKind: ControlValueKind;
  directorate: Directorate;
  audiences: ItemAudience[];
  validityMonths: number | null;
  removeOnLeave: boolean;
  /** Como remover no desligamento: `undefined` mantém, vazio apaga. */
  removalHint?: string;
  removalUrl?: string;
};

export async function createItem(db: Db, groupId: string, input: ItemInput): Promise<string> {
  return rpc(db, "control_item_create", {
    p_group_id: groupId,
    p_name: input.name,
    p_kind: input.kind,
    p_directorate: input.directorate,
    p_audiences: input.audiences,
    p_validity_months: input.validityMonths,
    p_remove_on_leave: input.removeOnLeave,
    p_value_kind: input.valueKind,
    p_allow_no: true,
    p_removal_hint: input.removalHint,
    p_removal_url: input.removalUrl,
  });
}

export async function updateItem(db: Db, id: string, input: ItemInput & { active: boolean }): Promise<void> {
  await rpc(db, "control_item_update", {
    p_item_id: id,
    p_name: input.name,
    p_kind: input.kind,
    p_directorate: input.directorate,
    p_audiences: input.audiences,
    p_validity_months: input.validityMonths,
    p_remove_on_leave: input.removeOnLeave,
    p_active: input.active,
    p_value_kind: input.valueKind,
    p_allow_no: true,
    p_removal_hint: input.removalHint,
    p_removal_url: input.removalUrl,
  });
}

/** Exclui o item com as situações registradas nele; devolve quantas situações saíram. */
export async function deleteItem(db: Db, id: string): Promise<number> {
  return Number(await rpc(db, "control_item_delete", { p_item_id: id }));
}

/** Quantas situações cada item tem registradas (associados e responsáveis), para avisar antes de excluir. */
export async function statusCounts(db: Db, groupId: string): Promise<Record<string, number>> {
  const list = await rows<{ item_id: string; total: string }>(
    db,
    (sql) => sql`
    select item_id, count(*) as total from public.control_statuses where group_id = ${groupId} group by item_id`,
  );
  return Object.fromEntries(list.map((row) => [row.item_id, Number(row.total)]));
}

/** Põe o item na posição, na própria diretoria ou em outra (os outros se ajustam na função SQL). */
export async function placeItem(db: Db, id: string, position: number, directorate?: Directorate): Promise<void> {
  await rpc(db, "control_item_place", { p_item_id: id, p_position: position, p_directorate: directorate });
}

export type StatusInput = {
  /** Associado ou responsável (`relative`). */
  person: { id: string; relative: boolean };
  itemId: string;
  status: ControlStatus | null;
  statusDate: string | null;
  validUntil: string | null;
  /** Ano do item que mostra ano. */
  valueYear: number | null;
  note: string | null;
};

/**
 * Grava a situação (upsert); ok sem validade num item que vence recebe a validade calculada no banco. Situação nula:
 * vira ok se o item mostra um valor e ele foi informado (senão o banco recusa).
 */
export async function setStatus(db: Db, input: StatusInput): Promise<void> {
  const values = {
    p_item_id: input.itemId,
    p_status: input.status,
    p_status_date: input.statusDate,
    p_valid_until: input.validUntil,
    p_note: input.note,
    p_value_year: input.valueYear,
  };
  if (input.person.relative)
    await rpc(db, "control_status_set_relative", { p_relative_id: input.person.id, ...values });
  else await rpc(db, "control_status_set", { p_associate_id: input.person.id, ...values });
}

/** Padroniza um item em uma única transação; cada situação continua registrada na auditoria existente. */
export async function standardizeStatus(
  db: Db,
  input: {
    itemId: string;
    people: { id: string; relative: boolean }[];
    status: ControlStatus | null;
    statusDate: string | null;
    validUntil: string | null;
    valueYear: number | null;
  },
): Promise<number> {
  return rpc(db, "control_status_standardize", {
    p_item_id: input.itemId,
    p_people: input.people,
    p_status: input.status,
    p_status_date: input.statusDate,
    p_valid_until: input.validUntil,
    p_value_year: input.valueYear,
  });
}

/** Apaga a situação: a célula volta a "sem registro". */
export async function clearStatus(db: Db, person: { id: string; relative: boolean }, itemId: string): Promise<void> {
  if (person.relative) await rpc(db, "control_status_clear_relative", { p_relative_id: person.id, p_item_id: itemId });
  else await rpc(db, "control_status_clear", { p_associate_id: person.id, p_item_id: itemId });
}
