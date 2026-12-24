// Paleta de cores de preenchimento (fundos claros, texto preto por cima), a mesma das planilhas do grupo e dos
// relatórios: áreas e eventos das Ações, linha "Grupo" e divisões do Inventário. A lista de valores também está nos `check` do
// banco (task_areas, task_events, task_display_settings, inventory_locations).

export const FILL_COLORS = [
  "amarelo",
  "verde",
  "grena",
  "vermelho",
  "azul",
  "lilas",
  "areia",
  "laranja",
  "cinza",
] as const;
export type FillColor = (typeof FILL_COLORS)[number];

export const FILL_COLOR_LABELS: Record<FillColor, string> = {
  azul: "Azul",
  lilas: "Lilás",
  areia: "Areia",
  laranja: "Laranja",
  amarelo: "Amarelo",
  verde: "Verde",
  grena: "Grená",
  vermelho: "Vermelho",
  cinza: "Cinza",
};

/**
 * Fonte única dos tons, os dos documentos do grupo (Docs 10, 13, 14 e 22): ramos (laranja = Filhote, amarelo =
 * Lobinho, verde = Escoteiro, grená = Sênior, vermelho = Pioneiro) e adultos (azul = diretor nomeado, lilás =
 * honorífico, areia = outros adultos), mais o cinza das faixas. `BRANCH_COLORS` e `ROLE_COLORS` (apps/gestao/lib/associates/reports.ts) apontam para cá:
 * nunca repetir o código de uma cor.
 */
export const FILL_COLOR_HEX = {
  amarelo: "#FFFF99",
  verde: "#8DE38D",
  grena: "#D89CB6",
  vermelho: "#FF8B8B",
  azul: "#99CCFF",
  lilas: "#D9C2F7",
  areia: "#D8C3A0",
  laranja: "#FFCC99",
  cinza: "#DCDCDC",
} as const satisfies Record<FillColor, string>;

/** Tons só de pessoas (legenda dos adultos do Doc 22), fora das cores que se escolhem: para escolher, um azul só. */
export const PERSON_COLOR_HEX = {
  /** Diretor eleito. */
  azulForte: "#4BA5FF",
  /** Comissão fiscal. */
  azulClaro: "#C6D9F0",
} as const;

/** Pessoa sem cor (familiares, quem não tem função): célula branca nos PDFs, sem barra nas telas. */
export const NO_COLOR = "#FFFFFF";

export const isFillColor = (value: unknown): value is FillColor =>
  typeof value === "string" && (FILL_COLORS as readonly string[]).includes(value);
