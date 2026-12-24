import { FUNCTION_KINDS, functionKindText, type FunctionKind } from "./controls";
import { ALL_SCOUT_BRANCHES, branchLabels, type AssociateProfile, type ScoutBranch } from "./model";

// Lista de associados (/associados): uma tabela só. Cada linha traz os vínculos da pessoa separados (ramo, seções,
// equipe, funções), para filtrar por ramo sem amarrar a tabela à estrutura de seções e equipes. Todos numa tela só.

/** Linha da lista: o associado e os vínculos dele, cada um no seu campo. */
export type ListRow = {
  associate: AssociateProfile;
  branch: ScoutBranch;
  /** Jovem: a seção dele; escotista: as seções em que atua (função ativa). */
  sections: string[];
  /** Equipe (patrulha, matilha…) do jovem. */
  patrol: string | null;
  /** Funções ativas do adulto, na ordem de `FUNCTION_KINDS`. */
  functions: FunctionKind[];
  /** Diretor eleito. */
  elected: boolean;
};

export function listRows(
  associates: AssociateProfile[],
  kinds: Map<string, Set<FunctionKind>>,
  scouterOf: Map<string, string[]>,
  elected: ReadonlySet<string> = new Set(),
): ListRow[] {
  return associates.map((associate) => {
    const own = kinds.get(associate.id);
    return {
      associate,
      branch: associate.branch,
      sections:
        associate.branch === "adulto"
          ? (scouterOf.get(associate.id) ?? [])
          : associate.section
            ? [associate.section]
            : [],
      patrol: associate.branch === "adulto" ? null : associate.patrol,
      functions: own ? FUNCTION_KINDS.filter((kind) => own.has(kind)) : [],
      elected: elected.has(associate.id),
    };
  });
}

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR");
const compareText = (a: string, b: string) => a.localeCompare(b, "pt-BR", { sensitivity: "base", numeric: true });

/** Busca sem diferenciar acentos e maiúsculas; todas as palavras precisam aparecer. */
export function matchesQuery(text: string, query: string | undefined) {
  const words = fold(query ?? "")
    .split(/\s+/)
    .filter(Boolean);
  const haystack = fold(text);
  return words.every((word) => haystack.includes(word));
}

/** Texto em que a busca procura: nome completo e apelido. */
export const searchText = (associate: AssociateProfile) =>
  [associate.name, associate.nickname].filter(Boolean).join(" ");

/**
 * Texto da busca de uma linha da lista: nome, apelido, ramo, seções, equipe e funções. Buscar "alcateia" traz os
 * lobinhos e os escotistas dela; "lobo escoteira", a patrulha Lobo: a busca faz o papel de vários filtros de recorte.
 */
export const rowSearchText = (row: ListRow) =>
  [
    searchText(row.associate),
    branchLabels[row.branch],
    ...row.sections,
    row.patrol,
    ...row.functions.map((kind) => functionKindText(kind, row.elected)),
  ]
    .filter(Boolean)
    .join(" ");

// Ordem ------------------------------------------------------------------------------------------------------------

export const LIST_SORT_FIELDS = ["nome", "ramo", "secao", "equipe", "funcao", "nascimento"] as const;
export type ListSortField = (typeof LIST_SORT_FIELDS)[number];
export type ListSort = { field: ListSortField; dir: "asc" | "desc" };
export const DEFAULT_LIST_SORT: ListSort = { field: "nome", dir: "asc" };

/** `?ordem=campo` ou `campo-desc`; inválido ou ausente = nome A→Z. */
export function parseListSort(raw: string | undefined): ListSort {
  const [field, desc] = (raw ?? "").split("-");
  return (LIST_SORT_FIELDS as readonly string[]).includes(field)
    ? { field: field as ListSortField, dir: desc === "desc" ? "desc" : "asc" }
    : DEFAULT_LIST_SORT;
}

/** Valor de `?ordem=`; a ordem padrão não vai para a URL. */
export const listSortParam = (sort: ListSort): string | null =>
  sort.field === DEFAULT_LIST_SORT.field && sort.dir === DEFAULT_LIST_SORT.dir
    ? null
    : `${sort.field}${sort.dir === "desc" ? "-desc" : ""}`;

/** Clicar no cabeçalho da coluna já ordenada inverte; numa outra, começa crescente. */
export const nextListSort = (current: ListSort, field: ListSortField): ListSort =>
  current.field === field ? { field, dir: current.dir === "asc" ? "desc" : "asc" } : { field, dir: "asc" };

/**
 * Chave de cada campo. Ramo na ordem dos ramos (Filhote… Adulto), função na ordem das funções, nascimento crescente =
 * mais velho primeiro. Vazio fica no fim nas duas direções; o empate se desfaz pelo nome (A→Z).
 */
function sortKey(row: ListRow, field: ListSortField): string | number | null {
  switch (field) {
    case "nome":
      return row.associate.name;
    case "ramo":
      return ALL_SCOUT_BRANCHES.indexOf(row.branch);
    case "secao":
      return row.sections.length ? fold(row.sections.join(", ")) : null;
    case "equipe":
      return row.patrol ? fold(row.patrol) : null;
    case "funcao":
      return row.functions.length ? FUNCTION_KINDS.indexOf(row.functions[0]) : null;
    case "nascimento":
      return row.associate.birth_date;
  }
}

export function sortListRows(rows: ListRow[], sort: ListSort): ListRow[] {
  const sign = sort.dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = sortKey(a, sort.field);
    const y = sortKey(b, sort.field);
    if (x !== y) {
      if (x === null) return 1;
      if (y === null) return -1;
      const diff = typeof x === "number" && typeof y === "number" ? x - y : compareText(String(x), String(y));
      if (diff) return sign * diff;
    }
    return compareText(a.associate.name, b.associate.name);
  });
}
