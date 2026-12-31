"use client";

import { upperCaseName } from "@geas/ui/lib/text";
import { memo, useCallback, useLayoutEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useVirtualizer } from "@tanstack/react-virtual";
import { toast } from "sonner";
import { IconCheck, IconChevronRight, IconDots, IconHelpCircle } from "@tabler/icons-react";
import { Stat, StatStrip } from "@geas/ui/components/stat-card";
import { FilterBar, FilterField, FilterToggle, SearchField } from "@geas/ui/components/filter-bar";
import {
  addAssociateMovement,
  confirmFeeSuggestions,
  deleteAssociateMovement,
  setFeeAssociatePrice,
  setFeeExemption,
  setFeeAdultPays,
  setFeeRecord,
  undoFeeSuggestions,
} from "@/app/(financeiro)/financeiro/mensalidades/actions";
import { personBar } from "@geas/ui/lib/person-bar";
import { FilterOptionsProvider, type FilterOption } from "@/components/finance/entries/filter-options";
import { MultiFilter } from "@/components/finance/entries/multi-filter";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { DelegatedContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { FeeCell, FeeMark, STATE_LABELS, type CellChange } from "@/components/finance/fees/fee-cell";
import { FeeSuggestionsDialog } from "@/components/finance/fees/suggestions-dialog";
import { FEE_SUGGESTIONS_ENABLED } from "@/lib/features";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@geas/ui/components/dropdown-menu";
import { Input } from "@geas/ui/components/input";
import { MoneyInput } from "@geas/ui/components/money-input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@geas/ui/components/tooltip";
import { Label } from "@geas/ui/components/label";
import { branchLabels, isScoutBranch } from "@/lib/associates/model";
import { NO_SECTION, sectionsOf } from "@/lib/finance/associates";
import {
  feeAmounts,
  type FeeBalance,
  feeBalance,
  priceForAssociate,
  todayInSaoPaulo,
  FEE_MONTH_LABELS,
  FEE_MONTH_NAMES,
  FEE_MONTHS,
  monthSummary,
  type AssociateMovement,
  type MonthSummary,
  type CellState,
  type MovementKind,
  type FeePrice,
  type FeeRow,
  type FeeSplit,
  type FeeSuggestion,
  type FeePayer,
  type SiblingPrice,
  type FeeStatus,
} from "@/lib/finance/fees";
import { normalizeText } from "@/lib/finance/statement-import";
import { dateBR, money } from "@/lib/format";
import { cn } from "@geas/ui/lib/utils";
import { FEES_FOLDED, FEES_GROUPING, rememberView } from "@/lib/view-cookies";

export type FeeGrouping = "" | "secao" | "responsavel";

type Optimistic = { associateId: string; month: number; state: CellState | null };

const LEGEND: CellState[] = ["pago", "isento", "atencao", "nao_pago", "atrasado", "sugestao", "vazio", "fora"];

/** Grade de mensalidades do ano: associados × março a dezembro. */
export function FeeGrid({
  year,
  rows,
  suggestions,
  splitsByAssociate,
  payers = {},
  siblingPrices = {},
  colors = {},
  seesNames = true,
  canEdit,
  canSeeAssociates = false,
  price,
  individualPrices,
  onlyOverdue: initialOnlyOverdue = false,
  sectionOptions = [],
  view,
}: {
  year: number;
  rows: FeeRow[];
  suggestions: FeeSuggestion[];
  splitsByAssociate: Record<string, FeeSplit[]>;
  /** Responsável financeiro por associado: "Agrupar por responsável" junta os irmãos (069). */
  payers?: Record<string, FeePayer>;
  /** Valor com desconto de irmão por associado (070). */
  siblingPrices?: Record<string, SiblingPrice>;
  /** Cor de cada associado (`personColors`): barra ao lado do nome. */
  colors?: Record<string, string>;
  /** Sem ver quem deve, as linhas são "Associado 3": sem busca nem agrupamento por responsável. */
  seesNames?: boolean;
  canEdit: boolean;
  /** Quem vê o Associados ganha "Ver associado" no menu da linha. */
  canSeeAssociates?: boolean;
  /** Valor do ano (nulo = não configurado: sem previsto/em aberto). */
  price: FeePrice | null;
  /** Valores individuais do ano por associado. */
  individualPrices: Record<string, { monthlyCents: number; reason: string }>;
  /** `?atrasados=1`: começa mostrando só quem tem mensalidade atrasada; o botão grava na URL. */
  onlyOverdue?: boolean;
  /** Seções do ano para o filtro `secao` (vazio = filtro escondido). */
  sectionOptions?: FilterOption[];
  /** Agrupamento e seções recolhidas da última visita (cookies). */
  view: { groupBy: FeeGrouping; folded: string[] };
}) {
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [moving, setMoving] = useState<FeeRow | null>(null);
  // agrupar a grade: por seção ou por responsável financeiro (irmãos juntos); vazio = lista corrida
  const [groupBy, setGroupBy] = useState<FeeGrouping>(view.groupBy);
  const [onlyOverdue, setOnlyOverdue] = useState(initialOnlyOverdue);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // filtra na hora e grava na URL: recarregar ou trocar o ano mantém o filtro
  const toggleOverdue = (on: boolean) => {
    setOnlyOverdue(on);
    const next = new URLSearchParams(params);
    if (on) next.set("atrasados", "1");
    else next.delete("atrasados");
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  };
  // seções recolhidas (accordion) na visão agrupada
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(view.groupBy === "secao" ? view.folded : []));
  // só as seções ficam lembradas: por responsável, as chaves são de pessoas
  const rememberFolded = useCallback(
    (next: Set<string>) => {
      if (groupBy === "secao") rememberView(FEES_FOLDED, [...next]);
      return next;
    },
    [groupBy],
  );
  const toggleSection = useCallback(
    (key: string) =>
      setCollapsed((set) => {
        const next = new Set(set);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return rememberFolded(next);
      }),
    [rememberFolded],
  );
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLTableSectionElement>(null);
  const [exempting, setExempting] = useState<FeeRow | null>(null);
  const [pricing, setPricing] = useState<FeeRow | null>(null);
  // estado otimista por caixinha, até o servidor responder
  const [optimistic, addOptimistic] = useOptimistic<Record<string, CellState | null>, Optimistic>(
    {},
    (current, change) => ({ ...current, [`${change.associateId}:${change.month}`]: change.state }),
  );

  const visible = useMemo(() => {
    const q = normalizeText(query);
    return rows.filter(
      (row) =>
        (showHidden || !row.hidden) &&
        (!onlyOverdue || (!row.hidden && row.overdue > 0)) &&
        (!q ||
          normalizeText(row.associate.name).includes(q) ||
          normalizeText(payers[row.associate.id]?.name ?? "").includes(q)),
    );
  }, [rows, query, showHidden, onlyOverdue, payers]);
  const overdueCount = rows.filter((r) => !r.exemption && r.overdue > 0).length;
  const stateOf = (row: FeeRow, index: number) =>
    optimistic[`${row.associate.id}:${FEE_MONTHS[index]}`] ?? row.cells[index].state;
  const summary = monthSummary(visible.filter((r) => !r.hidden).map((row) => row.cells.map((_, i) => stateOf(row, i))));
  const hiddenCount = rows.filter((r) => r.hidden).length;
  // valores recebidos (rateios de mensalidade lançados no ano) de quem está na tela
  const amounts = useMemo(
    () =>
      feeAmounts(
        year,
        Object.fromEntries(visible.map((row) => [row.associate.id, splitsByAssociate[row.associate.id] ?? []])),
      ),
    [year, visible, splitsByAssociate],
  );
  const filtered = visible.length !== rows.length;
  // previsto × recebido por associado (com valor do ano configurado)
  const balances = useMemo(
    () =>
      new Map(
        visible.map((row) => [
          row.associate.id,
          feeBalance(
            row,
            splitsByAssociate[row.associate.id] ?? [],
            year,
            priceForAssociate(
              price,
              individualPrices[row.associate.id]?.monthlyCents,
              siblingPrices[row.associate.id]?.monthlyCents,
            ),
          ),
        ]),
      ),
    [visible, splitsByAssociate, year, price, individualPrices, siblingPrices],
  );
  const expectedTotal = [...balances.values()].reduce((sum, b) => sum + b.expected, 0);
  const openTotal = [...balances.values()].reduce((sum, b) => sum + b.open, 0);
  const lateTotal = [...balances.values()].reduce((sum, b) => sum + b.late, 0);
  const hasPrices = Boolean(price) || Object.keys(individualPrices).length > 0;
  const extra = hasPrices ? 1 : 0;
  const groups = useMemo((): { key: string; label: string; rows: FeeRow[] }[] => {
    if (groupBy === "secao")
      return sectionsOf(visible.map((r) => r.associate)).map((section) => ({
        key: section ?? NO_SECTION,
        label: section ?? NO_SECTION,
        rows: visible.filter((r) => (r.associate.section?.trim() || null) === section),
      }));
    if (groupBy === "responsavel") return payerGroups(visible, payers);
    return [{ key: "", label: "", rows: visible }];
  }, [visible, groupBy, payers]);

  const columns = FEE_MONTHS.length + (canEdit ? 4 : 3) + extra;
  // linhas da tabela na ordem da tela: cabeçalho de cada seção (na visão agrupada) e os associados das abertas
  const lines = useMemo(
    () =>
      groups.flatMap((group): Line[] => {
        if (!groupBy) return group.rows.map((row) => ({ kind: "row", row }));
        const open = !collapsed.has(group.key);
        const late = group.rows.filter((r) => !r.exemption && r.overdue > 0).length;
        const sumOf = (key: "open" | "late") =>
          groupBy === "responsavel" && hasPrices
            ? group.rows.reduce((sum, r) => sum + (balances.get(r.associate.id)?.[key] ?? 0), 0)
            : 0;
        return [
          {
            kind: "group",
            key: group.key,
            label: group.label,
            count: group.rows.length,
            late,
            openCents: sumOf("open"),
            lateCents: sumOf("late"),
            open,
          },
          ...(open ? group.rows.map((row): Line => ({ kind: "row", row })) : []),
        ];
      }),
    [groups, groupBy, collapsed, hasPrices, balances],
  );
  const virtual = lines.length >= VIRTUALIZE_FROM;

  // estáveis: as linhas são memoizadas e não podem receber funções novas a cada render
  const change = useCallback(
    (row: FeeRow, month: number, value: CellChange) =>
      new Promise<void>((resolve) =>
        startTransition(async () => {
          addOptimistic({ associateId: row.associate.id, month, state: value.status ?? null });
          const result = await setFeeRecord({ associateId: row.associate.id, year, month, ...value });
          if (result.error) toast.error(result.error);
          resolve();
        }),
      ),
    [year, addOptimistic],
  );

  // clique direito numa caixinha (tesouraria): os mesmos status do popover, sem abri-lo
  const cellActions = useCallback(
    (value: string): RowActionGroups => {
      const [associateId, monthText] = value.split(":");
      const row = rows.find((r) => r.associate.id === associateId);
      const cell = row?.cells.find((c) => c.month === Number(monthText));
      if (!row || !cell) return [];
      const keep = {
        note: cell.record?.note ?? cell.suggestion?.note ?? "",
        splitIds: cell.record?.splitIds ?? (cell.suggestion ? [cell.suggestion.splitId] : []),
      };
      const set = (status: FeeStatus) => () => void change(row, cell.month, { status, ...keep });
      return [
        [
          { label: "Pago", onSelect: set("pago") },
          { label: "Atenção", onSelect: set("atencao") },
          { label: "Não pago", onSelect: set("nao_pago") },
          { label: "Isento", onSelect: set("isento") },
        ],
        [
          cell.record && {
            label: "Limpar",
            onSelect: () => void change(row, cell.month, { status: null, splitIds: [] }),
          },
        ],
      ];
    },
    [rows, change],
  );

  const action = useCallback(
    (kind: RowAction, row: FeeRow) => {
      if (kind === "price") setPricing(row);
      else if (kind === "move") setMoving(row);
      else if (kind === "exempt") setExempting(row);
      else if (kind === "pays" || kind === "unpays")
        startTransition(async () => {
          const r = await setFeeAdultPays(row.associate.id, year, kind === "pays");
          if (r.error) toast.error(r.error);
          else toast.success(r.success);
        });
      else
        startTransition(async () => {
          const r = await setFeeExemption(row.associate.id, year, "");
          if (r.error) toast.error(r.error);
          else toast.success(r.success);
        });
    },
    [year],
  );

  const [reviewing, setReviewing] = useState(false);
  const names = useMemo(() => new Map(rows.map((r) => [r.associate.id, upperCaseName(r.associate.name)])), [rows]);
  function undo(items: { associateId: string; year: number; month: number; splitId: string }[]) {
    startTransition(async () => {
      const result = await undoFeeSuggestions(items);
      if (result.error) toast.error(result.error);
      else toast.success(result.success);
    });
  }
  function confirmChosen(chosen: FeeSuggestion[]) {
    const items = chosen.map((s) => ({ ...s, year }));
    startTransition(async () => {
      const result = await confirmFeeSuggestions(items);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setReviewing(false);
      toast.success(result.success, { duration: 10_000, action: { label: "Desfazer", onClick: () => undo(items) } });
    });
  }

  return (
    <div className="grid gap-3 md:flex md:min-h-0 md:flex-1 md:flex-col">
      <StatStrip
        end={
          !price && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    className="mx-4 ml-auto grid size-6 place-items-center self-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
                    aria-label="Por que não há previsto e em aberto?"
                  />
                }
              >
                <IconHelpCircle className="size-4" aria-hidden />
              </TooltipTrigger>
              <TooltipContent className="max-w-64">
                Configure o valor de {year} em Configurações › Mensalidades para ver o previsto e o em aberto.
              </TooltipContent>
            </Tooltip>
          )
        }
      >
        <Stat
          label={`Recebido em ${year}${filtered ? " (na seleção)" : ""}`}
          value={money(amounts.total / 100)}
          tone="success"
        />
        <Stat label="Pagamentos" value={String(amounts.count)} />
        {price && (
          <Stat label={`Previsto (${money(price.monthlyCents / 100)}/mês)`} value={money(expectedTotal / 100)} />
        )}
        {price && <Stat label="Em aberto" value={money(openTotal / 100)} />}
        {price && lateTotal > 0 && <Stat label="Atrasado" value={money(lateTotal / 100)} tone="destructive" />}
        {amounts.outsideGrid > 0 && <Stat label="Recebido em jan/fev" value={money(amounts.outsideGrid / 100)} />}
      </StatStrip>

      <FilterBar
        end={
          <>
            {groupBy && groups.length > 1 && (
              <Button
                variant="ghost"
                onClick={() =>
                  setCollapsed(rememberFolded(collapsed.size ? new Set() : new Set(groups.map((g) => g.key))))
                }
              >
                {collapsed.size ? "Expandir todos" : "Recolher todos"}
              </Button>
            )}
            <FilterField label="Agrupar por" htmlFor="fee-grouping">
              <OptionSelect
                id="fee-grouping"
                value={groupBy}
                emptyLabel="Nada"
                options={[
                  { value: "secao", label: "Seção" },
                  ...(seesNames ? [{ value: "responsavel", label: "Responsável" }] : []),
                ]}
                className="w-36"
                onValueChange={(next) => {
                  setGroupBy(next as FeeGrouping);
                  setCollapsed(new Set());
                  rememberView(FEES_GROUPING, next);
                  rememberView(FEES_FOLDED, []);
                }}
              />
            </FilterField>
            {FEE_SUGGESTIONS_ENABLED && canEdit && suggestions.length > 0 && (
              <Button disabled={pending} onClick={() => setReviewing(true)}>
                <IconCheck data-icon="inline-start" /> Revisar sugestões ({suggestions.length})
              </Button>
            )}
          </>
        }
      >
        {seesNames && (
          <SearchField
            label="Buscar associado"
            placeholder="Buscar associado"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        {sectionOptions.length > 0 && (
          <FilterOptionsProvider dimensions={{ secao: { label: "Seção", options: sectionOptions } }}>
            <MultiFilter filterKey="secao" />
          </FilterOptionsProvider>
        )}
        <FilterToggle
          pressed={onlyOverdue}
          onPressedChange={toggleOverdue}
          count={overdueCount}
          tone={overdueCount > 0 ? "caution" : undefined}
        >
          Só com atrasos
        </FilterToggle>
        {hiddenCount > 0 && (
          <FilterToggle
            pressed={showHidden}
            onPressedChange={setShowHidden}
            count={hiddenCount}
            title="Isentos no ano e quem está fora do grupo o ano todo (saídas, evasões)"
          >
            Mostrar ocultos
          </FilterToggle>
        )}
      </FilterBar>

      {visible.length === 0 ? (
        <div className="surface">
          {rows.length && query ? (
            <EmptyState
              art="filtered"
              title="Ninguém corresponde à busca."
              description="Tente outro nome ou apelido."
            />
          ) : rows.length ? (
            <EmptyState art="filtered" title="Ninguém para mostrar com estes filtros." />
          ) : (
            <EmptyState
              art="start"
              title="Nenhum associado ativo."
              description="As mensalidades aparecem aqui para quem está ativo no módulo Associados."
              action={
                <Link href="/associados" className={buttonVariants({ variant: "outline" })}>
                  Abrir Associados
                </Link>
              }
            />
          )}
        </div>
      ) : (
        <DelegatedContextMenu
          attr="data-fee-cell"
          groupsFor={cellActions}
          render={<div ref={scroller} className="overflow-auto surface md:min-h-0" data-slot="fees-scroller" />}
        >
          <table
            className="w-full min-w-[60rem] table-fixed border-separate border-spacing-0 text-xs"
            aria-rowcount={virtual ? lines.length + 3 : undefined}
          >
            <caption className="sr-only">Mensalidades de {year}: associados por mês, de março a dezembro</caption>
            {/* larguras fixas: recolher seções não pode mudar as colunas; o nome fica com o espaço que sobra */}
            <colgroup>
              <col />
              {FEE_MONTHS.map((m) => (
                <col key={m} className="w-10" />
              ))}
              <col className="w-16" />
              <col className="w-28" />
              {hasPrices && <col className="w-28" />}
              {canEdit && <col className="w-10" />}
            </colgroup>
            <thead ref={head} className="sticky top-0 z-10 bg-muted">
              <tr aria-rowindex={virtual ? 1 : undefined}>
                <th scope="col" className="sticky left-0 z-10 bg-muted px-3 py-2 text-left font-semibold">
                  Associado
                </th>
                {FEE_MONTHS.map((m) => (
                  <th key={m} scope="col" className="px-1 py-2 text-center font-semibold">
                    {FEE_MONTH_LABELS[m]}
                  </th>
                ))}
                <th scope="col" className="px-2 py-2 text-right font-semibold">
                  Pagos
                </th>
                <th
                  scope="col"
                  className="px-2 py-2 text-right font-semibold"
                  title="Rateios de mensalidade lançados no ano"
                >
                  Recebido
                </th>
                {hasPrices && (
                  <th
                    scope="col"
                    className="px-2 py-2 text-right font-semibold"
                    title="Previsto do ano menos o recebido"
                  >
                    Em aberto
                  </th>
                )}
                {canEdit && (
                  <th scope="col">
                    <span className="sr-only">Ações</span>
                  </th>
                )}
              </tr>
            </thead>
            <FeeBody
              lines={lines}
              scroller={scroller}
              head={head}
              columns={columns}
              year={year}
              canEdit={canEdit}
              canSeeAssociates={canSeeAssociates}
              hasPrices={hasPrices}
              optimistic={optimistic}
              splitsByAssociate={splitsByAssociate}
              individualPrices={individualPrices}
              siblingPrices={siblingPrices}
              colors={colors}
              received={amounts.byAssociate}
              balances={balances}
              onChange={change}
              onAction={action}
              onToggle={toggleSection}
            />
            <tfoot className="sticky bottom-0 z-10 bg-muted shadow-[0_-1px_0_var(--border)]">
              <tr aria-rowindex={virtual ? lines.length + 2 : undefined}>
                <th scope="row" className="sticky left-0 z-10 bg-muted px-3 py-1.5 text-left font-semibold">
                  Alertas
                </th>
                {summary.map((s, i) => (
                  <td key={FEE_MONTHS[i]} className="p-0 text-center num">
                    <MonthAlerts month={FEE_MONTHS[i]} summary={s} receivedCents={amounts.byMonth[i]} />
                  </td>
                ))}
                <td className="px-2 py-1.5 text-right text-muted-foreground">Total</td>
                <td className="px-2 py-1.5 text-right num font-semibold whitespace-nowrap">
                  {money(amounts.total / 100)}
                </td>
                {hasPrices && (
                  <td className="px-2 py-1.5 text-right num font-semibold whitespace-nowrap">
                    <OpenAmount open={openTotal} late={lateTotal} />
                  </td>
                )}
                {canEdit && <td />}
              </tr>
              <tr aria-rowindex={virtual ? lines.length + 3 : undefined}>
                <td colSpan={columns} className="border-t border-border p-0">
                  <ul
                    className="sticky left-0 m-0 flex w-fit list-none flex-wrap gap-x-3 gap-y-1 px-3 py-1.5 text-xs text-muted-foreground"
                    aria-label="Legenda"
                  >
                    {LEGEND.map((state) => (
                      <li key={state} className="inline-flex items-center gap-1">
                        <FeeMark state={state} className="size-4 [&_svg]:size-3" />
                        {STATE_LABELS[state]}
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            </tfoot>
          </table>
        </DelegatedContextMenu>
      )}

      {FEE_SUGGESTIONS_ENABLED && canEdit && suggestions.length > 0 && (
        <FeeSuggestionsDialog
          open={reviewing}
          onOpenChange={setReviewing}
          suggestions={suggestions}
          splitsByAssociate={splitsByAssociate}
          names={names}
          pending={pending}
          onConfirm={confirmChosen}
        />
      )}
      <MovementsDialog row={moving} onClose={() => setMoving(null)} />
      <PriceDialog
        row={pricing}
        year={year}
        pending={pending}
        current={pricing ? individualPrices[pricing.associate.id] : undefined}
        yearPrice={price}
        onClose={() => setPricing(null)}
        onConfirm={(row, monthly, reason) =>
          startTransition(async () => {
            const result = await setFeeAssociatePrice(row.associate.id, year, monthly, reason);
            if (result.error) {
              toast.error(result.error);
              return;
            }
            toast.success(result.success);
            setPricing(null);
          })
        }
      />
      <ExemptionDialog
        row={exempting}
        year={year}
        pending={pending}
        onClose={() => setExempting(null)}
        onConfirm={(row, reason) =>
          startTransition(async () => {
            const result = await setFeeExemption(row.associate.id, year, reason);
            if (result.error) {
              toast.error(result.error);
              return;
            }
            toast.success(result.success);
            setExempting(null);
          })
        }
      />
    </div>
  );
}

type Line =
  | { kind: "row"; row: FeeRow }
  | {
      kind: "group";
      key: string;
      label: string;
      count: number;
      late: number;
      openCents: number;
      lateCents: number;
      open: boolean;
    };

/** Grupos por responsável financeiro (nome), depois adultos sem família no grupo e, por último, jovens sem responsável. */
function payerGroups(rows: FeeRow[], payers: Record<string, FeePayer>) {
  const families = new Map<string, { key: string; label: string; rows: FeeRow[] }>();
  const adults: FeeRow[] = [];
  const missing: FeeRow[] = [];
  for (const row of rows) {
    const payer = payers[row.associate.id];
    if (payer) {
      const family = families.get(payer.key) ?? {
        key: `resp:${payer.key}`,
        label: upperCaseName(payer.name),
        rows: [],
      };
      family.rows.push(row);
      families.set(payer.key, family);
    } else if (row.associate.branch === "adulto") adults.push(row);
    else missing.push(row);
  }
  return [
    ...[...families.values()].sort((a, b) => a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" })),
    ...(adults.length ? [{ key: "adultos", label: "Adultos", rows: adults }] : []),
    ...(missing.length ? [{ key: "sem-responsavel", label: "Sem responsável financeiro", rows: missing }] : []),
  ];
}
type RowAction = "price" | "move" | "exempt" | "unexempt" | "pays" | "unpays";
const NO_SPLITS: FeeSplit[] = [];

/** A partir de quantas linhas (associados e cabeçalhos de seção) a grade monta só as que estão perto da tela. */
export const VIRTUALIZE_FROM = 100;

/**
 * Corpo da grade. Abaixo de VIRTUALIZE_FROM linhas o virtualizador fica desligado e todas são montadas; acima, só as
 * visíveis (mais uma margem) ficam no DOM, entre duas linhas espaçadoras, e aria-rowcount/aria-rowindex mantêm a
 * posição para leitores de tela. Fica num componente à parte para a rolagem re-renderizar só o corpo (e não totais,
 * rodapé e diálogos), e as linhas são memoizadas para a rolagem só montar as novas. Cabeçalho, coluna do nome e
 * rodapé continuam sticky (as linhas montadas ficam no fluxo normal da tabela). Medição: e2e/perf/mensalidades.perf.ts.
 */
function FeeBody({
  lines,
  scroller,
  head,
  columns,
  ...props
}: {
  lines: Line[];
  scroller: React.RefObject<HTMLDivElement | null>;
  head: React.RefObject<HTMLTableSectionElement | null>;
  columns: number;
  onToggle: (key: string) => void;
} & Omit<
  LineProps,
  "row" | "index" | "virtual" | "measure" | "splits" | "receivedCents" | "balance" | "individualPrice" | "siblingPrice"
> & {
    splitsByAssociate: Record<string, FeeSplit[]>;
    individualPrices: Record<string, { monthlyCents: number; reason: string }>;
    siblingPrices: Record<string, SiblingPrice>;
    colors: Record<string, string>;
    received: Record<string, number>;
    balances: Map<string, FeeBalance>;
  }) {
  const { splitsByAssociate, individualPrices, siblingPrices, colors, received, balances, onToggle, ...rest } = props;
  const virtual = lines.length >= VIRTUALIZE_FROM;
  // as linhas começam abaixo do cabeçalho fixo, dentro da área que rola
  const [headHeight, setHeadHeight] = useState(36);
  useLayoutEffect(() => {
    if (virtual && head.current) setHeadHeight(head.current.offsetHeight);
  }, [virtual, head]);
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    enabled: virtual,
    count: lines.length,
    getScrollElement: () => scroller.current,
    estimateSize: (index) => (lines[index].kind === "group" ? 30 : 45),
    getItemKey: (index) => {
      const line = lines[index];
      return line.kind === "group" ? `secao:${line.key}` : line.row.associate.id;
    },
    scrollMargin: headHeight,
    overscan: 10,
    initialRect: { width: 0, height: 900 },
    useFlushSync: false,
  });
  let indexes: number[],
    top = 0,
    bottom = 0,
    measure: ((node: HTMLTableRowElement | null) => void) | undefined;
  if (virtual) {
    const items = virtualizer.getVirtualItems();
    const first = items[0];
    const last = items[items.length - 1];
    indexes = items.map((item) => item.index);
    top = first ? first.start - headHeight : 0;
    bottom = last ? virtualizer.getTotalSize() - (last.end - headHeight) : 0;
    measure = virtualizer.measureElement;
  } else indexes = lines.map((_, index) => index);

  return (
    <tbody>
      <Spacer height={top} columns={columns} />
      {indexes.map((index) => {
        const line = lines[index];
        if (line.kind === "group")
          return (
            <GroupLine
              key={`secao:${line.key}`}
              line={line}
              index={index}
              virtual={virtual}
              measure={measure}
              columns={columns}
              onToggle={onToggle}
            />
          );
        const id = line.row.associate.id;
        return (
          <FeeLine
            key={id}
            row={line.row}
            index={index}
            virtual={virtual}
            measure={measure}
            {...rest}
            splits={splitsByAssociate[id] ?? NO_SPLITS}
            individualPrice={individualPrices[id]}
            siblingPrice={siblingPrices[id]}
            color={colors[id]}
            receivedCents={received[id]}
            balance={balances.get(id)}
          />
        );
      })}
      <Spacer height={bottom} columns={columns} />
    </tbody>
  );
}

/** Linha vazia que ocupa a altura das linhas não montadas. */
const Spacer = ({ height, columns }: { height: number; columns: number }) =>
  height > 0 ? (
    <tr aria-hidden>
      <td colSpan={columns} className="p-0" style={{ height }} />
    </tr>
  ) : null;

/** Valor em aberto no ano: o que ainda vai vencer é texto comum; vermelho é só o que atrasou. */
function OpenAmount({ open, late }: { open: number; late: number }) {
  return (
    <>
      {money(open / 100)}
      {late > 0 && (
        <span className="block text-xs font-normal text-destructive">
          {late === open ? "atrasado" : `${money(late / 100)} atrasado`}
        </span>
      )}
    </>
  );
}

type Positioned = { index: number; virtual: boolean; measure?: (node: HTMLTableRowElement | null) => void };

/** Cabeçalho de seção (accordion) na visão agrupada. */
const GroupLine = memo(function GroupLine({
  line,
  index,
  virtual,
  measure,
  columns,
  onToggle,
}: Positioned & {
  line: Extract<Line, { kind: "group" }>;
  columns: number;
  onToggle: (key: string) => void;
}) {
  return (
    <tr
      ref={measure}
      data-index={index}
      aria-rowindex={virtual ? index + 2 : undefined}
      className="bg-muted/50 *:border-t *:border-border"
    >
      <th scope="colgroup" colSpan={columns} className="sticky left-0 p-0 text-left text-xs font-semibold">
        <button
          type="button"
          aria-expanded={line.open}
          onClick={() => onToggle(line.key)}
          className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left hover:bg-muted"
        >
          <IconChevronRight className={cn("size-4 transition-transform", line.open && "rotate-90")} aria-hidden />
          {line.label}{" "}
          <span className="font-normal text-muted-foreground">
            ({line.count}
            {line.late > 0 && `, ${line.late} com atraso`})
          </span>
          {line.openCents > 0 && (
            <span className="ml-auto pr-2 font-normal text-muted-foreground">
              em aberto <span className="num">{money(line.openCents / 100)}</span>
              {line.lateCents > 0 && (
                <span className="text-destructive">
                  {" · "}atrasado <span className="num">{money(line.lateCents / 100)}</span>
                </span>
              )}
            </span>
          )}
        </button>
      </th>
    </tr>
  );
});

type LineProps = Positioned & {
  row: FeeRow;
  year: number;
  canEdit: boolean;
  /** Tem acesso ao Associados ("Ver associado" no menu da linha). */
  canSeeAssociates: boolean;
  hasPrices: boolean;
  /** Estado otimista das caixinhas (`<associado>:<mês>`), até o servidor responder. */
  optimistic: Record<string, CellState | null>;
  splits: FeeSplit[];
  individualPrice?: { monthlyCents: number; reason: string };
  siblingPrice?: SiblingPrice;
  color?: string;
  receivedCents?: number;
  balance?: FeeBalance;
  onChange: (row: FeeRow, month: number, value: CellChange) => Promise<void>;
  onAction: (kind: RowAction, row: FeeRow) => void;
};

/** Um associado: nome, as caixinhas dos meses, totais e ações; memoizado (props estáveis entre rolagens). */
const FeeLine = memo(function FeeLine({
  row,
  index,
  virtual,
  measure,
  year,
  canEdit,
  canSeeAssociates,
  hasPrices,
  optimistic,
  splits,
  individualPrice,
  siblingPrice,
  color,
  receivedCents,
  balance,
  onChange,
  onAction,
}: LineProps) {
  const bar = personBar(color);
  const exempt = Boolean(row.exemption);
  const states = row.cells.map((cell, i) => optimistic[`${row.associate.id}:${FEE_MONTHS[i]}`] ?? cell.state);
  const paid = states.filter((state) => state === "pago").length;
  return (
    <tr
      ref={measure}
      data-index={index}
      aria-rowindex={virtual ? index + 2 : undefined}
      className={cn(
        "group/row *:border-t *:border-border hover:bg-accent has-[[aria-expanded=true]]:bg-accent",
        exempt && "text-muted-foreground",
      )}
    >
      <th
        scope="row"
        style={bar.style}
        className={cn(
          "sticky left-0 bg-card px-3 py-1.5 text-left tracking-normal normal-case group-hover/row:bg-accent group-has-[[aria-expanded=true]]/row:bg-accent",
          bar.className,
        )}
      >
        <span
          className={cn("block truncate text-sm font-semibold", exempt ? "text-muted-foreground" : "text-foreground")}
        >
          {upperCaseName(row.associate.name)}
        </span>
        <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
          {isScoutBranch(row.associate.branch) ? branchLabels[row.associate.branch] : row.associate.branch}
          {row.associate.section && ` · ${row.associate.section}`}
          {row.associate.patrol && ` › ${row.associate.patrol}`}
          {exempt && ` · isento${row.exemption!.reason ? `: ${row.exemption!.reason}` : ""}`}
          {row.hidden === "fora" && " · fora do grupo no ano"}
          {row.hidden === "provisorio" && " · registro provisório: sem mensalidade até o definitivo"}
          {row.hidden === "definitivo" && " · registro definitivo no fim do ano: cobra a partir do próximo"}
          {row.movements.length > 0 && <MovementSummary movements={row.movements} />}
          {individualPrice && (
            <span className="text-foreground">
              {" "}
              · {money(individualPrice.monthlyCents / 100)}/mês
              {individualPrice.reason && ` (${individualPrice.reason})`}
            </span>
          )}
          {!individualPrice && siblingPrice && (
            <span className="text-foreground">
              {" "}
              · {siblingPrice.rank}º irmão: {money(siblingPrice.monthlyCents / 100)}/mês
            </span>
          )}
          {!row.associate.active && " · inativo"}
        </span>
      </th>
      {row.cells.map((cell, i) => (
        <td
          key={cell.month}
          className="px-1 py-1 text-center"
          data-fee-cell={canEdit ? `${row.associate.id}:${cell.month}` : undefined}
        >
          <FeeCell
            name={upperCaseName(row.associate.name)}
            month={cell.month}
            state={states[i]}
            record={cell.record}
            suggestion={cell.suggestion}
            splits={splits}
            canEdit={canEdit}
            exempt={exempt}
            onChange={(value) => onChange(row, cell.month, value)}
          />
        </td>
      ))}
      <td className="px-2 py-1 text-right num">
        {exempt || !row.monthsInGroup ? "—" : `${paid}/${row.monthsInGroup}`}
      </td>
      <td className="px-2 py-1 text-right num whitespace-nowrap">
        {receivedCents ? money(receivedCents / 100) : <span className="text-muted-foreground">—</span>}
      </td>
      {hasPrices && (
        <td className="px-2 py-1 text-right num whitespace-nowrap">
          {exempt ? (
            "—"
          ) : balance?.integral ? (
            <span className="text-success" title="Pagamento integral com desconto">
              integral
            </span>
          ) : (
            <OpenAmount open={balance?.open ?? 0} late={balance?.late ?? 0} />
          )}
        </td>
      )}
      {canEdit && (
        <td className="px-1 py-1">
          <RowActions
            row={row}
            year={year}
            exempt={exempt}
            hasIndividualPrice={Boolean(individualPrice)}
            adult={row.associate.branch === "adulto"}
            canSeeAssociates={canSeeAssociates}
            onAction={onAction}
          />
        </td>
      )}
    </tr>
  );
});

/**
 * Menu ⋯ do associado. Até o primeiro clique é só o botão: o menu (Base UI) é montado aberto nessa hora, como as
 * caixinhas (fee-cell.tsx), para as linhas montadas durante a rolagem saírem baratas.
 */
function RowActions({
  row,
  year,
  exempt,
  hasIndividualPrice,
  adult,
  canSeeAssociates,
  onAction,
}: {
  row: FeeRow;
  year: number;
  exempt: boolean;
  hasIndividualPrice: boolean;
  /** Adulto: isento por padrão; o menu troca isentar/remover por "Paga mensalidade" / "Volta a ser isento" (070). */
  adult: boolean;
  /** Tem acesso ao Associados: o menu abre o cadastro do associado. */
  canSeeAssociates: boolean;
  onAction: (kind: RowAction, row: FeeRow) => void;
}) {
  const [active, setActive] = useState(false);
  const label = `Ações de ${upperCaseName(row.associate.name)}`;
  if (!active)
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={false}
        onClick={() => setActive(true)}
      >
        <IconDots />
      </Button>
    );
  return (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={label} />}>
        <IconDots />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {canSeeAssociates && (
          <>
            <DropdownMenuGroup>
              <DropdownMenuItem render={<Link href={`/associados/${row.associate.id}`} />}>
                Ver associado
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={() => onAction("price", row)}>
            {hasIndividualPrice ? "Alterar valor individual…" : `Valor individual em ${year}…`}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAction("move", row)}>Entradas e saídas…</DropdownMenuItem>
          {row.exemption?.automatic ? (
            <DropdownMenuItem onClick={() => onAction("pays", row)}>Paga mensalidade em {year}</DropdownMenuItem>
          ) : exempt ? (
            <DropdownMenuItem onClick={() => onAction("unexempt", row)}>Remover isenção de {year}</DropdownMenuItem>
          ) : adult ? (
            <DropdownMenuItem onClick={() => onAction("unpays", row)}>Volta a ser isento em {year}</DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => onAction("exempt", row)}>Isentar em {year}…</DropdownMenuItem>
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const REASONS = ["Voluntário(a)", "Bolsa", "Escotista", "Outro"];
const MOVEMENT_REASONS = ["Evasão", "Transferência", "Mudança de cidade", "Retorno", "Novo associado"];

/** Última movimentação, resumida na linha ("saiu 15/06/2026 · Evasão"). */
function MovementSummary({ movements }: { movements: AssociateMovement[] }) {
  const last = movements[movements.length - 1];
  return (
    <>
      {" "}
      · {last.kind === "saida" ? "saiu" : "entrou"} <span className="num">{dateBR(last.date)}</span>
      {last.reason && ` (${last.reason})`}
    </>
  );
}

/** Entradas, saídas e retornos do associado: definem os meses cobrados. */
function MovementsDialog({ row, onClose }: { row: FeeRow | null; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<MovementKind>("saida");
  const [date, setDate] = useState(todayInSaoPaulo());
  const [reason, setReason] = useState("");
  const run = (action: () => Promise<{ error?: string; success?: string }>, after?: () => void) =>
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success);
      after?.();
    });
  return (
    <Dialog
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setReason("");
        }
      }}
    >
      <DialogContent>
        {row && (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Entradas e saídas de {upperCaseName(row.associate.name)}</DialogTitle>
              <DialogDescription>
                Fora do grupo (depois de uma saída e antes de um retorno), o mês não é cobrado nem fica atrasado. Sem
                registros, vale como no grupo o tempo todo.
              </DialogDescription>
            </DialogHeader>
            {row.movements.length > 0 ? (
              <ul className="m-0 grid list-none gap-1 p-0">
                {row.movements.map((m) => (
                  <li key={m.id} className="flex items-center gap-2 rounded-md border px-2 py-1 text-xs">
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 font-semibold",
                        m.kind === "saida" ? "bg-destructive/10 text-destructive" : "bg-success/15 text-success",
                      )}
                    >
                      {m.kind === "saida" ? "Saída" : "Entrada"}
                    </span>
                    <span className="num">{dateBR(m.date)}</span>
                    {m.reason && <span className="text-muted-foreground">{m.reason}</span>}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="ml-auto"
                      disabled={pending}
                      onClick={() => run(() => deleteAssociateMovement(m.id), onClose)}
                    >
                      Remover
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 text-xs text-muted-foreground">Nenhuma movimentação registrada.</p>
            )}
            <form
              className="grid gap-3 rounded-md bg-muted/50 p-3"
              onSubmit={(event) => {
                event.preventDefault();
                run(
                  () => addAssociateMovement(row.associate.id, date, kind, reason),
                  () => {
                    setReason("");
                    onClose();
                  },
                );
              }}
            >
              <p className="m-0 text-xs font-semibold">Registrar</p>
              <div className="flex flex-wrap items-end gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="movement-kind">Tipo</Label>
                  <OptionSelect
                    id="movement-kind"
                    value={kind}
                    onValueChange={(value) => setKind(value as MovementKind)}
                    options={[
                      { value: "saida", label: "Saída" },
                      { value: "entrada", label: "Entrada / retorno" },
                    ]}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="movement-date">Data</Label>
                  <Input
                    id="movement-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="num"
                  />
                </div>
                <div className="grid min-w-48 flex-1 gap-1.5">
                  <Label htmlFor="movement-reason">Motivo (opcional)</Label>
                  <Input
                    id="movement-reason"
                    value={reason}
                    maxLength={120}
                    onChange={(e) => setReason(e.target.value)}
                    list="movement-reasons"
                  />
                  <datalist id="movement-reasons">
                    {MOVEMENT_REASONS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose}>
                  Fechar
                </Button>
                <Button type="submit" disabled={pending || !date}>
                  Registrar
                </Button>
              </DialogFooter>
            </form>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
const PRICE_REASONS = ["Irmãos", "Combinação", "Bolsa parcial"];

/** Valor individual do associado no ano: substitui o valor do ano; o desconto do integral também vale sobre ele. */
function PriceDialog({
  row,
  year,
  current,
  yearPrice,
  pending,
  onClose,
  onConfirm,
}: {
  row: FeeRow | null;
  year: number;
  current?: { monthlyCents: number; reason: string };
  yearPrice: FeePrice | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (row: FeeRow, monthly: string, reason: string) => void;
}) {
  return (
    <Dialog
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        {row && (
          <PriceForm
            key={row.associate.id}
            row={row}
            year={year}
            current={current}
            yearPrice={yearPrice}
            pending={pending}
            onClose={onClose}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PriceForm({
  row,
  year,
  current,
  yearPrice,
  pending,
  onClose,
  onConfirm,
}: {
  row: FeeRow;
  year: number;
  current?: { monthlyCents: number; reason: string };
  yearPrice: FeePrice | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (row: FeeRow, monthly: string, reason: string) => void;
}) {
  const [monthly, setMonthly] = useState(current ? (current.monthlyCents / 100).toFixed(2).replace(".", ",") : "");
  const [reason, setReason] = useState(current?.reason ?? "");
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onConfirm(row, monthly, reason);
      }}
    >
      <DialogHeader>
        <DialogTitle>
          Valor individual de {upperCaseName(row.associate.name)} em {year}
        </DialogTitle>
        <DialogDescription>
          Substitui{" "}
          {yearPrice ? (
            <>
              o valor do ano (<span className="num">{money(yearPrice.monthlyCents / 100)}</span>/mês)
            </>
          ) : (
            "o valor do ano"
          )}{" "}
          no previsto, no em aberto e nas sugestões. O desconto do pagamento integral também vale sobre ele.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="price-monthly">Mensalidade</Label>
          <MoneyInput id="price-monthly" value={monthly} onValueChange={setMonthly} groupClassName="w-32" required />
        </div>
        <div className="grid min-w-56 flex-1 gap-1.5">
          <Label htmlFor="price-reason">Motivo</Label>
          <Input
            id="price-reason"
            value={reason}
            maxLength={120}
            onChange={(e) => setReason(e.target.value)}
            list="price-reasons"
            required
            minLength={2}
          />
          <datalist id="price-reasons">
            {PRICE_REASONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </div>
      </div>
      <DialogFooter>
        {current && (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            disabled={pending}
            onClick={() => onConfirm(row, "", "")}
          >
            Remover valor individual
          </Button>
        )}
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

function ExemptionDialog({
  row,
  year,
  pending,
  onClose,
  onConfirm,
}: {
  row: FeeRow | null;
  year: number;
  pending: boolean;
  onClose: () => void;
  onConfirm: (row: FeeRow, reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <Dialog
      open={row !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setReason("");
        }
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (row && reason.trim().length >= 2) onConfirm(row, reason.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>
              Isentar {row && upperCaseName(row.associate.name)} em {year}?
            </DialogTitle>
            <DialogDescription>
              Quem é isento sai da grade (aparece com “Mostrar isentos”) e não conta como atrasado. Vale só para {year}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="exemption-reason">Motivo</Label>
            <Input
              id="exemption-reason"
              value={reason}
              maxLength={120}
              onChange={(e) => setReason(e.target.value)}
              required
              minLength={2}
              list="exemption-reasons"
            />
            <datalist id="exemption-reasons">
              {REASONS.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || reason.trim().length < 2}>
              Isentar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Rótulos (no plural) do detalhe de cada mês, na ordem do tooltip. */
const MONTH_DETAIL: { state: CellState; label: string }[] = [
  { state: "pago", label: "pagos" },
  { state: "isento", label: "isentos" },
  { state: "atrasado", label: "atrasados" },
  { state: "nao_pago", label: "não pagos" },
  { state: "atencao", label: "em atenção" },
  { state: "sugestao", label: "a confirmar" },
  { state: "vazio", label: "sem registro" },
  { state: "fora", label: "fora do grupo" },
];

/** Linha "Alertas" do rodapé: atrasados, não pagos e atenção somados; o tooltip detalha o mês (só o que não é zero) e o recebido. */
function MonthAlerts({
  month,
  summary,
  receivedCents,
}: {
  month: number;
  summary: MonthSummary;
  receivedCents: number;
}) {
  const alerts = summary.late + summary.atencao;
  const details = MONTH_DETAIL.filter(({ state }) => summary[state] > 0);
  const received = receivedCents ? money(receivedCents / 100) : "nada";
  const label = `${FEE_MONTH_NAMES[month]}: ${alerts} ${alerts === 1 ? "alerta" : "alertas"}; ${details.map(({ state, label }) => `${summary[state]} ${label}`).join(", ")}; recebido ${received}`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className="grid min-h-full w-full cursor-help place-items-center px-1 py-1.5 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          />
        }
      >
        {alerts > 0 ? (
          <span
            aria-hidden
            className="inline-flex min-w-6 justify-center rounded bg-destructive px-1 text-xs font-semibold text-destructive-foreground"
          >
            {alerts}
          </span>
        ) : (
          <span aria-hidden className="text-muted-foreground">
            —
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent className="grid w-auto max-w-none min-w-40 items-stretch gap-1 p-2.5">
        <p className="m-0 font-semibold capitalize">{FEE_MONTH_NAMES[month]}</p>
        {details.map(({ state, label }) => (
          <p key={state} className="m-0 flex items-center gap-2">
            <span className="grid rounded bg-background p-0.5">
              <FeeMark state={state} className="size-3.5 [&_svg]:size-2.5" />
            </span>
            <span className="flex-1">{label}</span>
            <span className="num font-semibold">{summary[state]}</span>
          </p>
        ))}
        <p className="m-0 flex justify-between gap-3 border-t border-background/20 pt-1">
          <span>Recebido</span>
          <span className="num font-semibold">{receivedCents ? money(receivedCents / 100) : "—"}</span>
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
