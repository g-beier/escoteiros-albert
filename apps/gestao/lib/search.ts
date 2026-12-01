/** Resultado da busca geral do Início (GET /busca?q=), já no formato da lista: só o que a tela mostra. */
export type SearchHit = {
  kind: "material" | "associado";
  id: string;
  href: string;
  title: string;
  /** Linha de baixo: estoque do material, ramo/seção do associado. */
  detail: string;
  /** Destaque de atenção na linha de baixo (material abaixo do mínimo). */
  warn?: boolean;
};

export type SearchResponse = { query: string; hits: SearchHit[]; more: { material: boolean; associado: boolean } };
