import { upperCaseName } from "@geas/ui/lib/text";
import type { MatrixPerson } from "./controls";

// Familiares dos jovens (041): mãe, pai ou outro (irmã, avó…), com os papéis de responsável legal e financeiro.
// Um familiar pode estar ligado a vários jovens (irmãos) e pode ser também associado. Puro.

export const KINSHIPS = ["mae", "pai", "outro"] as const;
export type Kinship = (typeof KINSHIPS)[number];
export const kinshipLabels: Record<Kinship, string> = { mae: "Mãe", pai: "Pai", outro: "Outro" };
export const isKinship = (value: string): value is Kinship => (KINSHIPS as readonly string[]).includes(value);

/** Linha de `relatives` (familiares do grupo). */
export type Relative = { id: string; name: string; associate_id: string | null; notes: string | null };

/** Linha de `relative_link_rows`: o vínculo jovem × familiar. `sibling_count` = outros jovens ligados ao mesmo familiar. */
export type RelativeLink = {
  id: string;
  associate_id: string;
  relative_id: string;
  relative_name: string;
  relative_associate_id: string | null;
  kinship: Kinship;
  kinship_note: string | null;
  legal: boolean;
  financial: boolean;
  position: number;
  sibling_count: number;
};

/** Parentesco em texto: "Mãe", "Pai" ou a descrição do "outro" (ex.: "Irmã"). */
export const kinshipText = (link: Pick<RelativeLink, "kinship" | "kinship_note">) =>
  link.kinship === "outro" ? link.kinship_note?.trim() || kinshipLabels.outro : kinshipLabels[link.kinship];

/** Papel do vínculo: "responsável legal" ou "familiar" (o financeiro é o "$" ao lado, um só por jovem; 069). */
export function roleText(link: Pick<RelativeLink, "legal">): string {
  return link.legal ? "responsável legal" : "familiar";
}

export const siblingText = (count: number) =>
  count === 1 ? "compartilhado com 1 irmão" : `compartilhado com ${count} irmãos`;

/** Ordem dos vínculos de um jovem: posição, depois mãe, pai, outro, e nome. */
export function orderedLinks<T extends Pick<RelativeLink, "position" | "kinship" | "relative_name">>(links: T[]): T[] {
  return [...links].sort(
    (a, b) =>
      a.position - b.position ||
      KINSHIPS.indexOf(a.kinship) - KINSHIPS.indexOf(b.kinship) ||
      a.relative_name.localeCompare(b.relative_name, "pt-BR", { sensitivity: "base" }),
  );
}

/**
 * Ordem dos familiares de um jovem em toda parte (ficha, matriz do controle de dados, relatórios): legais primeiro,
 * depois mãe/pai, depois "outro"; dentro de cada grupo, a ordem do cadastro (`orderedLinks`). Mesma prioridade do
 * jovem "casa" (`relativeHomes`).
 */
export function guardianOrder<T extends Pick<RelativeLink, "position" | "kinship" | "relative_name" | "legal">>(
  links: T[],
): T[] {
  const rank = (link: T) => (link.legal ? 0 : 2) + (link.kinship === "outro" ? 1 : 0);
  return orderedLinks(links)
    .map((link, index) => ({ link, index }))
    .sort((a, b) => rank(a.link) - rank(b.link) || a.index - b.index)
    .map(({ link }) => link);
}

/** Vínculos por jovem (id → vínculos em `guardianOrder`). */
export function linksByAssociate<T extends RelativeLink>(links: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const link of links) map.set(link.associate_id, [...(map.get(link.associate_id) ?? []), link]);
  for (const [key, list] of map) map.set(key, guardianOrder(list));
  return map;
}

/**
 * Linhas dos familiares sob um jovem na matriz, na ordem `guardianOrder` (legais primeiro): público "responsavel",
 * parentesco no detalhe. Ativo se algum
 * jovem ligado a ele estiver ativo (desligados sem registro não são cobrados). O familiar que também é associado
 * ativo (`activeAssociates`) fica de fora: os itens dele já são controlados na linha de adulto; se o associado
 * estiver desligado, a linha volta, com as situações próprias do familiar.
 */
export function relativeRows(
  links: RelativeLink[],
  activeRelatives: ReadonlySet<string>,
  activeAssociates: ReadonlySet<string> = new Set(),
): MatrixPerson[] {
  return guardianOrder(links)
    .filter((link) => !link.relative_associate_id || !activeAssociates.has(link.relative_associate_id))
    .map((link) => ({
      id: link.relative_id,
      name: link.relative_name,
      relative: true,
      relativeRole: roleText(link),
      audiences: ["responsavel"],
      active: activeRelatives.has(link.relative_id),
      detail: kinshipText(link),
    }));
}

/** Familiares ligados a pelo menos um jovem ativo. */
export function activeRelativeIds(
  links: Pick<RelativeLink, "associate_id" | "relative_id">[],
  activeAssociates: ReadonlySet<string>,
): Set<string> {
  return new Set(links.filter((link) => activeAssociates.has(link.associate_id)).map((link) => link.relative_id));
}

/** Familiares do grupo que ainda não estão ligados ao jovem (para "vincular existente"), por nome. */
export function linkableRelatives(relatives: Relative[], links: Pick<RelativeLink, "relative_id">[]): Relative[] {
  const linked = new Set(links.map((link) => link.relative_id));
  return relatives
    .filter((r) => !linked.has(r.id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }));
}

/** Descrição do parentesco: obrigatória quando "outro" (até 40 caracteres); ignorada nos outros casos. Devolve a mensagem de erro, ou null. */
export function kinshipNoteError(kinship: Kinship, note: string | null): string | null {
  if (kinship !== "outro") return null;
  if (!note) return "Descreva o parentesco (ex.: irmã, avó).";
  return note.length > 40 ? "Parentesco: no máximo 40 caracteres." : null;
}

/**
 * Jovem "casa" de cada familiar (id do familiar → id do jovem), entre os jovens de `order` (id → posição na
 * lista): o vínculo de responsável legal, depois o de mãe/pai (não "outro"), depois o primeiro da lista. É onde o
 * familiar compartilhado aparece por inteiro (Doc 10, matriz do controle de dados); nos demais, só a referência.
 */
export function relativeHomes(
  links: Pick<RelativeLink, "associate_id" | "relative_id" | "legal" | "kinship">[],
  order: ReadonlyMap<string, number>,
): Map<string, string> {
  const rank = (link: (typeof links)[number]) => [
    link.legal ? 0 : 1,
    link.kinship === "outro" ? 1 : 0,
    order.get(link.associate_id)!,
  ];
  const best = new Map<string, (typeof links)[number]>();
  for (const link of links) {
    if (!order.has(link.associate_id)) continue;
    const current = best.get(link.relative_id);
    if (!current || compare(rank(link), rank(current)) < 0) best.set(link.relative_id, link);
  }
  return new Map([...best].map(([relativeId, link]) => [relativeId, link.associate_id]));
}

function compare(a: number[], b: number[]) {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Opção do seletor "Familiar já cadastrado" no cadastro de um jovem (novo associado e assistente do POP 01). */
export type FamilyChoice = { value: string; label: string; kind: "familiar" | "associado" };

/**
 * Familiares já cadastrados e, depois, associados ativos que ainda não são familiar de ninguém (`a:<id>`: a mãe
 * escotista cujo primeiro filho chega à idade). Quem já é familiar aparece uma vez só, como familiar.
 */
export function familyChoices(
  relatives: Pick<Relative, "id" | "name" | "associate_id">[],
  associates: { id: string; name: string; active: boolean; branch: string }[],
  exclude: string | null = null,
): FamilyChoice[] {
  const asRelative = new Set(relatives.map((r) => r.associate_id).filter(Boolean));
  const byName = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, "pt-BR");
  return [
    ...relatives
      .filter((r) => !exclude || r.associate_id !== exclude)
      .map((r) => ({
        value: r.id,
        label: `${upperCaseName(r.name)}${r.associate_id ? " · associado" : ""}`,
        kind: "familiar" as const,
      }))
      .sort(byName),
    ...associates
      .filter((a) => a.active && a.id !== exclude && !asRelative.has(a.id))
      .map((a) => ({
        value: `a:${a.id}`,
        label: `${upperCaseName(a.name)} · associado${a.branch === "adulto" ? "" : " (jovem)"}`,
        kind: "associado" as const,
      }))
      .sort(byName),
  ];
}
