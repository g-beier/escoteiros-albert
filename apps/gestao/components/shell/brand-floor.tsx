import type { CSSProperties } from "react";
import { cn } from "@geas/ui/lib/utils";
import { Piece, U, type Cell, type Color } from "@geas/ui/components/brand-pieces";

/**
 * O pé do login: as peças do manual empilhadas no chão, mais altas nos cantos e soltas no meio. Decorativo. Ocupa no
 * layout só a altura da primeira fileira (o conteúdo nunca encosta nas peças do meio); os cantos sobem por cima do
 * espaço vazio ao lado da coluna. No celular, uma grade própria de 6 colunas ocupa a altura toda.
 */

/** Uma célula: forma e cor, mais a sobreposição, se houver ("S", "orange", "Tbr", "purple"). `.` é vazio. */
type Tile = readonly [cell: Cell, color: Color, over?: Cell, overColor?: Color] | null;

const _ = null;
/** De cima para baixo; a última fileira é o chão. */
const WIDE: Tile[][] = [
  [["S", "orange", "Tbr", "purple"], _, _, _, _, _, _, _, _, _, _, _, _, _, ["S", "orange", "Tbr", "purple"]],
  [
    ["S", "orange"],
    ["S", "yellow"],
    ["S", "purple"],
    ...Array<Tile>(9).fill(_),
    ["Qtl", "orange"],
    ["Qtr", "yellow"],
    ["S", "purple", "Qtr", "green"],
  ],
  [
    ["S", "purple"],
    ["S", "green", "Qtr", "yellow"],
    ["S", "orange", "Tbr", "green"],
    ["S", "yellow", "Ttr", "purple"],
    ["S", "purple", "Tbl", "green"],
    _,
    ["Qtl", "orange"],
    _,
    _,
    ["S", "green"],
    _,
    ["Qtr", "yellow"],
    ["S", "purple", "Ttl", "green"],
    ["S", "green", "Tbl", "yellow"],
    ["S", "orange", "Qbr", "yellow"],
  ],
];
const NARROW: Tile[][] = [
  [["S", "orange", "Tbr", "purple"], _, _, _, _, ["Qtl", "yellow"]],
  [
    ["S", "green"],
    ["S", "purple", "Qtr", "yellow"],
    _,
    ["Qtl", "orange"],
    ["S", "purple", "Ttl", "green"],
    ["S", "orange"],
  ],
];

function Pieces({ grid, className }: { grid: Tile[][]; className?: string }) {
  const columns = grid[0].length;
  return (
    <svg
      viewBox={`0 0 ${columns * U} ${grid.length * U}`}
      focusable="false"
      className={cn("block h-auto w-full overflow-visible", className)}
    >
      {/* de baixo para cima: cada fileira pousa sobre a anterior */}
      {grid
        .map((row, index) => ({ row, y: index * U, level: grid.length - 1 - index }))
        .reverse()
        .map(({ row, y, level }) =>
          row.map((tile, column) => {
            if (!tile) return null;
            const [cell, color, over, overColor] = tile;
            const fromEdge = Math.min(column, columns - 1 - column);
            return (
              <g key={`${level}-${column}`} transform={`translate(${column * U} ${y})`}>
                <g className="geas-floor__piece" style={{ "--order": level * 3 + fromEdge } as CSSProperties}>
                  <Piece
                    bleed={0.04}
                    cell={cell}
                    color={color}
                    overlay={over && overColor ? { cell: over, color: overColor } : undefined}
                  />
                </g>
              </g>
            );
          }),
        )}
    </svg>
  );
}

export function BrandFloor() {
  return (
    <div aria-hidden className="pointer-events-none overflow-x-clip">
      <Pieces grid={NARROW} className="sm:hidden" />
      <div className="relative aspect-[15/1] max-sm:hidden">
        <Pieces grid={WIDE} className="absolute inset-x-0 bottom-0" />
      </div>
    </div>
  );
}
