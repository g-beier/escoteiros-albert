// Seções na grade de mensalidades: filtro `secao` e rótulos. Ramos e divisão ficam em lib/associates/model.ts.

import { compareSections } from "@/lib/associates/model";

/** Rótulo de quem não tem seção, na visão por seção e no filtro. */
export const NO_SECTION = "(Sem seção)";
/** Valor do filtro `secao` para quem não tem seção. */
export const NO_SECTION_PARAM = "nenhuma";

type WithSection = { name: string; section: string | null; branch?: string | null };

/** Seções distintas na ordem dos ramos; quem não tem seção fica por último (null). */
export function sectionsOf(associates: WithSection[]): (string | null)[] {
  const named = associates
    .flatMap((a) => {
      const section = a.section?.trim();
      return section ? [{ name: section, branch: a.branch }] : [];
    })
    .sort(compareSections);
  const names = [...new Set(named.map((s) => s.name))];
  return associates.some((a) => !a.section?.trim()) ? [...names, null] : names;
}

/** Filtro de várias seções (`secao=A,B,nenhuma`); lista vazia = todas. */
export function matchesSections(associate: WithSection, filters: string[]) {
  return !filters.length || filters.some((filter) => matchesSection(associate, filter));
}

/** Filtro da URL: nome da seção, `nenhuma` (sem seção) ou ausente (todas). */
export function matchesSection(associate: WithSection, filter: string | undefined) {
  if (!filter) return true;
  if (filter === NO_SECTION_PARAM) return !associate.section?.trim();
  return associate.section?.trim() === filter;
}
