// Largura da coluna de nomes ajustável (grade de frequência dos jovens, controle de dados): guardada num cookie do
// aparelho (preferência de tela, sem dado do grupo), lido no servidor para a página já abrir na largura escolhida.

export const NAME_WIDTH = { default: 176, min: 120, max: 420 } as const;

/** Cookie de cada coluna (path /associados). */
export const NAME_WIDTH_COOKIES = {
  frequencia: "assoc_frequencia_nome",
  controle: "assoc_controle_nome",
} as const;
export type NameWidthKey = keyof typeof NAME_WIDTH_COOKIES;

export const clampNameWidth = (px: number) => Math.round(Math.min(NAME_WIDTH.max, Math.max(NAME_WIDTH.min, px)));

/** Valor do cookie → largura em px (inválido ou ausente = padrão). */
export function nameWidthOf(value: string | undefined): number {
  const px = Number(value);
  return value && Number.isFinite(px) ? clampNameWidth(px) : NAME_WIDTH.default;
}
