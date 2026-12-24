import type { ComponentType } from "react";
import { ACTIONS } from "./demos/actions";
import { FEEDBACK } from "./demos/feedback";
import { FIELDS } from "./demos/fields";
import { LISTS } from "./demos/lists";
import { NAVIGATION } from "./demos/navigation";

export type Demo = {
  title: string;
  /** Arquivos de `src/components` que o exemplo mostra. */
  of: readonly string[];
  /** Ocupa a linha inteira. */
  wide?: boolean;
  Example: ComponentType;
};

export const DEMO_GROUPS: { title: string; demos: Demo[] }[] = [
  { title: "Ações", demos: ACTIONS },
  { title: "Campos", demos: FIELDS },
  { title: "Listas e tabelas", demos: LISTS },
  { title: "Avisos e janelas", demos: FEEDBACK },
  { title: "Navegação", demos: NAVIGATION },
];

/** Componentes sem desenho próprio, ou que só aparecem durante a navegação. */
export const WITHOUT_VISUAL: Record<string, string> = {
  link: "link do Next sem prefetch; aparece dentro de outros exemplos",
  "navigation-progress": "barra no topo enquanto a próxima tela carrega; precisa das rotas do app",
  "submit-shortcut": "Ctrl/⌘+Enter envia o formulário; ligado nesta página",
};

/** Arquivos de componentes que nenhum exemplo cita: o aviso no fim da página lembra de criar um. */
export function withoutExample(): string[] {
  const shown = new Set([...DEMO_GROUPS.flatMap((g) => g.demos.flatMap((d) => d.of)), ...Object.keys(WITHOUT_VISUAL)]);
  return Object.keys(import.meta.glob("../src/components/*.tsx"))
    .map((file) => file.split("/").at(-1)!.replace(".tsx", ""))
    .filter((name) => !shown.has(name));
}
