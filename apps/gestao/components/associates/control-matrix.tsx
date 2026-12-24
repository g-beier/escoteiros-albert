"use client";

import { useMemo, type CSSProperties } from "react";
import { upperCaseName } from "@geas/ui/lib/text";
import { ColumnResizer } from "@/components/shell/column-resizer";
import { FitHeightBox } from "@/components/shell/fit-height-box";
import { NAME_WIDTH } from "@/lib/column-width";
import { Link } from "@geas/ui/components/link";
import { IconChevronDown } from "@tabler/icons-react";
import { cn } from "@geas/ui/lib/utils";
import {
  cellStatusLabel,
  cellValue,
  directorateAbbr,
  directorateLabels,
  itemKindLabels,
  matrixCell,
  statusMap,
  statusShortLabels,
  statusTone,
  unpackStatuses,
  validityLabel,
  type ControlItem,
  type Directorate,
  type MatrixPerson,
  type PackedStatuses,
} from "@/lib/associates/controls";
import { chunk, cvCols, cvRows } from "@/components/shell/cv-rows";
import { personBar } from "@geas/ui/lib/person-bar";
import { dateBR } from "@/lib/format";
import { ControlBadge } from "./control-badge";
import { ControlMatrixEditor } from "./control-matrix-editor";

const HEAD =
  "h-auto border-0 bg-muted px-1.5 py-1.5 text-left align-bottom text-[11px] font-semibold text-muted-foreground";
/** Coluna do nome: mesma borda forte das divisões entre diretorias, para seguir visível ao rolar. */
const STICKY = "sticky left-0 z-10 w-(--name-w) min-w-(--name-w) max-w-(--name-w) border-0";
/** Largura fixa das colunas de item: a tabela não estica, as colunas se acumulam à esquerda. */
const ITEM_COL = "w-24 min-w-24 max-w-24";
/** Coluna do fim com as diretorias recolhidas (só as siglas, para abrir de novo). */
const COLLAPSED_COL = "w-14 min-w-14 max-w-14";
/** Faixa de cada diretoria, como as cores do Doc 22. */
const BAND: Record<Directorate, string> = {
  metodos_educativos: "bg-brand-purple-soft",
  administrativa: "bg-destructive-soft",
  financeira: "bg-success-soft",
  comunicacao: "bg-brand-orange-soft",
};
/**
 * Grade desenhada com sombras internas (box-shadow inset), não com bordas: bordas de cores ou larguras diferentes se
 * encontram em chanfro nos cantos (efeito 3D). Sombras se sobrepõem em retângulos, sem cruzamento. Uma só cor
 * (`--grid`, a mesma do fundo das células "não se aplica") para linhas e colunas; a borda forte (`--grid-strong`)
 * fica por cima, entre diretorias e à direita do nome. Linhas verticais suaves só no corpo.
 */
const LINE_B = "shadow-[inset_0_-1px_0_var(--grid)]";
const LINE_B_SOFT = "shadow-[inset_1px_0_0_var(--grid),inset_0_-1px_0_var(--grid)]";
const LINE_B_STRONG = "shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-1px_0_var(--grid)]";
const LINE_B_STICKY = "shadow-[inset_-2px_0_0_var(--grid-strong),inset_0_-1px_0_var(--grid)]";
type Edge = "none" | "soft" | "strong";
const LINE: Record<Edge, string> = { none: LINE_B, soft: LINE_B_SOFT, strong: LINE_B_STRONG };
/** "Não se aplica a este tipo de pessoa": célula cinza preenchida, sem texto (como o Doc 22). */
const NOT_APPLICABLE = "bg-[var(--grid)]";

/**
 * Estilo das células do corpo, uma vez só no `<table>` (variantes do Tailwind), e não repetido em cada uma das
 * milhares de células: no App Router cada classe vai duas vezes na página (HTML + payload RSC). As células levam só
 * `data-e` (borda à esquerda: `s` suave, `S` forte entre diretorias), `data-na` (fora do público) e o selo `data-t`
 * (tom da situação, como `ControlBadge`).
 */
const BODY = [
  "[&_td]:border-0 [&_td]:px-0.5 [&_td]:py-0.5 [&_td]:text-center [&_td]:shadow-[inset_0_-1px_0_var(--grid)]",
  "[&_td[data-e=s]]:shadow-[inset_1px_0_0_var(--grid),inset_0_-1px_0_var(--grid)]",
  "[&_td[data-e=S]]:shadow-[inset_2px_0_0_var(--grid-strong),inset_0_-1px_0_var(--grid)]",
  "[&_td[data-na]]:bg-[var(--grid)] [&_tr:hover_td:not([data-na])]:bg-muted/40",
  "[&_td_button]:inline-flex [&_td_button]:min-h-7 [&_td_button]:w-full [&_td_button]:items-center [&_td_button]:justify-center [&_td_button]:gap-0.5",
  "[&_td_button]:rounded-md [&_td_button]:px-0.5 [&_td_button:hover]:bg-muted [&_td_button:focus-visible]:ring-2 [&_td_button:focus-visible]:ring-ring [&_td_button:focus-visible]:outline-none",
  "[&_[data-v]]:inline-flex [&_[data-v]]:min-h-7 [&_[data-v]]:items-center [&_[data-note]]:text-muted-foreground",
  "[&_[data-t]]:inline-flex [&_[data-t]]:h-5 [&_[data-t]]:items-center [&_[data-t]]:justify-center [&_[data-t]]:rounded-full [&_[data-t]]:border [&_[data-t]]:px-2 [&_[data-t]]:text-[11px] [&_[data-t]]:font-semibold [&_[data-t]]:whitespace-nowrap",
  "[&_[data-t=ok]]:border-success/30 [&_[data-t=ok]]:bg-success-soft [&_[data-t=ok]]:text-success",
  "[&_[data-t=warn]]:border-brand-orange/60 [&_[data-t=warn]]:bg-brand-orange-soft [&_[data-t=warn]]:text-foreground",
  "[&_[data-t=danger]]:border-destructive/30 [&_[data-t=danger]]:bg-destructive-soft [&_[data-t=danger]]:text-destructive",
  "[&_[data-t=info]]:border-brand-purple/50 [&_[data-t=info]]:bg-brand-purple-soft [&_[data-t=info]]:text-foreground",
  "[&_[data-t=muted]]:border-border [&_[data-t=muted]]:bg-muted [&_[data-t=muted]]:text-muted-foreground",
  "[&_[data-t=empty]]:border-dashed [&_[data-t=empty]]:border-border [&_[data-t=empty]]:bg-transparent [&_[data-t=empty]]:text-muted-foreground",
].join(" ");
const EDGE_ATTR: Record<Edge, "s" | "S" | undefined> = { none: undefined, soft: "s", strong: "S" };

/**
 * Diretoria da matriz: recolhida (`collapsed`) sai da matriz e fica só a sigla numa coluna estreita no fim; `toggleHref`
 * abre ou recolhe (URL `ocultar`).
 */
type Group = { directorate: Directorate; items: ControlItem[]; collapsed?: boolean; toggleHref?: string };
type Column = { item: ControlItem; group: Group };

/**
 * Linha da matriz: um associado ou, com `parent` (nome do jovem), um dos seus familiares, logo abaixo dele e
 * recuado. O familiar compartilhado por irmãos aparece sob cada um, com as mesmas situações.
 */
export type MatrixRow = { key: string; person: MatrixPerson; parent?: string };

/**
 * Matriz única pessoa × item: linhas = associados; colunas = itens, agrupados por diretoria (linha de cabeçalho com
 * o nome da diretoria, borda forte entre os grupos). Só a área dos itens rola na horizontal: a coluna do nome é
 * estreita e fixa (nome truncado, completo no título) e a página não rola de lado; o cabeçalho fica no topo ao rolar. Quem edita clica na célula
 * (botão) e abre o diálogo da situação. Item fora do público da pessoa: célula cinza, sem texto.
 * Componente cliente só para o payload: o navegador recebe os dados uma vez (os mesmos que o editor usa) e monta as
 * células, em vez de receber também a árvore de elementos de cada uma. O HTML da página continua vindo pronto do servidor
 * e as células seguem sem handler: um só ouvinte delegado (`ControlMatrixEditor`).
 */
export function ControlMatrix({
  groups,
  people,
  statuses,
  canEdit,
  canStandardize,
  today,
  caption,
  nameWidth = NAME_WIDTH.default,
}: {
  groups: Group[];
  people: MatrixRow[];
  /** Situações compactas (`packStatuses`), na ordem dos itens de `groups`. */
  statuses: PackedStatuses;
  canEdit: boolean;
  canStandardize: boolean;
  today: string;
  caption: string;
  /** Largura da coluna de nomes (cookie, ajustável pela alça do cabeçalho). */
  nameWidth?: number;
}) {
  const rows = useMemo(
    () =>
      unpackStatuses(
        statuses,
        groups.flatMap((group) => group.items.map((item) => item.id)),
      ),
    [statuses, groups],
  );
  const map = useMemo(() => statusMap(rows), [rows]);
  const open = groups.filter((group) => !group.collapsed);
  const collapsed = groups.filter((group) => group.collapsed);
  const items = open.flatMap((group) => group.items);
  const columns = open.flatMap<Column>((group) => group.items.map((item) => ({ item, group })));
  const edgeAt = (index: number): Edge =>
    index === 0 ? "none" : columns[index - 1].group !== columns[index].group ? "strong" : "soft";

  const matrix = (
    // Rola nos dois sentidos dentro de uma tela de altura: o cabeçalho (diretorias e itens) fica preso no topo e o nome
    // à esquerda, como no Calendário das Ações. Com a rolagem lateral, o topo da página não serve de âncora.
    <FitHeightBox
      className="scroll-x-reserved max-h-[calc(100dvh-1rem)] w-full max-w-full overflow-y-auto"
      data-testid="control-matrix-scroll"
    >
      <table
        data-name-width
        style={
          {
            ...cvCols([
              "var(--name-w)",
              // sem coluna aberta, `repeat(0, …)` invalidaria a grade inteira
              ...(columns.length ? [`repeat(${columns.length}, 6rem)`] : []),
              ...(collapsed.length ? ["3.5rem"] : []),
            ]),
            "--name-w": `${nameWidth}px`,
          } as CSSProperties
        }
        className={cn(
          "cv-table w-max border-separate border-spacing-0 text-xs [--grid-strong:color-mix(in_oklab,var(--foreground)_28%,var(--card))] [--grid:color-mix(in_oklab,var(--foreground)_10%,var(--card))]",
          BODY,
        )}
        lang="pt-BR"
      >
        <caption className="sr-only">{caption}</caption>
        <colgroup>
          <col className="w-(--name-w)" />
        </colgroup>
        <colgroup>
          {columns.map(({ item }) => (
            <col key={item.id} className={ITEM_COL} />
          ))}
          {collapsed.length > 0 && <col className={COLLAPSED_COL} />}
        </colgroup>
        {/* Cabeçalho em duas linhas: as linhas viram `contents` na grade (`cv-table`) e as células ocupam as faixas. */}
        <thead className="sticky top-0 z-20">
          <tr className="contents!">
            <th scope="col" rowSpan={2} className={cn(HEAD, STICKY, LINE_B_STICKY, "z-20 row-span-2 px-2")}>
              Associado
              <ColumnResizer name="controle" width={nameWidth} />
            </th>
            {open.map((group, index) => {
              const span = group.items.length;
              const label = directorateLabels[group.directorate];
              return (
                <th
                  key={group.directorate}
                  scope="colgroup"
                  colSpan={span}
                  style={{ gridColumn: `span ${span}` }}
                  className={cn(
                    HEAD,
                    index > 0 ? LINE_B_STRONG : LINE_B,
                    BAND[group.directorate],
                    "p-0 text-center text-xs font-semibold text-foreground uppercase",
                  )}
                >
                  {/* A faixa abre e recolhe a diretoria (accordion), como a faixa da seção na Frequência. */}
                  {group.toggleHref ? (
                    <Link
                      href={group.toggleHref}
                      scroll={false}
                      replace
                      aria-expanded
                      title={`Recolher ${label}`}
                      className="flex min-h-7 w-full items-center justify-center gap-1 px-1.5 py-1 leading-tight hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                    >
                      <IconChevronDown aria-hidden className="size-3.5 shrink-0" />
                      <span>{label}</span>
                    </Link>
                  ) : (
                    <span className="block px-1.5 py-1">{label}</span>
                  )}
                </th>
              );
            })}
            {collapsed.length > 0 && (
              // Recolhidas: acumuladas no fim (fora da ordem das faixas), só a sigla; clicar abre de volta.
              <th
                scope="col"
                rowSpan={2}
                className={cn(HEAD, COLLAPSED_COL, LINE_B_STRONG, "row-span-2 p-1 align-top")}
              >
                <span className="sr-only">Diretorias recolhidas</span>
                <span className="flex flex-col gap-1">
                  {collapsed.map((group) => (
                    <Link
                      key={group.directorate}
                      href={group.toggleHref ?? "#"}
                      scroll={false}
                      replace
                      aria-expanded={false}
                      aria-label={directorateLabels[group.directorate]}
                      title={`Mostrar ${directorateLabels[group.directorate]}`}
                      className={cn(
                        BAND[group.directorate],
                        "flex h-6 items-center justify-center rounded-md text-[11px] font-semibold text-foreground hover:ring-1 hover:ring-foreground/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      )}
                    >
                      {directorateAbbr[group.directorate]}
                    </Link>
                  ))}
                </span>
              </th>
            )}
          </tr>
          <tr className="contents!">
            {columns.map(({ item }, index) => (
              <th
                key={item.id}
                scope="col"
                data-control-item-id={
                  canStandardize &&
                  people.some(({ person }) => {
                    const cell = matrixCell(person, item, map);
                    return cell.applies || Boolean(cell.row);
                  })
                    ? item.id
                    : undefined
                }
                className={cn(
                  HEAD,
                  ITEM_COL,
                  "px-2.5 py-1.5 text-center align-middle text-[11px] leading-tight font-semibold tracking-normal whitespace-normal text-foreground normal-case",
                  LINE[edgeAt(index) === "soft" ? "none" : edgeAt(index)],
                )}
                title={`${item.name} · ${itemKindLabels[item.kind]} · ${validityLabel(item.validity_months)}`}
              >
                {/* Fonte pequena com quebra de linha, centralizada, como no Doc 22. */}
                <span className="block text-center">{item.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        {/* Corpo em blocos de linhas (`cv-rows`): o navegador pula estilo, layout e pintura dos que estão fora da tela. */}
        {chunk(people).map((block, index) => (
          <tbody key={index} className="cv-rows" style={cvRows(block.length, "2.5rem")}>
            {block.map(({ key, person, parent }) => {
              const role = person.relativeRole ?? "familiar";
              const displayName = upperCaseName(person.name);
              const context = parent ? `${role} de ${upperCaseName(parent)}` : undefined;
              const who = context ? `${displayName} (${context})` : displayName;
              const sub = [!person.active && "desligado", person.detail].filter(Boolean).join(" · ");
              const bar = personBar(person.relative ? null : person.color);
              // pessoa na linha (uma vez), não em cada célula: o editor lê daqui e acha o item pela coluna
              return (
                <tr
                  key={key}
                  className="group"
                  data-relative={person.relative ? "" : undefined}
                  data-person-id={canEdit ? person.id : undefined}
                  data-person-name={canEdit ? person.name : undefined}
                  data-context={canEdit ? context : undefined}
                >
                  <th
                    scope="row"
                    style={bar.style}
                    className={cn(
                      bar.className,
                      STICKY,
                      LINE_B_STICKY,
                      "bg-card py-1 pr-2 text-left text-xs font-medium tracking-normal text-foreground normal-case group-hover:bg-muted",
                      parent ? "pl-6.5 font-normal" : "pl-3.5",
                      !person.active && "text-muted-foreground",
                    )}
                  >
                    {parent ? (
                      <span data-name-fit title={who} className="block truncate">
                        <span className="sr-only">{role}: </span>
                        {displayName}
                      </span>
                    ) : (
                      <Link
                        href={`/associados/${person.id}`}
                        title={displayName}
                        data-name-fit
                        className="block truncate hover:underline"
                      >
                        {displayName}
                      </Link>
                    )}
                    {sub && (
                      <span
                        data-name-fit
                        className="block truncate text-[11px] font-normal text-muted-foreground"
                        title={sub}
                      >
                        {sub}
                      </span>
                    )}
                  </th>
                  {columns.map(({ item }, index) => {
                    const cell = matrixCell(person, item, map);
                    if (!cell.applies && !cell.row) {
                      // Fora do público do item: cinza preenchido, sem texto e sem edição.
                      return (
                        <td key={item.id} data-na="" data-e={EDGE_ATTR[edgeAt(index)]}>
                          <span className="sr-only">não se aplica a este tipo de pessoa</span>
                        </td>
                      );
                    }
                    // item que mostra um valor (ano, data): o valor na cor da situação; a situação vai no nome acessível
                    const value = cellValue(item, cell.row);
                    const status = cellStatusLabel(cell.status);
                    const label = `${item.name}, ${who}: ${value ? `${value} (${status})` : status}`;
                    const detail =
                      cell.row &&
                      [
                        cell.row.status_date && `data ${dateBR(cell.row.status_date)}`,
                        cell.row.valid_until && `validade ${dateBR(cell.row.valid_until)}`,
                        cell.row.note,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                    const text = value ?? (cell.status === "sem_registro" ? "—" : statusShortLabels[cell.status]);
                    const tone = statusTone[cell.status];
                    return (
                      <td key={item.id} data-e={EDGE_ATTR[edgeAt(index)]} title={detail || undefined}>
                        {canEdit ? (
                          // o nome acessível (aria-label) diz item, pessoa e situação: o selo dentro fica só visual
                          <button type="button" aria-label={`Editar ${label}`} data-cell="">
                            <span data-t={tone} aria-hidden className={value ? "num" : undefined}>
                              {text}
                            </span>
                            {cell.row?.note && (
                              <span aria-hidden data-note="">
                                *
                              </span>
                            )}
                          </button>
                        ) : (
                          <span data-v="">
                            <span data-t={tone} className={value ? "num" : undefined}>
                              <span aria-hidden>{text}</span>
                              <span className="sr-only">{value ? ` (${status})` : status}</span>
                            </span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                  {collapsed.length > 0 && <td data-e="S" aria-hidden />}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </FitHeightBox>
  );
  return canEdit ? (
    <ControlMatrixEditor items={items} people={people} rows={rows} today={today} canStandardize={canStandardize}>
      {matrix}
    </ControlMatrixEditor>
  ) : (
    matrix
  );
}

/** Legenda da matriz: cinza (fora do público), N/A (marcado à mão) e "—" (sem registro). */
export function ControlLegend() {
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t px-4 py-2 text-[11px] text-muted-foreground">
      <span aria-hidden className={cn("inline-block h-3 w-5 rounded-sm align-middle", NOT_APPLICABLE)} /> cinza: não se
      aplica a este tipo de pessoa
      <span aria-hidden>·</span> <ControlBadge status="nao_se_aplica" short /> marcado como não se aplica
      <span aria-hidden>·</span> <ControlBadge status="sem_registro" short /> sem registro (pendência)
    </p>
  );
}
