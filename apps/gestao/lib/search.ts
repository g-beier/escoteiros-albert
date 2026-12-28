export type SearchKind = "associado" | "evento" | "acao" | "material" | "tela" | "ajuda";

/** Resultado da busca geral do Início (GET /busca?q=), já no formato da lista: só o que a tela mostra. */
export type SearchHit = {
  kind: SearchKind;
  id: string;
  href: string;
  title: string;
  /** Linha de baixo: ramo/seção do associado, data e órgão do evento, prazo e responsáveis da ação, estoque do material,
   * módulo da tela, seção e resumo do artigo da Ajuda. */
  detail: string;
  /** Destaque de atenção na linha de baixo (material abaixo do mínimo). */
  warn?: boolean;
};

/** `more`: só dos grupos que passaram do limite do menu, o link para a lista do módulo já filtrada. */
export type SearchResponse = {
  query: string;
  hits: SearchHit[];
  more: Partial<Record<SearchKind, { href: string; label: string }>>;
};
