import type { ReactNode } from "react";
import { Piece, U, type Cell, type Color } from "@geas/ui/components/brand-pieces";
import { cn } from "@geas/ui/lib/utils";

/** `start`: ainda não há nada aqui (ou está tudo em dia); `filtered`: os filtros esconderam tudo (falta uma peça). */
export type EmptyArt = "start" | "filtered";

/**
 * Estado vazio de uma lista ou tabela: o que aconteceu (título), por quê ou o que fazer (descrição) e, se houver,
 * a ação. Fica fora da área que rola de lado, para não sumir no celular em tabelas largas.
 * `art`: moldura com as peças da marca, só quando o vazio é a lista principal da tela; em cartão pequeno, diálogo ou
 * lista secundária, só o texto. A moldura segue a largura do lugar: larga, peças nos cantos; estreita, uma fileira.
 */
export function EmptyState({
  title,
  description,
  action,
  art,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  art?: EmptyArt;
  className?: string;
}) {
  const text = (
    <>
      <p className={cn("m-0 font-medium text-foreground", art ? "text-base" : "text-sm")}>{title}</p>
      {description && (
        <p className={cn("m-0 max-w-prose text-muted-foreground", art ? "text-sm text-pretty" : "text-xs")}>
          {description}
        </p>
      )}
      {action && <div className="mt-1.5 flex flex-wrap justify-center gap-2">{action}</div>}
    </>
  );
  if (!art)
    return (
      <div data-slot="empty-state" className={cn("grid justify-items-center gap-1.5 px-4 py-8 text-center", className)}>
        {text}
      </div>
    );
  return (
    <div data-slot="empty-state" className={cn("@container overflow-clip rounded-b-xl", className)}>
      <div className="relative grid justify-items-center gap-1.5 px-4 py-8 text-center @3xl:min-h-56 @3xl:content-center @3xl:px-48">
        <Pieces grid={ROW[art]} className="mb-3 h-7 @3xl:hidden" />
        <BrandCorners art={art} className="hidden h-30 @3xl:block" />
        {text}
      </div>
    </div>
  );
}

/** As peças nos dois cantos de baixo do elemento `relative` em volta; `className` dá a altura. */
export function BrandCorners({ art = "start", className }: { art?: EmptyArt; className?: string }) {
  return (
    <>
      <Pieces grid={LEFT[art]} className={cn("absolute bottom-0 left-0", className)} />
      <Pieces grid={RIGHT} className={cn("absolute right-0 bottom-0", className)} />
    </>
  );
}

/** Peça (com a sobreposição, se houver), `gap` = lugar tracejado da que falta, `fallen` = tombada no chão. */
type Tile = { cell: Cell; color: Color; over?: Cell; overColor?: Color; fallen?: boolean } | "gap" | null;
const tile = (cell: Cell, color: Color, over?: Cell, overColor?: Color): Tile => ({ cell, color, over, overColor });
const FALLEN: Tile = { cell: "S", color: "yellow", over: "Tbl", overColor: "purple", fallen: true };

/** De cima para baixo; a última fileira é o chão. Nenhuma vizinha da mesma cor. */
const left = (art: EmptyArt): Tile[][] => [
  [tile("S", "purple", "Tbr", "green"), null, null, null],
  [tile("S", "orange"), art === "filtered" ? "gap" : tile("Qtr", "yellow"), null, null],
  [
    tile("S", "green", "Qtr", "yellow"),
    tile("S", "purple", "Tbl", "orange"),
    art === "filtered" ? null : tile("Qtr", "green"),
    art === "filtered" ? FALLEN : null,
  ],
];
const LEFT: Record<EmptyArt, Tile[][]> = { start: left("start"), filtered: left("filtered") };
const RIGHT: Tile[][] = [
  [null, null, null, tile("Qtl", "orange")],
  [null, null, tile("Tbr", "green"), tile("S", "purple", "Qbl", "yellow")],
  [null, tile("Qtl", "purple"), tile("S", "yellow", "Ttl", "orange"), tile("S", "green")],
];
const ROW: Record<EmptyArt, Tile[][]> = {
  start: [
    [
      tile("Qtl", "orange"),
      tile("S", "purple", "Tbr", "green"),
      tile("S", "yellow", "Qtr", "orange"),
      tile("Tbl", "green"),
    ],
  ],
  filtered: [[tile("Qtl", "orange"), tile("S", "purple", "Tbr", "green"), "gap", tile("Tbl", "green"), null, FALLEN]],
};

/** Decorativo: o texto diz tudo. */
function Pieces({ grid, className }: { grid: Tile[][]; className?: string }) {
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={`0 0 ${grid[0].length * U} ${grid.length * U}`}
      className={cn("pointer-events-none w-auto overflow-visible", className)}
    >
      {grid.flatMap((row, y) =>
        row.map((piece, x) => {
          if (!piece) return null;
          const key = `${y}-${x}`;
          if (piece === "gap")
            return (
              <rect
                key={key}
                x={x * U + 0.6}
                y={y * U + 0.6}
                width={U - 1.2}
                height={U - 1.2}
                rx={0.6}
                className="fill-none stroke-muted-foreground/60"
                strokeWidth={0.5}
                strokeDasharray="1.5 1.1"
              />
            );
          const turn = piece.fallen ? ` rotate(-12 0 ${U})` : "";
          return (
            <g key={key} transform={`translate(${x * U} ${y * U})${turn}`}>
              <Piece
                bleed={0.08}
                cell={piece.cell}
                color={piece.color}
                overlay={piece.over && piece.overColor ? { cell: piece.over, color: piece.overColor } : undefined}
              />
            </g>
          );
        }),
      )}
    </svg>
  );
}
