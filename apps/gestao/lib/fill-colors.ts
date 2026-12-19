// Paleta de cores de preenchimento (fundos claros, texto preto por cima), a mesma das planilhas do grupo e dos
// relatórios: áreas das Ações, linha "Grupo" e divisões do Inventário. A lista de valores também está nos `check` do
// banco (task_areas, task_display_settings, inventory_locations).

export const FILL_COLORS = ["amarelo", "verde", "grena", "vermelho", "azul", "lilas", "laranja", "cinza"] as const;
export type FillColor = (typeof FILL_COLORS)[number];

export const FILL_COLOR_LABELS: Record<FillColor, string> = {
  azul: "Azul",
  lilas: "Lilás",
  laranja: "Laranja",
  amarelo: "Amarelo",
  verde: "Verde",
  grena: "Grená",
  vermelho: "Vermelho",
  cinza: "Cinza",
};

/** Tom de fundo de cada cor (mesmos das planilhas e dos relatórios: `BRANCH_COLORS`, `ROLE_COLORS`). */
export const FILL_COLOR_HEX: Record<FillColor, string> = {
  azul: "#A4C8F8",
  lilas: "#D9C2F7",
  laranja: "#FFCC99",
  amarelo: "#FFFC9E",
  verde: "#8EE08B",
  grena: "#D9A0B7",
  vermelho: "#F2A09B",
  cinza: "#DCDCDC",
};

export const isFillColor = (value: unknown): value is FillColor =>
  typeof value === "string" && (FILL_COLORS as readonly string[]).includes(value);
