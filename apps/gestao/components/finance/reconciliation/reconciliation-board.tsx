"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { IconArrowBackUp, IconArrowLeft, IconCheck, IconChevronRight } from "@tabler/icons-react";
import {
  acceptSuggestions,
  createEntriesFromLines,
  ignoreStatementLines,
  linkReconciliation,
  rejectSuggestion,
  reopenStatementLine,
  setEntryAccount,
  setOutsideStatement,
  unlinkReconciliation,
  unlinkReconciliations,
  type ReconciliationResult,
} from "@/app/(financeiro)/financeiro/extrato/actions";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import type { Option } from "@geas/ui/components/option-controls";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import type { CategoryItem } from "@/lib/finance/categories";
import {
  nextOpenLine,
  type Closing,
  type LineView,
  type MonthStatus,
  type OpenEntry,
  type OpenLine,
  type ResolveMode,
  type Suggestions,
} from "@/lib/finance/reconciliation";
import { dateBR } from "@/lib/format";
import { idRange } from "@/lib/id-range";
import { BULK_BATCH, BulkCreateDialog } from "./bulk-create-dialog";
import { LineList } from "./line-list";
import { MoveDialog } from "./move-dialog";
import { Amount, plural, type PaymentMethodOption } from "./parts";
import { MonthStrip, PeriodStatus } from "./period-status";
import { ResolvedPane, ResolvePane } from "./resolve-pane";
import { useLineView } from "./use-line-view";

export type LinkSet = { id: string; lines: OpenLine[]; entries: OpenEntry[] };
export type BoardLine = OpenLine & { status: "aberta" | "conciliada" | "ignorada"; reason: string | null };

export type BoardData = {
  accountId: string;
  accountName: string;
  /** Linhas abertas da conta fora do período mostrado: quantas e o link para o mês da mais antiga. */
  elsewhere: { count: number; label: string; href: string } | null;
  /** A conta já recebeu alguma importação de extrato. */
  hasImports: boolean;
  /** conta, de, ate: para voltar à mesma tela depois de criar um lançamento. */
  returnQuery: string;
  months: MonthStatus[];
  /** Todas as linhas do período, na ordem do extrato. */
  lines: BoardLine[];
  entries: OpenEntry[];
  suggestions: Suggestions;
  outside: OpenEntry[];
  linked: LinkSet[];
  otherAccounts: Option[];
  categories: CategoryItem[];
  paymentMethods: PaymentMethodOption[];
  closing: Closing;
  truncated: boolean;
};

/** Lançamento fora do painel (sobras): nome, data, valor, no máximo uma ação visível e o resto no ⋯. */
function EntryRow({ entry, action, menu }: { entry: OpenEntry; action: ReactNode; menu?: RowActionGroups }) {
  return (
    <RowContextMenu
      groups={menu ?? []}
      render={<li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5" />}
    >
      <span className="shrink-0 num text-xs text-muted-foreground">{dateBR(entry.date)}</span>
      <span className="min-w-0 flex-1 basis-40">
        <Link
          href={`/financeiro/lancamentos/${entry.id}`}
          className="font-medium break-words hover:underline"
          data-copy
          draggable={false}
        >
          {entry.name}
        </Link>
        {entry.paymentMethodName && (
          <span className="ml-1.5 text-xs text-muted-foreground">{entry.paymentMethodName}</span>
        )}
      </span>
      <Amount cents={entry.totalCents} />
      <span className="ml-auto flex shrink-0 items-center gap-1">
        {action}
        {menu && <RowActionsButton groups={menu} label={`Mais ações: ${entry.name}`} />}
      </span>
    </RowContextMenu>
  );
}

function EntryGroup({
  title,
  note,
  count,
  open,
  children,
}: {
  title: string;
  note: string;
  count: number;
  open?: boolean;
  children: ReactNode;
}) {
  if (!count) return null;
  return (
    <details className="group surface" open={open}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 px-3 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <IconChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden /> {title}{" "}
        <span className="num text-xs font-medium text-muted-foreground">{count}</span>
        <span className="basis-full pl-5.5 text-xs font-normal text-muted-foreground sm:basis-auto sm:pl-1">
          {note}
        </span>
      </summary>
      <ul className="m-0 list-none divide-y border-t p-0">{children}</ul>
    </details>
  );
}

const VIEW_LABELS: Record<LineView, string> = { pendentes: "Pendentes", resolvidas: "Resolvidas", todas: "Todas" };

/** Conciliação: linhas do extrato à esquerda, a linha escolhida à direita; resolveu, abre a próxima. */
export function ReconciliationBoard({ data }: { data: BoardData }) {
  const [view, setView] = useLineView();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [markedMode, setMarkedMode] = useState<ResolveMode | null>(null);
  /** Troca as marcadas; sem nenhuma, o modo escolhido para elas também se vai. */
  const mark = (ids: Iterable<string>) => {
    const next = new Set(ids);
    setChecked(next);
    if (!next.size) setMarkedMode(null);
  };
  /** Última linha clicada, de onde parte o Shift+clique; sem ela, a que está aberta no painel. */
  const anchor = useRef<string | null>(null);
  /** No celular, o painel ocupa o lugar da lista. */
  const [paneOpen, setPaneOpen] = useState(false);
  // cada pedido leva o foco ao título do painel, mesmo quando a linha aberta já era aquela
  const pane = useRef<HTMLDivElement>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  useEffect(() => {
    if (focusRequest) pane.current?.querySelector("h2")?.focus();
  }, [focusRequest]);
  const focusPane = () => setFocusRequest((n) => n + 1);
  const [creating, setCreating] = useState<OpenLine[] | null>(null);
  const [moving, setMoving] = useState<OpenEntry | null>(null);
  const [pending, startTransition] = useTransition();

  const { suggestions } = data;
  const open = useMemo(() => data.lines.filter((l) => l.status === "aberta"), [data.lines]);
  const entryById = useMemo(() => new Map(data.entries.map((e) => [e.id, e])), [data.entries]);
  const links = useMemo(
    () => new Map(data.linked.flatMap((set) => set.lines.map((l) => [l.id, set] as const))),
    [data.linked],
  );
  // com par ou candidatos, o lançamento já aparece na linha dele; aqui embaixo ficam só os que sobraram
  const suggested = useMemo(
    () =>
      new Set([
        ...suggestions.exact.map((s) => s.entryId),
        ...suggestions.near.map((s) => s.entryId),
        ...suggestions.ambiguous.flatMap((g) => g.entryIds),
      ]),
    [suggestions],
  );
  const left = data.entries.filter((e) => !suggested.has(e.id));

  const views: Record<LineView, BoardLine[]> = {
    pendentes: open,
    resolvidas: data.lines.filter((l) => l.status !== "aberta"),
    todas: data.lines,
  };
  const shown = views[view];
  // marcadas e aberta só valem enquanto existem: a lista muda depois de cada ação
  const marked = open.filter((l) => checked.has(l.id));
  const current = marked.length ? null : (shown.find((l) => l.id === currentId) ?? shown[0] ?? null);
  const targets: OpenLine[] = marked.length ? marked : current?.status === "aberta" ? [current] : [];

  /** Roda a ação; com `undo`, o aviso de sucesso traz "Desfazer". */
  function run(
    action: () => Promise<ReconciliationResult>,
    after?: () => void,
    undo?: () => Promise<ReconciliationResult>,
  ) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (result.success)
        toast.success(
          result.success,
          undo ? { duration: 10_000, action: { label: "Desfazer", onClick: () => run(undo) } } : undefined,
        );
      after?.();
    });
  }

  function advance(resolved: string[]) {
    const next = nextOpenLine(
      open.map((l) => l.id),
      resolved,
    );
    mark([]);
    setCurrentId(next);
    focusPane();
    if (!next) setPaneOpen(false);
  }

  function openLine(id: string) {
    mark([]);
    anchor.current = id;
    setCurrentId(id);
    setPaneOpen(true);
    // no celular a lista some: o foco vai para o painel; no computador, fica na lista
    if (window.matchMedia("(width < 48rem)").matches) focusPane();
  }

  /** Abertas entre a última linha clicada e esta, na ordem mostrada. */
  function rangeTo(id: string) {
    const ids = shown.map((l) => l.id);
    const from = anchor.current && ids.includes(anchor.current) ? anchor.current : (current?.id ?? null);
    return idRange(ids, from, id).filter((other) => open.some((l) => l.id === other));
  }

  /** A caixa: com Shift, a faixa toda fica como esta linha ficou (marcada ou não). */
  function checkLine(id: string, range: boolean) {
    const ids = range ? rangeTo(id) : [id];
    anchor.current = id;
    mark(checked.has(id) ? [...checked].filter((other) => !ids.includes(other)) : [...checked, ...ids]);
  }

  /** Shift+clique no corpo da linha marca a faixa, sem abrir a linha. */
  function extendTo(id: string) {
    const ids = rangeTo(id);
    if (!ids.length) return openLine(id);
    anchor.current = id;
    mark([...checked, ...ids]);
  }

  const markOutside = (entry: OpenEntry) =>
    run(
      () => setOutsideStatement(entry.id, true),
      undefined,
      () => setOutsideStatement(entry.id, false),
    );
  const entryMenu = (entry: OpenEntry): RowActionGroups => [
    [
      { label: "Não passa pelo banco (fora do extrato)", disabled: pending, onSelect: () => markOutside(entry) },
      { label: "Trocar conta…", disabled: !data.otherAccounts.length, onSelect: () => setMoving(entry) },
    ],
    [{ label: "Abrir o lançamento", href: `/financeiro/lancamentos/${entry.id}` }],
  ];
  const targetIds = targets.map((l) => l.id);
  const allMarked = open.length > 0 && marked.length === open.length;

  return (
    <div className="grid gap-4 text-sm">
      {data.hasImports && <MonthStrip months={data.months} accountId={data.accountId} />}
      <PeriodStatus
        accountName={data.accountName}
        hasImports={data.hasImports}
        lines={data.lines.length}
        pending={open.length}
        closing={data.closing}
        elsewhere={data.elsewhere}
      />

      {data.truncated && (
        <Alert className="border-0 bg-secondary px-3 py-2">
          <AlertDescription className="text-foreground">
            Período com muitas linhas: só as primeiras 5.000 de cada lado foram carregadas. Reduza o período.
          </AlertDescription>
        </Alert>
      )}

      {data.lines.length > 0 && (
        <section aria-label="Extrato" className="overflow-hidden surface">
          <div className={cn("flex flex-wrap items-center gap-2 border-b px-3 py-2", paneOpen && "max-md:hidden")}>
            <ToggleGroup
              variant="outline"
              aria-label="Linhas mostradas"
              value={[view]}
              onValueChange={(value) => {
                if (!value[0]) return;
                setView(value[0] as LineView);
                mark([]);
              }}
            >
              {(Object.keys(VIEW_LABELS) as LineView[]).map((key) => (
                <ToggleGroupItem key={key} value={key}>
                  {VIEW_LABELS[key]} <span className="num font-normal">{views[key].length}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {suggestions.exact.length > 0 && (
              <Button
                size="sm"
                className="ml-auto"
                disabled={pending}
                title="Pares com o mesmo valor no mesmo dia"
                onClick={() => {
                  const ids = suggestions.exact.map((s) => s.lineId);
                  run(
                    () => acceptSuggestions(suggestions.exact),
                    () => advance(ids),
                    () => unlinkReconciliations(ids),
                  );
                }}
              >
                <IconCheck data-icon="inline-start" aria-hidden /> Aceitar as do mesmo dia ({suggestions.exact.length})
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <div className={cn("min-w-0", paneOpen && "max-md:hidden")}>
              {view !== "resolvidas" && open.length > 1 && (
                // mesma coluna (w-10) das caixas das linhas
                <label className="flex min-h-9 cursor-pointer items-center border-b text-xs text-muted-foreground hover:bg-muted">
                  <span className="flex w-10 shrink-0 justify-center">
                    <Checkbox
                      checked={allMarked}
                      indeterminate={marked.length > 0 && !allMarked}
                      onCheckedChange={() => mark(allMarked ? [] : open.map((l) => l.id))}
                      aria-label="Marcar todas as pendentes"
                    />
                  </span>
                  {marked.length ? (
                    <span className="num">
                      {marked.length} de {plural(open.length, "marcada", "marcadas")}
                    </span>
                  ) : view === "todas" ? (
                    "Marcar todas as pendentes"
                  ) : (
                    "Marcar todas"
                  )}
                  {marked.length === 1 && (
                    <span className="ml-auto pr-4 pointer-coarse:hidden">Shift + clique marca até outra linha</span>
                  )}
                </label>
              )}
              <LineList
                lines={shown}
                currentId={current?.id ?? null}
                checked={checked}
                onOpen={openLine}
                onExtend={extendTo}
                onCheck={checkLine}
                links={links}
                suggestions={suggestions}
                entryById={entryById}
                empty={
                  view === "resolvidas"
                    ? { title: "Nenhuma linha resolvida ainda." }
                    : { title: "Nada pendente neste período.", description: "O que já foi feito está em Resolvidas." }
                }
              />
              {marked.length > 0 && (
                <div className="sticky bottom-0 border-t bg-card p-3 md:hidden">
                  <Button
                    className="w-full"
                    onClick={() => {
                      setPaneOpen(true);
                      focusPane();
                    }}
                  >
                    Resolver {plural(marked.length, "linha marcada", "linhas marcadas")}
                  </Button>
                </div>
              )}
            </div>
            <div ref={pane} className={cn("min-w-0 md:border-l", !paneOpen && "max-md:hidden")}>
              <Button variant="ghost" className="mt-2 ml-2 md:hidden" onClick={() => setPaneOpen(false)}>
                <IconArrowLeft data-icon="inline-start" aria-hidden /> Voltar à lista
              </Button>
              {targets.length > 0 ? (
                <ResolvePane
                  key={targetIds.join()}
                  lines={targets}
                  entries={data.entries}
                  suggestions={suggestions}
                  accountName={data.accountName}
                  categories={data.categories}
                  paymentMethods={data.paymentMethods}
                  createHref={(line) =>
                    `/financeiro/lancamentos/novo?linha=${line.id}&voltar=${encodeURIComponent(data.returnQuery)}`
                  }
                  entryMenu={entryMenu}
                  pending={pending}
                  chosenMode={marked.length ? markedMode : null}
                  onMode={(mode) => marked.length && setMarkedMode(mode)}
                  onUncheck={(ids) => mark([...checked].filter((id) => !ids.includes(id)))}
                  onLink={(entryIds, names) =>
                    run(
                      () => linkReconciliation(targetIds, entryIds, names),
                      () => advance(targetIds),
                      () => unlinkReconciliation(targetIds[0]),
                    )
                  }
                  onReject={(entryId) => run(() => rejectSuggestion(targetIds[0], entryId))}
                  onCreate={(entry) =>
                    run(
                      () => createEntriesFromLines([entry]),
                      () => advance(targetIds),
                    )
                  }
                  onCreateMany={() => setCreating(targets)}
                  onIgnore={(reason) =>
                    run(
                      () => ignoreStatementLines(targetIds, reason),
                      () => advance(targetIds),
                      targetIds.length === 1 ? () => reopenStatementLine(targetIds[0]) : undefined,
                    )
                  }
                />
              ) : current ? (
                <ResolvedPane
                  key={current.id}
                  line={current}
                  link={links.get(current.id)}
                  pending={pending}
                  onUnlink={() => run(() => unlinkReconciliation(current.id))}
                  onReopen={() => run(() => reopenStatementLine(current.id))}
                />
              ) : (
                <EmptyState title="Nenhuma linha aberta." description="Escolha uma linha do extrato na lista." />
              )}
            </div>
          </div>
        </section>
      )}

      <EntryGroup
        title="Lançamentos sem linha no extrato"
        note="estão no Gestão, mas nenhuma linha do período combina com eles"
        count={left.filter((e) => !e.unassigned).length}
        open
      >
        {left
          .filter((e) => !e.unassigned)
          .map((entry) => (
            <EntryRow
              key={entry.id}
              entry={entry}
              menu={entryMenu(entry)}
              action={
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => markOutside(entry)}>
                  Não passa pelo banco
                </Button>
              }
            />
          ))}
      </EntryGroup>
      <EntryGroup
        title="Sem conta (A definir)"
        note={`digitados sem conta; ao vincular, passam para ${data.accountName}`}
        count={left.filter((e) => e.unassigned).length}
      >
        {left
          .filter((e) => e.unassigned)
          .map((entry) => (
            <EntryRow key={entry.id} entry={entry} menu={entryMenu(entry)} action={null} />
          ))}
      </EntryGroup>
      <EntryGroup title="Fora do extrato" note="não passam pelo banco (ex.: dinheiro)" count={data.outside.length}>
        {data.outside.map((entry) => (
          <EntryRow
            key={entry.id}
            entry={entry}
            action={
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => run(() => setOutsideStatement(entry.id, false))}
              >
                <IconArrowBackUp data-icon="inline-start" aria-hidden /> Desfazer
              </Button>
            }
          />
        ))}
      </EntryGroup>

      <BulkCreateDialog
        lines={creating}
        paymentMethods={data.paymentMethods}
        pending={pending}
        onClose={() => setCreating(null)}
        onConfirm={(items) =>
          startTransition(async () => {
            // em lotes de BULK_BATCH: cada lote é tudo-ou-nada; as linhas sem forma continuam marcadas
            let created = 0;
            for (let start = 0; start < items.length; start += BULK_BATCH) {
              const result = await createEntriesFromLines(items.slice(start, start + BULK_BATCH));
              if (result.error) {
                toast.error(created ? `${created} criados; o lote seguinte falhou: ${result.error}` : result.error, {
                  duration: 15_000,
                });
                break;
              }
              created += Math.min(BULK_BATCH, items.length - start);
            }
            const done = new Set(items.slice(0, created).map((item) => item.lineId));
            if (created)
              toast.success(
                `${plural(created, "lançamento criado e conciliado", "lançamentos criados e conciliados")}. Recategorize em Lançamentos › Detalhamento.`,
              );
            setCreating(null);
            mark([...checked].filter((id) => !done.has(id)));
          })
        }
      />
      <MoveDialog
        entry={moving}
        accounts={data.otherAccounts}
        pending={pending}
        onClose={() => setMoving(null)}
        onConfirm={(entry, accountId) =>
          run(
            () => setEntryAccount(entry.id, accountId),
            () => setMoving(null),
          )
        }
      />
    </div>
  );
}
