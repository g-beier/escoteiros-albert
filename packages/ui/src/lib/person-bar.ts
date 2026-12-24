import type { CSSProperties } from "react";
import { NO_COLOR } from "@geas/ui/lib/fill-colors";

/**
 * Barra com a cor da pessoa (`personColors`, em apps/gestao/lib/associates/reports.ts) à esquerda da
 * célula do nome, como a cor do nome no Doc 22. A função ou o ramo sempre aparece também em texto na linha. Familiares não têm: podem ser de jovens de vários ramos.
 */
export function personBar(color: string | null | undefined): { className?: string; style?: CSSProperties } {
  if (!color || color === NO_COLOR) return {};
  return { className: "person-bar", style: { "--person-color": color } as CSSProperties };
}
