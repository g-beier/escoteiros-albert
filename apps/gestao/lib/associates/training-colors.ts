// Cores do plano de formação na tela, as mesmas da planilha (Doc 19): a do ramo, azul para dirigente e lilás para quem
// tem mais de uma linha/ramo.
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { BRANCH_COLORS, ROLE_COLORS } from "./reports";
import { branchLabels, SCOUT_BRANCHES } from "./model";
import { LINE_LABELS, type LineRef, type TrainingLine, type TrainingNeed } from "./training";

/** Cor de uma linha/ramo: ramo do escotista, azul para dirigente, a de "outros adultos" para as de gestor. */
export function refColor({ line, branch }: LineRef): string {
  if (branch && branch !== "adulto") return BRANCH_COLORS[branch];
  return line === "dirigente" ? ROLE_COLORS.dirigente : FILL_COLOR_HEX.areia;
}

/** A cor comum a todas; lilás quando há mais de uma; null sem nenhuma. */
function commonColor(refs: LineRef[]): string | null {
  const colors = new Set(refs.map(refColor));
  return colors.size > 1 ? FILL_COLOR_HEX.lilas : ([...colors][0] ?? null);
}

/** Cor da pessoa pela situação. Só o ECF não conta como outra linha: a formação segue sendo a do ramo dela. */
export function linesColor(lines: TrainingLine[]): string | null {
  const main = lines.filter((l) => l.line !== "formador" || Math.max(l.completed, l.course) !== 1);
  return commonColor(main.length ? main : lines);
}

/** Cor de uma coluna de necessidades, pelo que ainda está em aberto. */
export const needsColor = (needs: TrainingNeed[]): string | null =>
  commonColor(needs.flatMap((n) => (n.line && !n.done ? [{ line: n.line, branch: n.branch }] : [])));

/** Quem tem mais de uma linha ou ramo. */
export const MIXED_COLOR: string = FILL_COLOR_HEX.lilas;
/** Legenda das cores de pessoa (`linesColor`), na ordem dos ramos; `null` = sem registro no plano. */
export const LINE_COLOR_LEGEND: { color: string | null; label: string }[] = [
  ...SCOUT_BRANCHES.filter((b) => b !== "adulto").map((branch) => ({
    color: refColor({ line: "escotista", branch }),
    label: branchLabels[branch],
  })),
  { color: refColor({ line: "dirigente", branch: null }), label: LINE_LABELS.dirigente },
  { color: MIXED_COLOR, label: "Mais de uma linha ou ramo" },
  { color: refColor({ line: "formador", branch: null }), label: "Gestor de Adultos, de Programa ou Institucional" },
  { color: null, label: "Sem registro" },
];
