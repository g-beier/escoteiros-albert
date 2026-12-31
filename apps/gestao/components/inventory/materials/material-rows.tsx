"use client";

import type { ReactNode } from "react";
import { Link } from "@geas/ui/components/link";
import { TableBody, TableCell, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { chunk, cvRows } from "@/components/shell/cv-rows";
import { SpriteIcon } from "@/components/shell/icon-sprite";
import { dateBR, formatCents } from "@/lib/format";
import type { ColumnId } from "@/lib/inventory/material-list";
import type { ListRow, ListedMaterial, ListedPlace, StockLine } from "@/lib/inventory/material-rows";
import { CONDITION_LABELS, EXPIRY_WARNING_DAYS } from "@/lib/inventory/vocabulary";

/**
 * Corpo da lista de Materiais. Componente cliente só para o payload: o navegador recebe os dados (compactos, ver
 * `lib/inventory/material-rows.ts`) e não a árvore de elementos de cada linha; o HTML continua vindo pronto do servidor.
 * Sem estado nem handlers: seleção, ficha e menu são ouvintes delegados (BulkSelection, StockEditor) que leem o `<tr>`.
 * Em blocos (`cv-rows`) que o navegador pula fora da tela.
 */
export function MaterialRows({
  rows,
  materials,
  locations,
  columns,
  canSelect,
  groupSpan,
}: {
  rows: ListRow[];
  materials: ListedMaterial[];
  locations: ListedPlace[];
  columns: ColumnId[];
  /** Quem escreve seleciona linhas para a edição em massa. */
  canSelect: boolean;
  groupSpan: number;
}) {
  return chunk(rows).map((block, index) => (
    <TableBody key={index} className="cv-rows" style={cvRows(block.length, "2.5rem")}>
      {block.map((row) => {
        if ("group" in row)
          return (
            <GroupRow
              key={`g-${row.href ?? row.group}`}
              label={row.group}
              depth={row.depth}
              columns={groupSpan}
              href={row.href}
              orderHref={row.orderHref}
            />
          );
        const material = materials[row.m];
        const location = row.l === undefined ? undefined : locations[row.l];
        return (
          <MaterialLine
            key={`${location?.id ?? ""}-${material.id}`}
            line={row}
            material={material}
            location={location}
            columns={columns}
            canSelect={canSelect}
          />
        );
      })}
    </TableBody>
  ));
}

/** Recuo por nível da divisão (o local macro não recua). */
const indent = (level: number) => ({ paddingLeft: `${0.75 + Math.max(level, 0) * 1.25}rem` });

/** Linha de subtítulo: local macro (na aba Todos) ou subdivisão, recuada pelo nível. */
function GroupRow({
  depth = 0,
  columns,
  href,
  orderHref,
  label,
}: {
  depth?: number;
  columns: number;
  href?: string;
  orderHref?: string;
  label: string;
}) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell
        colSpan={columns}
        style={depth > 0 ? indent(depth - 1) : undefined}
        className={cn(
          depth === 0
            ? "bg-secondary pt-3 text-sm font-bold"
            : "bg-muted/60 text-xs font-semibold text-muted-foreground",
        )}
      >
        <span className="flex items-center justify-between gap-3">
          {href ? (
            <Link href={href} className="hover:text-foreground hover:underline">
              {label}
            </Link>
          ) : (
            <span>{label}</span>
          )}
          {orderHref && (
            <Link
              href={orderHref}
              className="text-xs font-medium text-primary hover:underline"
              aria-label={`Ordenar os materiais de ${label}`}
            >
              Ordenar
            </Link>
          )}
        </span>
      </TableCell>
    </TableRow>
  );
}

const empty = <span data-e="">—</span>;

/** Faixa do valor unitário: um valor quando todos os lotes/peças têm o mesmo. */
function unitValue({ unit }: StockLine) {
  if (!unit) return empty;
  const [min, max] = unit;
  return min === max ? (
    formatCents(min)
  ) : (
    <span title="Lotes ou peças com valores diferentes">
      {formatCents(min)} – {formatCents(max)}
    </span>
  );
}

/** Validade com o tom de vencido / vencendo (como `Expiry` de lots-table). */
function expiryText({ expiry }: StockLine) {
  if (!expiry) return empty;
  const [date, days] = expiry;
  const tone =
    days < 0
      ? "text-destructive font-semibold"
      : days <= EXPIRY_WARNING_DAYS
        ? "text-caution font-semibold"
        : undefined;
  return (
    <span className={cn("num", tone)} title={days < 0 ? "Vencido" : `Vence em ${days} dias`}>
      {dateBR(date)}
      {days < 0 && " (vencido)"}
    </span>
  );
}

/** Estado (pior condição), como ConditionPill, estilizado pela tabela (`data-cond`). */
function conditionText({ condition, breakdown }: StockLine) {
  if (!condition) return empty;
  return (
    <span data-cond={condition} title={breakdown}>
      {CONDITION_LABELS[condition]}
      {breakdown && (
        <>
          <span aria-hidden className="opacity-70">
            +
          </span>
          <span className="sr-only"> (pior estado; {breakdown})</span>
        </>
      )}
    </span>
  );
}

/** "À venda na Lojinha: 5 un. · R$ 25,00" (ou a faixa de preço dos lotes à venda da divisão). */
function saleLabel([quantity, min, max]: NonNullable<StockLine["sale"]>) {
  const price =
    min == null ? "sem preço" : min === max ? formatCents(min) : `${formatCents(min)} – ${formatCents(max!)}`;
  return `À venda na Lojinha: ${quantity} un. · ${price}`;
}

const CELLS: Record<ColumnId, (line: StockLine, material: ListedMaterial) => ReactNode> = {
  estado: (line) => <td key="estado">{conditionText(line)}</td>,
  quantidade: (line, material) => (
    <td key="quantidade" data-a="q">
      {material.below ? (
        <span
          className="inline-flex items-center gap-1 text-destructive"
          title={`Abaixo do mínimo: ${material.total} de ${material.minimum} no total`}
        >
          <SpriteIcon id="alert" className="size-3.5" />
          <span className="sr-only">Abaixo do mínimo</span>
          {line.quantity}
        </span>
      ) : (
        line.quantity
      )}
      {material.minimum !== undefined && (
        <span data-qty="">
          total {material.total} · mín. {material.minimum}
        </span>
      )}
    </td>
  ),
  anterior1: (line) => (
    <td key="anterior1" data-a="m">
      {line.previous?.[0] ?? "—"}
    </td>
  ),
  anterior2: (line) => (
    <td key="anterior2" data-a="m">
      {line.previous?.[1] ?? "—"}
    </td>
  ),
  validade: (line) => (
    <td key="validade" data-v="">
      {expiryText(line)}
    </td>
  ),
  unitario: (line) => (
    <td key="unitario" data-a="r" data-u="">
      {unitValue(line)}
    </td>
  ),
  total: (line) => (
    <td key="total" data-a="r">
      {line.value ? formatCents(line.value) : empty}
    </td>
  ),
};

/**
 * Material numa divisão: os valores daquela divisão; o nome abre a ficha e o clique direito, o menu da linha.
 * `<tr>`/`<td>` simples (sem as classes de TableRow/TableCell em cada célula); o material e a divisão vão no `<tr>`
 * para o StockEditor.
 */
function MaterialLine({
  line,
  material,
  location,
  columns,
  canSelect,
}: {
  line: StockLine;
  material: ListedMaterial;
  location?: ListedPlace;
  columns: ColumnId[];
  canSelect: boolean;
}) {
  const sale = line.sale && saleLabel(line.sale);
  return (
    <tr
      data-m={material.id}
      data-location={location?.id}
      data-lot={material.lot && ""}
      data-cons={material.consumable && ""}
      data-off={material.inactive && ""}
    >
      {canSelect && (
        <td data-a="b">
          {/* o valor ("material|divisão") sai do `<tr>` (BulkSelection), sem repetir os ids aqui */}
          <input
            type="checkbox"
            data-sel=""
            aria-label={`Selecionar ${material.name}${location ? ` em ${location.path}` : " (sem estoque)"}`}
          />
        </td>
      )}
      <td data-n="" style={indent(location?.depth ?? 0)}>
        {/* `<a>` e não `Link`: o StockEditor intercepta o clique e abre a ficha; com Ctrl/⌘ ou o botão do meio, o
            navegador segue o link. Mil `Link`s pesavam na hidratação. */}
        <a
          href={`/inventario/materiais/${material.id}`}
          data-copy=""
          data-material-sheet=""
          aria-haspopup="dialog"
          draggable={false}
        >
          {material.name}
        </a>
        {sale && (
          <span className="ml-1.5 inline-flex align-middle text-primary" title={sale}>
            <SpriteIcon id="sale" className="size-3.5" />
            <span className="sr-only">{sale}</span>
          </span>
        )}
        {(material.consumable || material.inactive) && (
          <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
            {material.consumable && <span data-tag="">Consumível</span>}
            {material.inactive && <span data-tag="">Inativo</span>}
          </span>
        )}
      </td>
      {columns.map((id) => CELLS[id](line, material))}
    </tr>
  );
}
