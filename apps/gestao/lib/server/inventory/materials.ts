import type {
  BulkAction,
  BulkTarget,
  EntryInput,
  ExpiringLot,
  Lot,
  Material,
  MaterialDefaults,
  MaterialInput,
  MaterialRow,
  MaterialSummary,
  MergeCandidate,
  StockRow,
  Unit,
} from "@/lib/inventory/model";
import { searchTerms } from "@/lib/inventory/search";
import type { Condition, Tracking, WriteOffReason } from "@/lib/inventory/vocabulary";
import type { VariantPosition, VariantSave } from "@/lib/inventory/variants";
import type { Db } from "@/lib/server/db";
import { one, rows, rpc, value } from "@/lib/server/pg/db";

// Materiais, lotes (por quantidade) e peças (por unidade). Escritas pelas funções inventory_* (032): o chefe
// grava na hora e o movimento fica para revisar.

// Leituras ---------------------------------------------------------------------------------------

export type MaterialFilters = { includeInactive: boolean; familyId?: string; search?: string };

/** Materiais com os totais de todas as divisões. */
export async function list(db: Db, groupId: string, filters: MaterialFilters): Promise<MaterialRow[]> {
  // Busca ampliada (043): cada palavra precisa aparecer em algum campo (nome, descrição, família, lotes, peças).
  const patterns = searchTerms(filters.search).map((term) => `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  return rows<MaterialRow>(
    db,
    (sql) => sql`
    select id, name, tracking, consumable, minimum_quantity, active, quantity, next_expiry, below_minimum,
      for_sale, sale_price_cents::int as sale_price_cents
    from public.inventory_material_rows where group_id = ${groupId}
      ${filters.includeInactive ? sql`` : sql`and active`}
      ${filters.familyId ? sql`and family_id = ${filters.familyId}` : sql``}
      ${patterns.length ? sql`and ${sql`and`.join(patterns.map((pattern) => sql`search_text ilike ${pattern}`))}` : sql``}`,
  );
}

/** Quantidade, valor e validade de cada material em cada divisão. */
export async function stockByLocation(db: Db, groupId: string): Promise<StockRow[]> {
  return rows<StockRow>(
    db,
    (sql) => sql`
    select material_id, location_id, quantity, value_cents, next_expiry, worst_condition, conditions, min_unit_cents, max_unit_cents,
      sale_quantity, min_sale_cents::int as min_sale_cents, max_sale_cents::int as max_sale_cents
    from public.inventory_stock_by_location where group_id = ${groupId}`,
  );
}

/** Ordem escolhida dos materiais em cada divisão (017): `divisão|material` → posição (0, 1, …). */
export async function positions(db: Db, groupId: string): Promise<Map<string, number>> {
  const list = await rows<{ location_id: string; material_id: string; position: number }>(
    db,
    (sql) => sql`
    select location_id, material_id, position from public.inventory_material_positions where group_id = ${groupId}`,
  );
  return new Map(list.map((row) => [`${row.location_id}|${row.material_id}`, row.position]));
}

/** Contagens de alguns anos (conferência / planilha): ano → `material|divisão` → quantidade. */
export async function countsOfYears(
  db: Db,
  groupId: string,
  years: number[],
): Promise<Map<number, Map<string, number>>> {
  const list = await rows<{ year: number; material_id: string; location_id: string; quantity: number }>(
    db,
    (sql) => sql`
    select year, material_id, location_id, quantity from public.inventory_counts where group_id = ${groupId} and year = any(${years}::int[])`,
  );
  const byYear = new Map(years.map((year) => [year, new Map<string, number>()]));
  for (const row of list) byYear.get(row.year)?.set(`${row.material_id}|${row.location_id}`, row.quantity);
  return byYear;
}

export async function get(db: Db, groupId: string, id: string): Promise<Material | null> {
  return one<Material>(
    db,
    (sql) => sql`
    select id, name, tracking, consumable, minimum_quantity, description, active, family_id, family_name, family_code, quantity,
      estimated_value_cents, next_expiry, below_minimum, for_sale, sale_price_cents::int as sale_price_cents
    from public.inventory_material_rows where id = ${id} and group_id = ${groupId}`,
  );
}

/** Campos editáveis e se já há lotes ou peças (o controle não muda depois disso). */
export async function getForEdit(
  db: Db,
  groupId: string,
  id: string,
): Promise<{ material: MaterialDefaults; hasStock: boolean } | null> {
  const material = await one<MaterialDefaults & { has_stock: boolean }>(
    db,
    (sql) => sql`
    select m.id, m.name, m.family_id, m.tracking, m.consumable, m.minimum_quantity, m.description, m.active,
      exists (select 1 from public.inventory_lots l where l.material_id = m.id)
        or exists (select 1 from public.inventory_units u where u.material_id = m.id) as has_stock
    from public.inventory_materials m where m.id = ${id} and m.group_id = ${groupId}`,
  );
  if (!material) return null;
  const { has_stock: hasStock, ...defaults } = material;
  return { material: defaults as MaterialDefaults, hasStock };
}

export function convertToUnits(db: Db, materialId: string, expected: Record<string, [string, number]>) {
  return rpc(db, "inventory_convert_to_units", { p_material_id: materialId, p_expected: expected });
}

/** Outro material do grupo com o mesmo nome (sem diferenciar maiúsculas nem espaços repetidos), para unificar. */
export function findByName(db: Db, groupId: string, name: string, exceptId: string | null) {
  return one<MergeCandidate>(
    db,
    (sql) => sql`
    select id, name, tracking, quantity, family_name, active from public.inventory_material_rows
    where group_id = ${groupId} and lower(name) = lower(regexp_replace(trim(${name}), '\s+', ' ', 'g'))
      and id is distinct from ${exceptId}::uuid
    limit 1`,
  );
}

/** Materiais que podem ser unificados com este: mesmo controle, inativos também. */
export function mergeCandidates(db: Db, groupId: string, materialId: string, tracking: Tracking) {
  return rows<MergeCandidate>(
    db,
    (sql) => sql`
    select id, name, tracking, quantity, family_name, active from public.inventory_material_rows
    where group_id = ${groupId} and tracking = ${tracking} and id <> ${materialId}
    order by lower(name)`,
  );
}

/** Une `dropId` em `keepId` (Editor); devolve o nome do material excluído. */
export function merge(db: Db, keepId: string, dropId: string) {
  return rpc(db, "inventory_merge_materials", { p_keep: keepId, p_drop: dropId });
}

/** Une vários em `keepId` numa transação só (ações em lote); devolve quantos foram unificados. */
export function mergeMany(db: Db, keepId: string, dropIds: string[]) {
  return rpc(db, "inventory_merge_materials_many", { p_keep: keepId, p_drops: dropIds });
}

/**
 * Lotes com saldo: variações na ordem escolhida (sem variação primeiro, sem posição no fim, pelo nome), depois na
 * ordem de entrada. As telas reordenam por divisão sem desfazer esta ordem dentro dela.
 */
export async function lots(db: Db, materialId: string): Promise<Lot[]> {
  return rows<Lot>(
    db,
    (sql) => sql`
    select l.id, l.location_id, l.quantity, l.condition, l.unit_value_cents, l.expires_on, l.acquired_on, l.origin, l.supplier,
      l.invoice, l.notes, l.variant, l.for_sale, l.sale_price_cents::int as sale_price_cents
    from public.inventory_lots l
    left join public.inventory_material_variants w on w.material_id = l.material_id and w.variant = l.variant
    where l.material_id = ${materialId} and l.quantity > 0
    order by l.variant is not null, w.position nulls last, l.variant, l.created_at`,
  );
}

/** Posições gravadas das variações do material (diálogo Lojinha). */
export async function variantPositions(db: Db, materialId: string): Promise<VariantPosition[]> {
  return rows<VariantPosition>(
    db,
    (sql) => sql`
    select variant, position from public.inventory_material_variants where material_id = ${materialId} order by position`,
  );
}

/** Ordem das variações e venda das mexidas, numa transação (inventory_save_variants). */
export async function saveVariants(db: Db, materialId: string, items: VariantSave[]) {
  return rpc(db, "inventory_save_variants", {
    p_material_id: materialId,
    p_variants: items.map((item) => ({
      variant: item.variant,
      for_sale: item.forSale,
      price_cents: item.priceCents,
    })),
  });
}

/** Lotes com saldo do grupo (botões de saída e entrada da lista de Materiais). */
export async function openLots(
  db: Db,
  groupId: string,
): Promise<
  (Pick<Lot, "id" | "location_id" | "quantity" | "condition" | "expires_on" | "variant"> & { material_id: string })[]
> {
  return rows(
    db,
    (sql) => sql`
    select id, material_id, location_id, quantity, condition, expires_on, variant from public.inventory_lots where group_id = ${groupId} and quantity > 0`,
  );
}

/** Peças, inclusive as baixadas, pela etiqueta. */
export async function units(db: Db, materialId: string): Promise<Unit[]> {
  return rows<Unit>(
    db,
    (sql) => sql`
    select id, location_id, tag, legacy_code, description, condition, unit_value_cents, acquired_on, origin, supplier, invoice, notes, written_off_at, write_off_reason
    from public.inventory_units where material_id = ${materialId} order by tag nulls last, created_at`,
  );
}

/** Próxima etiqueta livre da família (GEAS-000-0000), se ela tiver código. */
export async function nextTag(db: Db, familyId: string): Promise<string | null> {
  return (await rpc(db, "inventory_next_tag", { p_family_id: familyId })) ?? null;
}

/** Resumo: materiais ativos com quantidade, mínimo e valor. */
export async function summary(db: Db, groupId: string): Promise<MaterialSummary[]> {
  return rows<MaterialSummary>(
    db,
    (sql) => sql`
    select id, name, quantity, minimum_quantity, estimated_value_cents, below_minimum
    from public.inventory_material_rows where group_id = ${groupId} and active order by name`,
  );
}

/** Lotes com saldo vencidos ou vencendo até `until` (yyyy-mm-dd), do mais próximo ao mais distante. */
export async function expiringLots(db: Db, groupId: string, until: string, limit = 100): Promise<ExpiringLot[]> {
  return rows<ExpiringLot>(
    db,
    (sql) => sql`
    select l.id, l.quantity, l.expires_on, l.location_id, l.material_id, coalesce(m.name, '') as material_name
    from public.inventory_lots l left join public.inventory_materials m on m.id = l.material_id
    where l.group_id = ${groupId} and l.quantity > 0 and l.expires_on is not null and l.expires_on <= ${until}
    order by l.expires_on limit ${limit}`,
  );
}

// Escritas --------------------------------------------------------------------------------------

const entry = (input: EntryInput) => ({
  p_unit_value_cents: input.unitValueCents,
  p_acquired_on: input.acquiredOn,
  p_origin: input.origin ?? "nao_informada",
  p_supplier: input.supplier,
  p_invoice: input.invoice,
  p_notes: input.notes,
});

/** Cadastra ou edita o material; devolve o id. */
export async function save(db: Db, groupId: string, input: MaterialInput): Promise<string> {
  return rpc(db, "inventory_save_material", {
    p_group_id: groupId,
    p_id: input.id,
    p_family_id: input.familyId,
    p_name: input.name,
    p_tracking: input.tracking,
    p_consumable: input.consumable,
    p_minimum_quantity: input.minimumQuantity,
    p_description: input.description,
    p_active: input.active,
  });
}

/** Lojinha (021, Editor): põe à venda (com preço) ou tira da venda o lote inteiro ou só parte dele (lote separado). */
export async function setLotSale(
  db: Db,
  lotId: string,
  forSale: boolean,
  salePriceCents: number | null,
  quantity: number | null,
): Promise<void> {
  await rpc(db, "inventory_set_lot_sale", {
    p_lot_id: lotId,
    p_for_sale: forSale,
    p_sale_price_cents: salePriceCents,
    p_quantity: quantity,
  });
}

/**
 * Entrada por quantidade: soma num lote igual (mesma divisão, condição, validade e variação) ou cria um (046).
 * Devolve se somou num lote que já tinha saldo.
 */
export async function addLot(
  db: Db,
  input: EntryInput & {
    materialId: string;
    locationId: string | null;
    quantity: number;
    condition: Condition | null;
    expiresOn: string | null;
    variant?: string | null;
    /** Lojinha (021, Editor): entra já à venda, com preço. */
    forSale?: boolean;
    salePriceCents?: number | null;
  },
): Promise<{ merged: boolean }> {
  const lotId = await rpc(db, "inventory_add_lot", {
    p_material_id: input.materialId,
    p_location_id: input.locationId,
    p_quantity: input.quantity,
    p_condition: input.condition,
    p_expires_on: input.expiresOn,
    p_variant: input.variant ?? null,
    ...entry(input),
    p_for_sale: input.forSale ?? false,
    p_sale_price_cents: input.forSale ? (input.salePriceCents ?? null) : null,
  });
  const quantity = await value<number>(
    db,
    (sql) => sql`select quantity from public.inventory_lots where id = ${lotId}`,
  );
  return { merged: (quantity ?? 0) > input.quantity };
}

export async function addUnit(
  db: Db,
  input: EntryInput & {
    materialId: string;
    locationId: string | null;
    tag: string | null;
    legacyCode: string | null;
    description: string | null;
    condition: Condition | null;
  },
) {
  await rpc(db, "inventory_add_unit", {
    p_material_id: input.materialId,
    p_location_id: input.locationId,
    p_tag: input.tag,
    p_legacy_code: input.legacyCode,
    p_description: input.description,
    p_condition: input.condition,
    ...entry(input),
  });
}

export async function transferLot(
  db: Db,
  lotId: string,
  toLocationId: string | null,
  quantity: number,
  notes: string | null,
) {
  await rpc(db, "inventory_transfer_lot", {
    p_lot_id: lotId,
    p_to_location_id: toLocationId,
    p_quantity: quantity,
    p_notes: notes,
  });
}

export async function transferUnit(db: Db, unitId: string, toLocationId: string | null, notes: string | null) {
  await rpc(db, "inventory_transfer_unit", { p_unit_id: unitId, p_to_location_id: toLocationId, p_notes: notes });
}

export async function setLotCondition(
  db: Db,
  lotId: string,
  condition: Condition | null,
  quantity: number,
  notes: string | null,
) {
  await rpc(db, "inventory_set_lot_condition", {
    p_lot_id: lotId,
    p_condition: condition,
    p_quantity: quantity,
    p_notes: notes,
  });
}

export async function setUnitCondition(db: Db, unitId: string, condition: Condition | null, notes: string | null) {
  await rpc(db, "inventory_set_unit_condition", { p_unit_id: unitId, p_condition: condition, p_notes: notes });
}

/** Contagem que não bate: grava a quantidade contada. */
export async function adjustLot(db: Db, lotId: string, counted: number, notes: string | null) {
  await rpc(db, "inventory_adjust_lot", { p_lot_id: lotId, p_quantity: counted, p_notes: notes });
}

export async function writeOffLot(
  db: Db,
  lotId: string,
  quantity: number,
  reason: WriteOffReason,
  notes: string | null,
) {
  await rpc(db, "inventory_write_off_lot", { p_lot_id: lotId, p_quantity: quantity, p_reason: reason, p_notes: notes });
}

export async function writeOffUnit(db: Db, unitId: string, reason: WriteOffReason, notes: string | null) {
  await rpc(db, "inventory_write_off_unit", { p_unit_id: unitId, p_reason: reason, p_notes: notes });
}

export async function updateLot(
  db: Db,
  input: EntryInput & { lotId: string; expiresOn: string | null; variant: string | null },
) {
  await rpc(db, "inventory_update_lot", {
    p_lot_id: input.lotId,
    p_expires_on: input.expiresOn,
    p_variant: input.variant,
    ...entry(input),
  });
}

export async function updateUnit(
  db: Db,
  input: EntryInput & { unitId: string; tag: string | null; legacyCode: string | null; description: string | null },
) {
  await rpc(db, "inventory_update_unit", {
    p_unit_id: input.unitId,
    p_tag: input.tag,
    p_legacy_code: input.legacyCode,
    p_description: input.description,
    ...entry(input),
  });
}

/**
 * Edição em massa (011): cada linha (material numa divisão) passa pelas funções de sempre, numa transação só.
 * Devolve quantos lotes/peças (estoque) ou materiais (cadastro) mudaram.
 */
/** Grava a ordem dos materiais de uma divisão (os de fora perdem a posição). Só Editor (inventory_order_materials). */
export async function orderMaterials(db: Db, locationId: string, materialIds: string[]): Promise<number> {
  return rpc(db, "inventory_order_materials", { p_location_id: locationId, p_material_ids: materialIds });
}

export async function bulk(
  db: Db,
  groupId: string,
  action: BulkAction,
  targets: BulkTarget[],
  args: Record<string, string | boolean | null>,
  notes: string | null,
): Promise<number> {
  return rpc(db, "inventory_bulk", {
    p_group_id: groupId,
    p_action: action,
    p_targets: targets.map((t) => ({ material_id: t.materialId, location_id: t.locationId })),
    p_args: args,
    p_notes: notes ?? undefined,
  });
}
