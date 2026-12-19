// Variações da Lojinha (P, M, G, GG): ordem escolhida por material e preço por variação, editados no diálogo
// "Lojinha…" do material. A ordem vale para os lotes da variação em qualquer divisão; o preço, para todos os lotes
// com saldo dela. Gravação: inventory_save_variants (lib/server/inventory/materials.ts).

/** Lote com saldo, só o que o rascunho usa. */
export type VariantLot = {
  variant: string | null;
  quantity: number;
  for_sale: boolean;
  sale_price_cents: number | null;
};

/** Posição gravada de uma variação (0 = primeira). */
export type VariantPosition = { variant: string; position: number };

/** À venda: todos os lotes, nenhum ou parte deles (`misto`). */
export type SaleState = "sim" | "nao" | "misto";

/** Uma linha do diálogo. `variant` nulo = "Sem variação", sempre primeiro e fora da ordem. */
export type VariantRow = {
  variant: string | null;
  quantity: number;
  sale: SaleState;
  /** Preço comum aos lotes à venda; nulo quando nenhum está à venda ou os preços diferem (`mixedPrice`). */
  priceCents: number | null;
  mixedPrice: boolean;
};

/** O que vai ao servidor: `forSale` nulo = não mexe na venda da variação. */
export type VariantSave = { variant: string | null; forSale: boolean | null; priceCents: number | null };

const byName = (a: string, b: string) => a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" });

/**
 * Ordem de duas variações: sem variação primeiro, depois as com posição gravada, depois as outras pelo nome.
 * `positions` = variação → posição.
 */
export function compareVariants(positions: ReadonlyMap<string, number>) {
  return (a: string | null, b: string | null) => {
    if (a === b) return 0;
    if (a === null) return -1;
    if (b === null) return 1;
    const pa = positions.get(a);
    const pb = positions.get(b);
    if (pa !== undefined && pb !== undefined && pa !== pb) return pa - pb;
    if (pa !== undefined && pb === undefined) return -1;
    if (pa === undefined && pb !== undefined) return 1;
    return byName(a, b);
  };
}

/**
 * Linhas do diálogo: uma por variação com saldo ou com posição gravada (esgotada, quantidade 0), na ordem atual.
 */
export function variantRows(lots: readonly VariantLot[], positions: readonly VariantPosition[]): VariantRow[] {
  const groups = new Map<string | null, VariantLot[]>();
  for (const lot of lots) {
    if (lot.quantity <= 0) continue;
    const list = groups.get(lot.variant) ?? [];
    list.push(lot);
    groups.set(lot.variant, list);
  }
  for (const row of positions) if (!groups.has(row.variant)) groups.set(row.variant, []);
  const order = compareVariants(new Map(positions.map((row) => [row.variant, row.position])));
  return [...groups.entries()]
    .sort(([a], [b]) => order(a, b))
    .map(([variant, list]) => {
      const selling = list.filter((lot) => lot.for_sale);
      const prices = new Set(selling.map((lot) => lot.sale_price_cents));
      const sale: SaleState = selling.length === 0 ? "nao" : selling.length === list.length ? "sim" : "misto";
      return {
        variant,
        quantity: list.reduce((sum, lot) => sum + lot.quantity, 0),
        sale,
        priceCents: prices.size === 1 ? ([...prices][0] ?? null) : null,
        mixedPrice: prices.size > 1,
      };
    });
}

/** Linha em edição: `dirty` = a venda ou o preço foi mexido (só essas vão ao servidor com `forSale`). */
export type VariantDraft = VariantRow & { dirty: boolean };

/** Texto da variação na tela. */
export const variantLabel = (variant: string | null) => variant ?? "Sem variação";

/**
 * O que gravar: a ordem de todas as linhas e, das mexidas, a venda (com preço quando à venda). Erro quando uma
 * variação vai à venda sem preço.
 */
export function variantSave(rows: readonly VariantDraft[]): { items: VariantSave[] } | { error: string } {
  const items: VariantSave[] = [];
  for (const row of rows) {
    if (!row.dirty || row.sale === "misto") {
      items.push({ variant: row.variant, forSale: null, priceCents: null });
      continue;
    }
    const forSale = row.sale === "sim";
    if (forSale && row.priceCents === null)
      return { error: `Informe o preço de venda de ${variantLabel(row.variant)}.` };
    items.push({ variant: row.variant, forSale, priceCents: forSale ? row.priceCents : null });
  }
  return { items };
}

/** A ordem das variações com nome (sem variação fica fora, sempre primeiro). */
export const variantOrder = (rows: readonly { variant: string | null }[]) =>
  rows.flatMap((row) => (row.variant === null ? [] : [row.variant]));
