/**
 * Endereço de uma lista com os filtros de origem (a "última lista" lembrada na aba, components/shell/last-list.tsx).
 * Só aceita o caminho da própria lista e os parâmetros conhecidos: nada de open redirect nem de avisos (`excluido`)
 * que apareceriam de novo na volta. Qualquer outra coisa vira a lista sem filtros.
 */
function filteredListHref(path: string, keys: readonly string[], raw: string | null | undefined) {
  const [pathname, search = ""] = (raw ?? "").split("#")[0]!.split("?", 2);
  if (pathname !== path) return path;
  const query = new URLSearchParams(
    [...new URLSearchParams(search)].filter(([key, value]) => keys.includes(key) && value),
  );
  return query.size ? `${path}?${query}` : path;
}

export const ASSOCIATES_LIST = "/associados";
export const TASKS_LIST = "/acoes/lista";

export const associatesListHref = (raw: string | null | undefined) =>
  filteredListHref(ASSOCIATES_LIST, ["ramo", "situacao", "q", "revisao", "registro", "ordem"], raw);

export const tasksListHref = (raw: string | null | undefined) =>
  filteredListHref(TASKS_LIST, ["ano", "aba", "tipo", "ver", "q", "minhas", "situacao", "definir"], raw);
