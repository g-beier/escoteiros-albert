import { conditionBreakdown, type ListLine } from "./material-list";
import type { MaterialRow, StockRow } from "./model";
import { daysUntil, type Condition } from "./vocabulary";

/**
 * Lista de Materiais no formato que vai ao navegador (`components/inventory/materials/material-rows.tsx`): só dados, uma vez
 * cada, e só os campos preenchidos. São centenas de linhas; mandar a árvore de elementos de cada uma pesava seis vezes mais.
 */
export type ListedMaterial = {
  id: string;
  name: string;
  /** Total do grupo e mínimo, só quando o material tem mínimo. */
  total?: number;
  minimum?: number;
  below?: true;
  lot?: true;
  consumable?: true;
  inactive?: true;
};
export type ListedPlace = { id: string; path: string; depth: number };

/** Subtítulo (divisão, com `depth` a partir de 1 nas subdivisões) ou "Sem estoque". */
export type GroupLine = { group: string; depth?: number; href?: string; orderHref?: string };
/** Material numa divisão: `m` e `l` são posições nas listas de materiais e de divisões (sem `l` = sem estoque). */
export type StockLine = {
  m: number;
  l?: number;
  quantity: number;
  condition?: Condition;
  /** Quantidade por estado, quando há mais de um. */
  breakdown?: string;
  previous?: [number | null, number | null];
  /** Validade e dias até ela (contados no servidor, em São Paulo). */
  expiry?: [date: string, days: number];
  /** Faixa do valor unitário e valor total, em centavos. */
  unit?: [min: number, max: number];
  value?: number;
  /** À venda na Lojinha: quantidade e faixa de preço. */
  sale?: [quantity: number, min: number | null, max: number | null];
};
export type ListRow = GroupLine | StockLine;

export function listedMaterial(material: MaterialRow): ListedMaterial {
  return {
    id: material.id,
    name: material.name,
    ...((material.minimum_quantity != null || material.below_minimum) && { total: material.quantity }),
    ...(material.minimum_quantity != null && { minimum: material.minimum_quantity }),
    ...(material.below_minimum && { below: true }),
    ...(material.tracking === "lot" && { lot: true }),
    ...(material.consumable && { consumable: true }),
    ...(!material.active && { inactive: true }),
  };
}

export function stockLine(line: ListLine & StockRow, m: number, l?: number): StockLine {
  const kinds = Object.values(line.conditions).filter((quantity) => (quantity ?? 0) > 0).length;
  const minSale = line.min_sale_cents ?? null;
  return {
    m,
    ...(l !== undefined && { l }),
    quantity: line.quantity,
    ...(line.worst_condition && { condition: line.worst_condition }),
    ...(line.worst_condition && kinds > 1 && { breakdown: conditionBreakdown(line.conditions) }),
    ...(line.previous.some((count) => count !== null) && { previous: line.previous }),
    ...(line.next_expiry && { expiry: [line.next_expiry, daysUntil(line.next_expiry)] }),
    ...(line.min_unit_cents != null && {
      unit: [Number(line.min_unit_cents), Number(line.max_unit_cents ?? line.min_unit_cents)],
    }),
    ...(Number(line.value_cents) > 0 && { value: Number(line.value_cents) }),
    ...(line.sale_quantity && { sale: [line.sale_quantity, minSale, line.max_sale_cents ?? minSale] }),
  };
}
