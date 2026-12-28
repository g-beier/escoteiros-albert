import type { Db } from "@/lib/server/db";
import { searchTerms } from "@/lib/inventory/search";
import * as associates from "@/lib/server/associates/associates";
import * as materials from "@/lib/server/inventory/materials";
import * as events from "@/lib/server/tasks/events";
import * as tasksData from "@/lib/server/tasks/tasks";
import { todayISO } from "@/lib/associates/model";
import { rankEvents, rankTasks } from "@/lib/tasks/search";

/** Quantos resultados de cada módulo a busca geral mostra (passou disso, pede para refinar). */
export const SEARCH_SHOWN = 30;

/**
 * Busca geral (Início, pelo GET /busca, e Registro rápido): associados (nome, apelido), eventos e ações de todos os anos
 * (`rankEvents`, `rankTasks`) e materiais ativos (nome, etiqueta, família…), cada um só se a pessoa pode ver o módulo.
 * Materiais em ordem alfabética; associados como `associates.search`.
 */
export async function searchAll(
  db: Db,
  groupId: string,
  query: string,
  scope: { materials: boolean; associates: boolean; tasks?: boolean },
) {
  const search = query.trim();
  const terms = searchTerms(search);
  const inTasks = terms.length > 0 && scope.tasks;
  const [rows, people, eventRows, taskRows] = await Promise.all([
    search && scope.materials
      ? materials
          .list(db, groupId, { includeInactive: false, search })
          .then((list) => list.sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true })))
      : Promise.resolve([]),
    search && scope.associates ? associates.search(db, groupId, terms, SEARCH_SHOWN + 1) : Promise.resolve([]),
    inTasks ? events.list(db, groupId) : Promise.resolve([]),
    inTasks ? tasksData.list(db, groupId, { q: search }) : Promise.resolve([]),
  ]);
  const today = todayISO();
  const foundEvents = rankEvents(eventRows, terms, today);
  const foundTasks = rankTasks(taskRows, new Set(foundEvents.map(({ id }) => id)), terms, today);
  return { search, materials: rows, associates: people, events: foundEvents, tasks: foundTasks };
}

export type SearchFound = Awaited<ReturnType<typeof searchAll>>;
