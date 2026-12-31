/**
 * As formas do manual da marca (quadrado, triângulo e quarto de círculo) desenhadas em células encostadas, sem vão.
 * Usadas nos estados vazios (`EmptyState`), nas telas de status (`BrandMosaic`) e no login (`BrandFloor`). Cores MIV só como forma (Brand-as-Shape Rule).
 */
export type Color = "purple" | "green" | "orange" | "yellow";
const FILL: Record<Color, string> = {
  purple: "fill-brand-purple",
  green: "fill-brand-green",
  orange: "fill-brand-orange",
  yellow: "fill-brand-yellow",
};

/**
 * Peças de uma célula: `S` quadrado; `Q` + canto arredondado (tl, tr, br, bl); `T` + canto do ângulo reto do
 * triângulo; `.` vazio.
 */
export type Cell = string;

export type Overlay = { cell: Cell; color: Color };

export const U = 10; // unidade do desenho: uma peça (o tamanho na tela vem de `--tile`)

// as bordas encostadas de duas peças deixam um fio claro do antisserrilhado: cada forma passa um pouco da célula (em
// unidades do desenho; peças grandes na tela pedem menos)
const BLEED = 0.2;

/** Peça numa célula U × U com o canto em (0, 0): a forma e, por cima, a sobreposição. Sem vão entre as peças. */
export function Piece({
  cell,
  color,
  overlay,
  bleed = BLEED,
}: {
  cell: Cell;
  color: Color;
  overlay?: Overlay;
  bleed?: number;
}) {
  return (
    <>
      <Shape cell={cell} bleed={bleed} className={FILL[color]} />
      {overlay && <Shape cell={overlay.cell} bleed={bleed} className={FILL[overlay.color]} />}
    </>
  );
}

function Shape({ cell, bleed, className }: { cell: Cell; bleed: number; className: string }) {
  const kind = cell[0];
  const corner = cell.slice(1);
  const c = U / 2;
  if (kind === "S")
    return <rect x={-bleed} y={-bleed} width={U + 2 * bleed} height={U + 2 * bleed} className={className} />;
  // triângulo e quarto passam da célula na mesma medida do quadrado (escala em torno do centro), senão a borda da
  // peça de baixo aparece como um fio em volta da sobreposição
  const grow = `translate(${c} ${c}) scale(${(U + 2 * bleed) / U}) translate(${-c} ${-c})`;
  if (kind === "T") {
    // ângulo reto no canto pedido: o triângulo base tem o ângulo em cima à direita
    const turn = { tr: 0, br: 90, bl: 180, tl: 270 }[corner] ?? 0;
    return (
      <polygon points={`0,0 ${U},0 ${U},${U}`} transform={`${grow} rotate(${turn} ${c} ${c})`} className={className} />
    );
  }
  // quarto de círculo: o centro fica no canto oposto ao arredondado (base: centro em cima à esquerda, canto
  // arredondado embaixo à direita)
  const turn = { br: 0, bl: 90, tl: 180, tr: 270 }[corner] ?? 0;
  return (
    <path
      d={`M0 0H${U}A${U} ${U} 0 0 1 0 ${U}Z`}
      transform={`${grow} rotate(${turn} ${c} ${c})`}
      className={className}
    />
  );
}
