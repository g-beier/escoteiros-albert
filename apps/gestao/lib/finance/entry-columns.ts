import type { EntryView } from "@/lib/finance/entry-rows";

/**
 * Colunas que cada usuário mostra ou oculta nas listas de lançamentos (como Materiais no Inventário). Data e Valor são fixas. A escolha fica num cookie por visão, lido pela página no servidor (sem pulo ao carregar); filtro
 * de coluna oculta continua valendo (o chip do filtro aparece na linha de filtros).
 */
export type EntryColumnId =
  "lancamento" | "conta" | "forma" | "documentos" | "ofx" | "associado" | "descricao" | "rubrica";

export const ENTRY_COLUMN_LABELS: Record<EntryColumnId, string> = {
  lancamento: "Lançamento",
  conta: "Conta",
  forma: "Forma pgto",
  documentos: "Documentos",
  ofx: "ID OFX",
  associado: "Associado",
  descricao: "Descrição",
  rubrica: "Rubrica",
};

/** Colunas ocultáveis de cada visão, na ordem da tabela. */
export const VIEW_COLUMNS: Record<EntryView, readonly EntryColumnId[]> = {
  movimentacoes: ["conta", "forma", "documentos", "ofx"],
  detalhamento: ["lancamento", "conta", "forma", "documentos", "ofx", "associado", "descricao", "rubrica"],
};

export const columnsCookie = (view: EntryView) => `fin_${view}_colunas`;

/** Sem cookie, usa o padrão da visão. Um cookie vazio indica que o usuário exibe todas as colunas. */
export function hiddenEntryColumns(view: EntryView, cookie: string | undefined): EntryColumnId[] {
  if (cookie === undefined) return view === "detalhamento" ? ["ofx", "lancamento"] : ["ofx"];
  const allowed = new Set<string>(VIEW_COLUMNS[view]);
  return [
    ...new Set(
      cookie
        .split(",")
        .map((id) => id.trim())
        .filter((id) => allowed.has(id)),
    ),
  ] as EntryColumnId[];
}
