import type { MovementFilters, MovementListRow } from "@/lib/inventory/model";
import type { Db } from "@/lib/server/db";
import type { Condition } from "@/lib/inventory/vocabulary";
import { count, rows, rpc, type Tx } from "@/lib/server/pg/db";

// Histórico do inventário (inventory_movements): toda mudança, com o status de revisão.

const COLUMNS =
  "m.id, m.kind, m.quantity, m.from_location_id, m.to_location_id, m.from_condition, m.to_condition, m.write_off_reason, m.notes, m.details, m.review_status, m.review_notes, m.reviewed_by, m.reviewed_at, m.channel, m.created_by, m.created_at, m.lot_id, m.unit_id";

/** Movimento com o material e o lote ou a peça como estão hoje. */
const select = (sql: Tx) => sql`
  select ${sql.unsafe(COLUMNS)}, m.material_id, coalesce(mat.name, '') as material_name,
    coalesce(lot.location_id, unit.location_id) as item_location_id, lot.quantity as item_quantity,
    case when unit.id is null then null else coalesce(unit.tag, unit.legacy_code, 'peça') end as unit_label
  from public.inventory_movements m
  left join public.inventory_materials mat on mat.id = m.material_id
  left join public.inventory_lots lot on lot.id = m.lot_id
  left join public.inventory_units unit on unit.id = m.unit_id`;

/** Movimentações do grupo, mais novas primeiro, com os filtros de revisão e tipo. */
export async function list(
  db: Db,
  groupId: string,
  filters: MovementFilters,
  limit: number,
): Promise<MovementListRow[]> {
  return rows<MovementListRow>(
    db,
    (sql) => sql`${select(sql)}
    where m.group_id = ${groupId}
      ${filters.review ? sql`and m.review_status = ${filters.review}` : sql``}
      ${filters.kind ? sql`and m.kind = ${filters.kind}` : sql``}
    order by m.created_at desc, m.id desc limit ${limit}`,
  );
}

/** Histórico de um material. */
export async function forMaterial(db: Db, materialId: string, limit: number): Promise<MovementListRow[]> {
  return rows<MovementListRow>(
    db,
    (sql) =>
      sql`${select(sql)} where m.material_id = ${materialId} order by m.created_at desc, m.id desc limit ${limit}`,
  );
}

/** Quantos movimentos (dos chefes e do registro rápido) esperam a revisão do gestor. */
export async function pendingCount(db: Db, groupId: string): Promise<number> {
  return count(
    db,
    (sql) =>
      sql`select count(*) from public.inventory_movements where group_id = ${groupId} and review_status = 'para_revisar'`,
  );
}

/** Marca como revisados os movimentos escolhidos (só o gestor); devolve quantos foram marcados. */
export async function review(db: Db, groupId: string, ids: number[], notes: string | null): Promise<number> {
  return rpc(db, "inventory_review_movements", { p_group_id: groupId, p_ids: ids, p_notes: notes });
}

/** Recusa: o estoque ou o cadastro volta ao que era, e a movimentação fica revisada com o motivo. */
export async function refuse(db: Db, id: number, reason: string) {
  await rpc(db, "inventory_undo_review", { p_id: id, p_reason: reason });
}

/** Corrige com o que a movimentação deveria ter dito e a deixa revisada com o motivo. */
export async function correct(
  db: Db,
  id: number,
  right: { quantity: number | null; locationId: string | null; condition: Condition | null },
  reason: string,
) {
  await rpc(db, "inventory_correct_movement", {
    p_id: id,
    p_quantity: right.quantity,
    p_location_id: right.locationId,
    p_condition: right.condition,
    p_reason: reason,
  });
}
