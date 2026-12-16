import type { FunctionKind } from "./controls";
import { branchLabels, SCOUT_BRANCHES, type AssociateProfile, type ScoutBranch } from "./model";

// Grupos da lista de associados: só por ramo (sem seção nem equipe). Adultos se dividem em Escotistas, Diretores,
// Honoríficos, Colaboradores, Contribuintes, Comissão Fiscal (um adulto com várias funções aparece em cada uma) e Sem função. Na aba Todos, um subtítulo por ramo; na aba de um
// ramo de jovens, um só grupo; na aba Adultos, só os subgrupos.

export type ListGroup = { key: string; level: "root" | "sub"; label: string; count: number; rows: AssociateProfile[] };

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base", numeric: true });
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR");

/** Busca por nome, sem diferenciar acentos e maiúsculas. */
export function matchesQuery(name: string, query: string | undefined) {
  const term = fold(query?.trim() ?? "");
  return !term || fold(name).includes(term);
}

/** Subgrupos dos adultos pela função ativa (id → tipos ativos); vazios não aparecem. */
export function adultGroups(adults: AssociateProfile[], kinds: Map<string, Set<FunctionKind>>): ListGroup[] {
  const sorted = [...adults].sort(byName);
  const groups: ListGroup[] = [
    {
      key: "adulto-escotista",
      level: "sub",
      label: "Escotistas",
      count: 0,
      rows: sorted.filter((a) => kinds.get(a.id)?.has("escotista")),
    },
    {
      key: "adulto-dirigente",
      level: "sub",
      label: "Diretores",
      count: 0,
      rows: sorted.filter((a) => kinds.get(a.id)?.has("dirigente")),
    },
    {
      key: "adulto-honorifico",
      level: "sub",
      label: "Honoríficos",
      count: 0,
      rows: sorted.filter((a) => kinds.get(a.id)?.has("honorifico")),
    },
    {
      key: "adulto-colaborador",
      level: "sub",
      label: "Colaboradores",
      count: 0,
      rows: sorted.filter((a) => kinds.get(a.id)?.has("colaborador")),
    },
    {
      key: "adulto-contribuinte",
      level: "sub",
      label: "Contribuintes",
      count: 0,
      rows: sorted.filter((a) => kinds.get(a.id)?.has("contribuinte")),
    },
    {
      key: "adulto-comissao-fiscal",
      level: "sub",
      label: "Comissão Fiscal",
      count: 0,
      rows: sorted.filter((a) => kinds.get(a.id)?.has("comissao_fiscal")),
    },
    {
      key: "adulto-sem-funcao",
      level: "sub",
      label: "Sem função",
      count: 0,
      rows: sorted.filter((a) => !kinds.get(a.id)?.size),
    },
  ];
  return groups.filter((g) => g.rows.length).map((g) => ({ ...g, count: g.rows.length }));
}

/** Subtítulos e linhas na ordem da tabela (os rótulos de grupo só aparecem quando há linhas). */
export function listGroups(
  rows: AssociateProfile[],
  branch: ScoutBranch | "",
  kinds: Map<string, Set<FunctionKind>> = new Map(),
): ListGroup[] {
  const groups: ListGroup[] = [];
  for (const current of branch ? [branch] : SCOUT_BRANCHES) {
    const inBranch = rows.filter((row) => row.branch === current).sort(byName);
    if (!inBranch.length) continue;
    if (current === "adulto") {
      if (!branch) groups.push({ key: current, level: "root", label: "Adultos", count: inBranch.length, rows: [] });
      groups.push(...adultGroups(inBranch, kinds));
    } else
      groups.push({
        key: current,
        level: "root",
        label: branchLabels[current],
        count: inBranch.length,
        rows: inBranch,
      });
  }
  return groups;
}

/** Ordem das linhas de um cartão da lista: nome (padrão), nascimento ou seção/equipe, crescente ou decrescente. */
export const CARD_SORTS = ["nome", "nascimento", "equipe"] as const;
export type CardSortField = (typeof CARD_SORTS)[number];
export type CardSort = { field: CardSortField; dir: "asc" | "desc" };
export const DEFAULT_CARD_SORT: CardSort = { field: "nome", dir: "asc" };

/**
 * Lê `ordem` da URL: um valor `<cartão>:<campo>[-desc]` por cartão fora da ordem padrão (`?ordem=lobinho:nascimento-desc
 * &ordem=adulto:equipe`). Valores desconhecidos são ignorados.
 */
export function cardSorts(raw: string | string[] | undefined): Map<string, CardSort> {
  const sorts = new Map<string, CardSort>();
  for (const value of [raw ?? []].flat()) {
    const at = value.lastIndexOf(":");
    if (at <= 0) continue;
    const token = value.slice(at + 1);
    const dir = token.endsWith("-desc") ? "desc" : "asc";
    const field = dir === "desc" ? token.slice(0, -"-desc".length) : token;
    if (!(CARD_SORTS as readonly string[]).includes(field)) continue;
    if (field === "nome" && dir === "asc") continue;
    sorts.set(value.slice(0, at), { field: field as CardSortField, dir });
  }
  return sorts;
}

/** Ordem que o cabeçalho `field` aplica: a mesma coluna inverte a direção; outra coluna começa crescente. */
export function nextCardSort(current: CardSort, field: CardSortField): CardSort {
  return current.field === field ? { field, dir: current.dir === "asc" ? "desc" : "asc" } : { field, dir: "asc" };
}

/** Valores de `ordem` com a do cartão `key` trocada por `sort` (a padrão, nome crescente, some da URL). */
export function withCardSort(sorts: Map<string, CardSort>, key: string, sort: CardSort): string[] {
  const next = new Map(sorts);
  if (sort.field === DEFAULT_CARD_SORT.field && sort.dir === DEFAULT_CARD_SORT.dir) next.delete(key);
  else next.set(key, sort);
  return [...next].map(([card, { field, dir }]) => `${card}:${field}${dir === "desc" ? "-desc" : ""}`);
}

/** Seção › equipe da linha; para escotistas, as seções em que atuam (`scouterOf`). */
export function placeOf(associate: AssociateProfile, scouterOf?: string[]): string {
  return scouterOf?.join(", ") || [associate.section, associate.patrol].filter(Boolean).join(" › ");
}

/**
 * Linhas na ordem pedida, empate desfeito pelo nome (A→Z). Nascimento: crescente = mais velho primeiro. Patrulha:
 * seção e depois equipe (sem acento); para escotistas conta a lista de seções em que atuam (`scouterOf`). Sem data
 * ou sem seção/equipe vão para o fim nas duas direções.
 */
export function sortRows(
  rows: AssociateProfile[],
  sort: CardSort,
  scouterOf: (associate: AssociateProfile) => string[] | undefined = () => undefined,
): AssociateProfile[] {
  const sign = sort.dir === "desc" ? -1 : 1;
  if (sort.field === "nome") return [...rows].sort((a, b) => sign * byName(a, b));
  const keyOf = (associate: AssociateProfile): string[] => {
    if (sort.field === "nascimento") return [associate.birth_date ?? ""];
    const sections = scouterOf(associate);
    return sections?.length
      ? [fold(sections.join(", "))]
      : [fold(associate.section ?? ""), fold(associate.patrol ?? "")];
  };
  return [...rows].sort((a, b) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
      const x = ka[i] ?? "";
      const y = kb[i] ?? "";
      if (x !== y) return !x ? 1 : !y ? -1 : sign * x.localeCompare(y, "pt-BR", { numeric: true });
    }
    return byName(a, b);
  });
}

/**
 * Jovens de um cartão divididos como no Doc 10: "Registro definitivo" e depois "Registro provisório". Sem nenhum
 * provisório, um grupo só, sem subtítulo (o cartão fica como antes).
 */
export function byRegistration(key: string, rows: AssociateProfile[]): ListGroup[] {
  const provisional = rows.filter((row) => row.registration === "provisorio");
  if (!provisional.length) return [{ key, level: "root", label: "", count: rows.length, rows }];
  const definitive = rows.filter((row) => row.registration !== "provisorio");
  return [
    {
      key: `${key}-definitivo`,
      level: "sub",
      label: "Registro definitivo",
      count: definitive.length,
      rows: definitive,
    },
    {
      key: `${key}-provisorio`,
      level: "sub",
      label: "Registro provisório",
      count: provisional.length,
      rows: provisional,
    },
  ].filter((group) => group.count) as ListGroup[];
}
