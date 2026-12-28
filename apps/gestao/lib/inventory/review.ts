import type { MovementListRow } from "./model";
import { describeMovement, movementUnit } from "./movements";
import { CONDITION_LABELS, MOVEMENT_LABELS, REVIEW_LABELS, type Condition, type ReviewStatus } from "./vocabulary";

// Revisão de uma movimentação: aceitar, corrigir (o que ela deveria ter dito) ou recusar (volta ao que era). O banco
// decide de novo (inventory_correct_movement, inventory_undo_review); aqui está o que a tela oferece e explica antes.

type Row = Pick<
  MovementListRow,
  | "id"
  | "kind"
  | "quantity"
  | "from_location_id"
  | "to_location_id"
  | "item_location_id"
  | "item_quantity"
  | "from_condition"
  | "to_condition"
  | "write_off_reason"
  | "details"
  | "lot_id"
  | "unit_id"
  | "unit_label"
  | "channel"
  | "notes"
  | "material_id"
  | "material_name"
>;

/** Campo a acertar. `quantity: null` = peça (sempre uma). */
export type Correction =
  /** Unidades de entrada, baixa ou contagem; `sign`: uma a mais soma (+1) ou tira (−1) do lote, que hoje tem `stock`. */
  | { field: "quantity"; label: string; registered: number; stock: number; sign: 1 | -1 }
  | { field: "location"; from: string; to: string; quantity: number | null }
  | { field: "condition"; from: Condition | null; to: Condition | null; quantity: number | null };

export type Refusal = { effect: string; blocked?: boolean };

export type ReviewItem = {
  id: number;
  /** "Entrada de Caneca". */
  title: string;
  /** O que foi registrado, com a observação de quem registrou. */
  registered: string;
  notes: string | null;
  materialId: string;
  /** Nulo: não há um campo só a acertar; corrige-se no material. */
  correction: Correction | null;
  /** O que acontece ao recusar, dito antes de confirmar; nulo quando não dá para voltar daqui. */
  refusal: Refusal | null;
};

const isSale = (row: Row) =>
  row.write_off_reason === "venda" || "sale_return" in row.details || row.channel === "financeiro";

const number = (value: unknown) => (typeof value === "number" ? value : null);

export function correctionOf(row: Row): Correction | null {
  if (isSale(row)) return null;
  const quantity = row.lot_id ? row.quantity : null;
  if (row.lot_id && row.item_quantity != null && ["entrada", "baixa", "ajuste"].includes(row.kind)) {
    const registered = row.kind === "ajuste" ? number(row.details.to) : row.quantity;
    if (registered == null) return null;
    const label = { entrada: "Quantas entraram", baixa: "Quantas saíram" }[row.kind as string] ?? "Quantas havia";
    return { field: "quantity", label, registered, stock: row.item_quantity, sign: row.kind === "baixa" ? -1 : 1 };
  }
  if (!row.lot_id && !row.unit_id) return null;
  if (row.kind === "transferencia" && row.from_location_id && row.to_location_id)
    return { field: "location", from: row.from_location_id, to: row.to_location_id, quantity };
  if (row.kind === "condicao") return { field: "condition", from: row.from_condition, to: row.to_condition, quantity };
  return null;
}

/** Quanto o lote passa a ter com a quantidade certa; o que aconteceu depois da movimentação continua valendo. */
export const correctedStock = (c: Extract<Correction, { field: "quantity" }>, right: number) =>
  c.stock + c.sign * (right - c.registered);

/** O que muda ao recusar, dito antes de confirmar. */
export function refusalOf(row: Row, pathOf: Map<string, string>): Refusal | null {
  if (isSale(row)) return null;
  const where = (id: string | null) => (id && pathOf.get(id)) || "a divisão de origem";
  const units = row.quantity === 1 ? "A unidade volta" : `As ${row.quantity} unidades voltam`;
  const correction = correctionOf(row);
  if (correction?.field === "quantity") {
    const before = row.kind === "ajuste" ? (number(row.details.from) ?? 0) : 0;
    const stock = correctedStock(correction, before);
    return stock < 0
      ? { effect: "As unidades já saíram deste lote ou mudaram de divisão: corrija no material.", blocked: true }
      : { effect: `O lote passa de ${correction.stock} para ${stock}.` };
  }
  if (correction?.field === "location")
    return { effect: `${row.unit_id ? "A peça volta" : units} para ${where(correction.from)}.` };
  if (correction?.field === "condition")
    return {
      effect: `${row.unit_id ? "A peça volta" : units} para ${correction.from ? CONDITION_LABELS[correction.from] : "sem condição"}.`,
    };
  if (row.unit_id && row.kind === "entrada") return { effect: "A peça sai do inventário, e a etiqueta fica livre." };
  if (row.unit_id && row.kind === "baixa") return { effect: "A peça volta ao estoque." };
  switch (row.kind === "edicao" && row.details.action) {
    case "material_created":
      return { effect: "O material fica inativo. Recuse antes as entradas dele." };
    case "material_updated":
    case "lot_updated":
    case "unit_updated":
      return { effect: "Os dados voltam ao que eram antes da edição." };
  }
  return null;
}

export function reviewItem(row: Row, pathOf: Map<string, string>): ReviewItem {
  const unit = movementUnit(row);
  return {
    id: row.id,
    title: `${MOVEMENT_LABELS[row.kind]} de ${row.material_name}${unit ? ` (${unit})` : ""}`,
    registered: describeMovement(row, pathOf),
    notes: row.notes,
    materialId: row.material_id,
    correction: correctionOf(row),
    refusal: refusalOf(row, pathOf),
  };
}

const OUTCOMES: Record<string, string> = { recusada: "Recusada", corrigida: "Corrigida" };

/** "Para revisar", "Revisado", "Corrigida" ou "Recusada". */
export const reviewLabel = (row: { review_status: ReviewStatus; details: Record<string, unknown> }) =>
  OUTCOMES[String(row.details.outcome)] ?? REVIEW_LABELS[row.review_status];

export const isRefused = (details: Record<string, unknown>) => details.outcome === "recusada";
