/**
 * Preferências de como cada pessoa vê uma tela (agrupar, recolher, ocultar), guardadas em cookie neste aparelho: o
 * servidor já monta a tela do jeito escolhido. O que muda quais dados aparecem fica na URL, não aqui.
 */
export type ViewCookie = { name: string; path: string };

export const CALENDAR_FOLDED: ViewCookie = { name: "geas-calendar-folded", path: "/acoes/calendario" };
export const CALENDAR_PREPARATION: ViewCookie = { name: "geas-calendar-preparation", path: "/acoes/calendario" };
export const MONTH_GROUPING: ViewCookie = { name: "geas-acoes-agrupar", path: "/acoes/mes" };
export const FORECAST_GROUPING: ViewCookie = {
  name: "geas-previsao-agrupar",
  path: "/associados/formacao/previsao",
};
export const FEES_GROUPING: ViewCookie = { name: "geas-mensalidades-agrupar", path: "/financeiro/mensalidades" };
export const FEES_FOLDED: ViewCookie = { name: "geas-mensalidades-recolhidas", path: "/financeiro/mensalidades" };

const YEAR_SECONDS = 365 * 24 * 60 * 60;

/** Texto do cookie; vazio apaga. */
export const viewCookie = ({ name, path }: ViewCookie, value: string | readonly string[]) => {
  const text = typeof value === "string" ? value : value.length ? JSON.stringify(value) : "";
  return `${name}=${encodeURIComponent(text)}; Path=${path}; Max-Age=${text ? YEAR_SECONDS : 0}; SameSite=Lax`;
};

/** Guarda a preferência (no navegador). */
export function rememberView(cookie: ViewCookie, value: string | readonly string[]) {
  document.cookie = viewCookie(cookie, value);
}

/** Lista guardada por `rememberView`, já decodificada por `cookies()` do Next; valor estragado = lista vazia. */
export function viewList(value: string | undefined): string[] {
  try {
    const list: unknown = JSON.parse(value ?? "[]");
    return Array.isArray(list) ? list.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}
