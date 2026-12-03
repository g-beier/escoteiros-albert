import type { CSSProperties } from "react";
import { cn } from "@geas/ui/lib/utils";

/**
 * O código da tela de status (404, 500, 403) escrito com as formas da marca, as mesmas do site: cada algarismo é
 * uma grade de 3 × 5 peças justapostas, sem vão, com quadrados nas hastes e quartos de círculo nos cantos redondos;
 * por cima de boa parte dos quadrados vai um triângulo ou um quarto de círculo de outra cor, a sobreposição das
 * peças do manual (`overlayAt`). Cada peça tem a sua cor, espalhadas pela grade. O estado mexe em algumas peças:
 * - `faltando` (404): duas peças caíram do número e estão no chão; o lugar delas fica tracejado;
 * - `fora-do-lugar` (500): o número desmoronou mais, e as peças tombadas se espalham no chão;
 * - `de-fora` (403): o número está inteiro e uma peça ficou do lado de fora, no chão.
 * As peças caem uma vez ao abrir (sem animação para quem pede menos movimento). Decorativo (`aria-hidden`): o texto
 * da tela diz tudo. Cores MIV só como forma (Brand-as-Shape Rule).
 */
export type MosaicState = "faltando" | "fora-do-lugar" | "de-fora";

type Color = "purple" | "green" | "orange" | "yellow";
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
type Cell = string;
const GLYPHS: Record<string, Cell[][]> = {
  "0": [
    ["Qtl", "S", "Qtr"],
    ["S", ".", "S"],
    ["S", ".", "S"],
    ["S", ".", "S"],
    ["Qbl", "S", "Qbr"],
  ],
  // 4 aberto: duas hastes e a barra; o canto de baixo da haste curta arredondado, sem diagonal em meio-triângulo
  "4": [
    ["S", ".", "S"],
    ["S", ".", "S"],
    ["Qbl", "S", "S"],
    [".", ".", "S"],
    [".", ".", "S"],
  ],
  "5": [
    ["S", "S", "S"],
    ["S", ".", "."],
    ["S", "S", "Qtr"],
    [".", ".", "S"],
    ["S", "S", "Qbr"],
  ],
  "3": [
    ["S", "S", "Qtr"],
    [".", ".", "S"],
    [".", "S", "S"],
    [".", ".", "S"],
    ["S", "S", "Qbr"],
  ],
};

/** Peça que caiu: algarismo, coluna e linha de origem; onde para no chão (coluna, em unidades) e o quanto tomba. */
type Fall = { digit: number; col: number; row: number; x: number; tilt: number };
/** Peça solta que já estava no chão (os cacos espalhados): forma, cor, posição em unidades e inclinação. */
type Loose = { cell: Cell; color: Color; x: number; tilt: number; overlay?: Overlay };

const STATES: Record<MosaicState, { code: string; falls: Fall[]; loose: Loose[]; outside?: Cell }> = {
  faltando: {
    code: "404",
    falls: [
      { digit: 1, col: 2, row: 1, x: 3.7, tilt: -9 },
      { digit: 2, col: 0, row: 1, x: 8.2, tilt: 14 },
    ],
    loose: [
      { cell: "Tbl", color: "yellow", x: 0.4, tilt: 0 },
      { cell: "Qbr", color: "purple", x: 5.6, tilt: -4 },
    ],
  },
  "fora-do-lugar": {
    code: "500",
    falls: [
      { digit: 0, col: 2, row: 0, x: 1.3, tilt: 11 },
      { digit: 1, col: 2, row: 4, x: 4.2, tilt: -6 },
      { digit: 1, col: 0, row: 2, x: 5.3, tilt: 21 },
      { digit: 2, col: 1, row: 0, x: 8.7, tilt: -13 },
    ],
    loose: [
      { cell: "Tbr", color: "green", x: 0, tilt: 0 },
      { cell: "S", color: "yellow", x: 6.4, tilt: 7, overlay: { cell: "Tbl", color: "orange" } },
      { cell: "Tbl", color: "purple", x: 10, tilt: 0 },
    ],
  },
  "de-fora": { code: "403", falls: [], loose: [], outside: "S" },
};

const PALETTE: Color[] = ["purple", "green", "orange", "yellow"];
/**
 * Cor de cada peça, espalhada pela grade toda: um passo de cor por coluna e dois por linha, então nenhuma peça tem a
 * vizinha (do lado, em cima, embaixo ou na diagonal) da mesma cor; o algarismo desloca o padrão.
 */
const colorAt = (digit: number, col: number, row: number) => PALETTE[(digit * 4 + col + row * 2 + digit) % 4];

const U = 10; // unidade do desenho: uma peça (o tamanho na tela vem de `--tile`)
const ROWS = 5;
const FLOOR = ROWS * U + 1.6 * U; // linha do chão, abaixo do número, onde as peças caídas param

/**
 * Sobreposição: como nas peças do manual, um quadrado de uma cor leva por cima um triângulo ou um quarto de círculo
 * de outra. Só os quadrados das hastes (os quartos dos cantos ficam lisos, para o contorno do número continuar
 * legível); a variação é fixa por posição, sem sorteio, para a tela não mudar a cada visita.
 */
type Overlay = { cell: Cell; color: Color };
const CORNERS = ["tl", "tr", "br", "bl"] as const;
function overlayAt(digit: number, col: number, row: number, base: Color): Overlay | undefined {
  const h = (digit * 13 + col * 7 + row * 11 + col * row) % 9;
  if (h < 3) return undefined;
  const corner = CORNERS[(col + row * 3 + digit) % 4];
  const shift = 1 + (h % 3); // 1 a 3 passos na paleta: nunca a cor do quadrado
  const color = PALETTE[(PALETTE.indexOf(base) + shift) % 4];
  return { cell: `${h < 6 ? "T" : "Q"}${corner}`, color };
}

/** Peça numa célula U × U com o canto em (0, 0): a forma e, por cima, a sobreposição. Sem vão entre as peças. */
function Piece({ cell, color, overlay }: { cell: Cell; color: Color; overlay?: Overlay }) {
  return (
    <>
      <Shape cell={cell} className={FILL[color]} />
      {overlay && <Shape cell={overlay.cell} className={FILL[overlay.color]} />}
    </>
  );
}

/** Uma peça da grade do código, com a cor e a sobreposição da posição dela. */
function GridPiece({ code, digit, col, row }: { code: string; digit: number; col: number; row: number }) {
  const cell = GLYPHS[code[digit]][row][col];
  const color = colorAt(digit, col, row);
  return <Piece cell={cell} color={color} overlay={cell === "S" ? overlayAt(digit, col, row, color) : undefined} />;
}

// as bordas encostadas de duas peças deixam um fio claro do antisserrilhado: cada forma passa um pouco da célula
const BLEED = 0.2;

function Shape({ cell, className }: { cell: Cell; className: string }) {
  const kind = cell[0];
  const corner = cell.slice(1);
  const c = U / 2;
  if (kind === "S")
    return <rect x={-BLEED} y={-BLEED} width={U + 2 * BLEED} height={U + 2 * BLEED} className={className} />;
  // triângulo e quarto passam da célula na mesma medida do quadrado (escala em torno do centro), senão a borda da
  // peça de baixo aparece como um fio em volta da sobreposição
  const bleed = `translate(${c} ${c}) scale(${(U + 2 * BLEED) / U}) translate(${-c} ${-c})`;
  if (kind === "T") {
    // ângulo reto no canto pedido: o triângulo base tem o ângulo em cima à direita
    const turn = { tr: 0, br: 90, bl: 180, tl: 270 }[corner] ?? 0;
    return (
      <polygon points={`0,0 ${U},0 ${U},${U}`} transform={`${bleed} rotate(${turn} ${c} ${c})`} className={className} />
    );
  }
  // quarto de círculo: o centro fica no canto oposto ao arredondado (base: centro em cima à esquerda, canto
  // arredondado embaixo à direita)
  const turn = { br: 0, bl: 90, tl: 180, tr: 270 }[corner] ?? 0;
  return (
    <path
      d={`M0 0H${U}A${U} ${U} 0 0 1 0 ${U}Z`}
      transform={`${bleed} rotate(${turn} ${c} ${c})`}
      className={className}
    />
  );
}

export function BrandMosaic({ state, className }: { state: MosaicState; className?: string }) {
  const { code, falls, loose, outside } = STATES[state];
  const digitX = (digit: number) => digit * 4 * U; // 3 colunas + 1 de vão
  const columns = code.length * 4 - 1 + (outside ? 2 : 0);
  const width = columns * U;
  const fell = (digit: number, col: number, row: number) =>
    falls.some((fall) => fall.digit === digit && fall.col === col && fall.row === row);

  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={`0 0 ${width} ${FLOOR + 0.6}`}
      // a largura acompanha o número de colunas, para a peça ter o mesmo tamanho (`--tile`) em todo estado
      style={{ width: `calc(var(--tile, 1.5rem) * ${width / U})` }}
      className={cn("geas-mosaic block h-auto max-w-full shrink-0 overflow-visible", className)}
    >
      {[...code].map((char, digit) =>
        GLYPHS[char].map((cells, row) =>
          cells.map((cell, col) => {
            if (cell === ".") return null;
            const x = digitX(digit) + col * U;
            const y = row * U;
            if (fell(digit, col, row))
              // o lugar de onde a peça caiu: contorno tracejado do tamanho dela
              return (
                <rect
                  key={`${digit}-${row}-${col}`}
                  x={x + 0.4}
                  y={y + 0.4}
                  width={U - 0.8}
                  height={U - 0.8}
                  rx={0.6}
                  className="fill-none stroke-muted-foreground/45"
                  strokeWidth={0.6}
                  strokeDasharray="1.5 1.1"
                />
              );
            return (
              <g key={`${digit}-${row}-${col}`} transform={`translate(${x} ${y})`}>
                <GridPiece code={code} digit={digit} col={col} row={row} />
              </g>
            );
          }),
        ),
      )}

      {/* o chão onde as peças param */}
      <line x1={0} x2={width} y1={FLOOR + 0.3} y2={FLOOR + 0.3} className="stroke-border" strokeWidth={0.6} />

      {loose.map((piece, index) => (
        <g
          key={`solta-${index}`}
          transform={`translate(${piece.x * U} ${FLOOR - U}) rotate(${piece.tilt} ${U / 2} ${U})`}
        >
          <Piece cell={piece.cell} color={piece.color} overlay={piece.overlay} />
        </g>
      ))}

      {falls.map((fall, index) => {
        const restX = fall.x * U;
        const restY = FLOOR - U;
        const fromX = digitX(fall.digit) + fall.col * U - restX;
        const fromY = fall.row * U - restY;
        return (
          <g key={index} transform={`translate(${restX} ${restY})`}>
            <g
              className="geas-mosaic__fallen"
              style={
                {
                  "--from-x": `${fromX}px`,
                  "--from-y": `${fromY}px`,
                  "--tilt": `${fall.tilt}deg`,
                  animationDelay: `${250 + index * 140}ms`,
                } as CSSProperties
              }
            >
              <GridPiece code={code} digit={fall.digit} col={fall.col} row={fall.row} />
            </g>
          </g>
        );
      })}

      {outside && (
        <g transform={`translate(${width - U} ${FLOOR - U}) rotate(-8 ${U / 2} ${U})`}>
          <Piece cell={outside} color="yellow" overlay={{ cell: "Qtr", color: "purple" }} />
        </g>
      )}
    </svg>
  );
}
