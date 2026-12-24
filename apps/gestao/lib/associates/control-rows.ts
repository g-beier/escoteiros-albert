// Linhas da matriz do controle de dados (/associados/controle) e dos seus relatórios (Doc 22, pendências): cada
// associado do público com o detalhe (seção do jovem; funções do adulto) e, na aba Jovens, os seus familiares logo
// abaixo. Puro.

import {
  activeFunctionKinds,
  associateAudiences,
  electedDirectors,
  FUNCTION_KINDS,
  functionKindLabels,
  functionKindText,
  scouterSections,
  type AssociateFunction,
  type MatrixAudience,
  type MatrixBlock,
  type MatrixPerson,
} from "./controls";
import { branchLabels, type AssociateProfile } from "./model";
import { personColors } from "./reports";
import { activeRelativeIds, linksByAssociate, relativeHomes, relativeRows, type RelativeLink } from "./relatives";

export type ControlBlocksInput = {
  /** Na ordem da lista (por nome). */
  associates: (Pick<AssociateProfile, "id" | "name" | "branch" | "active" | "section" | "registration"> &
    Partial<Pick<AssociateProfile, "nickname" | "patrol">>)[];
  functions: AssociateFunction[];
  /** Vínculos jovem × familiar (só usados na aba Jovens). */
  links: RelativeLink[];
  audience: MatrixAudience;
  today: string;
  /** Quem entra, além do público (padrão: só os ativos). */
  include?: (person: MatrixPerson) => boolean;
};

/**
 * Blocos da matriz (pessoa e familiares, ainda com o familiar compartilhado sob cada irmão) e a "casa" de cada
 * familiar (`relativeHomes`, pela ordem da lista inteira), para `relativesOnce` depois dos filtros.
 */
export function controlBlocks({
  associates,
  functions,
  links,
  audience,
  today,
  include = (person) => person.active,
}: ControlBlocksInput): { blocks: MatrixBlock[]; homes: Map<string, string> } {
  const kinds = activeFunctionKinds(functions, today);
  const scouterOf = scouterSections(functions, today);
  const elected = electedDirectors(functions, today);
  const colorOf = personColors(functions, today);
  const youthLinks = audience === "jovem" ? links : [];
  const linksOf = linksByAssociate(youthLinks);
  const activeAssociates = new Set(associates.filter((a) => a.active).map((a) => a.id));
  const activeRelatives = activeRelativeIds(youthLinks, activeAssociates);

  const blocks: MatrixBlock[] = associates
    .filter((a) => a.branch === "adulto" || a.registration === "definitivo")
    .map((a): MatrixPerson => {
      const own = kinds.get(a.id);
      const detail =
        a.branch === "adulto"
          ? own
            ? FUNCTION_KINDS.filter((k) => own.has(k))
                .map((k) =>
                  k === "escotista" && scouterOf.has(a.id)
                    ? `${functionKindLabels[k]} (${scouterOf.get(a.id)!.join(", ")})`
                    : functionKindText(k, elected.has(a.id)),
                )
                .join(" · ")
            : "Sem função"
          : (a.section ?? branchLabels[a.branch]);
      // a busca acha a pessoa também pela seção, equipe, ramo e função ("alcateia", "patrulha lobo", "escotista")
      const search = [a.name, a.nickname, branchLabels[a.branch], a.section, a.patrol, detail]
        .filter(Boolean)
        .join(" ");
      return {
        id: a.id,
        name: a.name,
        active: a.active,
        audiences: associateAudiences(a.branch),
        detail,
        search,
        color: colorOf(a),
      };
    })
    .filter((p) => p.audiences.includes(audience) && include(p))
    .map((person) => ({
      person,
      relatives: relativeRows(linksOf.get(person.id) ?? [], activeRelatives, activeAssociates),
    }));
  const homes = relativeHomes(youthLinks, new Map(blocks.map((block, index) => [block.person.id, index])));
  return { blocks, homes };
}
