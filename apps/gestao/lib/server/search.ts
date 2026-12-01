import type { Db } from "@/lib/server/db";
import { searchTerms } from "@/lib/inventory/search";
import * as associates from "@/lib/server/associates/associates";
import * as materials from "@/lib/server/inventory/materials";

/** Quantos resultados de cada módulo a busca geral mostra (passou disso, pede para refinar). */
export const SEARCH_SHOWN = 30;

/**
 * Busca geral (Início, pelo GET /busca, e Registro rápido): materiais ativos (nome, etiqueta, família…) e associados (nome, apelido),
 * cada lado só se a pessoa pode ver o módulo. Materiais em ordem alfabética; associados como `associates.search`.
 */
export async function searchAll(
  db: Db,
  groupId: string,
  query: string,
  scope: { materials: boolean; associates: boolean },
) {
  const search = query.trim();
  const [rows, people] = await Promise.all([
    search && scope.materials
      ? materials
          .list(db, groupId, { includeInactive: false, search })
          .then((list) => list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true })))
      : Promise.resolve([]),
    search && scope.associates
      ? associates.search(db, groupId, searchTerms(search), SEARCH_SHOWN + 1)
      : Promise.resolve([]),
  ]);
  return { search, materials: rows, associates: people };
}

export type SearchFound = Awaited<ReturnType<typeof searchAll>>;
