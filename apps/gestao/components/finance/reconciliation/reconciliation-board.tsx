"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { Link } from "@geas/ui/components/link";
import { toast } from "sonner";
import {
  IconAlertTriangle,
  IconArrowBackUp,
  IconArrowRight,
  IconCheck,
  IconChevronRight,
  IconCircleCheck,
  IconInfoCircle,
  IconLink,
  IconPlus,
  IconUpload,
  IconX,
} from "@tabler/icons-react";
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
} from "@/app/(financeiro)/financeiro/extrato/conciliar/actions";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Badge } from "@geas/ui/components/badge";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Toggle } from "@geas/ui/components/toggle";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { dateBR, shortOfxId, money, timeBR } from "@/lib/format";
import { ENTRY_NAME_LABEL } from "@/lib/finance/entry-name";
import {
  IGNORE_REASONS,
  OTHER_REASON,
  guessPaymentMethod,
  ignoreReasonText,
  lineText,
  selectionSummary,
  suggestedEntryName,
  type Closing,
  type OpenEntry,
  type OpenLine,
  type Suggestions,
} from "@/lib/finance/reconciliation";
import { cn } from "@geas/ui/lib/utils";

export type LinkSet = { id: string; lines: OpenLine[]; entries: OpenEntry[] };

export type BoardData = {
  accountId: string;
  accountName: string;
  /** Linhas abertas da conta fora do período mostrado: quantas e o link para o mês da mais antiga. */
  elsewhere: { count: number; label: string; href: string } | null;
  /** A conta já recebeu alguma importação de extrato. */
  hasImports: boolean;
  /** conta, de, ate: para voltar à mesma tela depois de criar um lançamento. */
  returnQuery: string;
  lines: OpenLine[];
  entries: OpenEntry[];
  suggestions: Suggestions;
  ignored: (OpenLine & { reason: string })[];
  outside: OpenEntry[];
  linked: LinkSet[];
  otherAccounts: Option[];
  /** Formas de pagamento, para a criação em massa. */
  paymentMethods: { id: string; name: string; active: boolean }[];
  closing: Closing;
  truncated: boolean;
};

const brl = (cents: number) => money(cents / 100);
const ACCOUNTS_HREF = "/financeiro/configuracoes/contas";
const importHref = (accountId: string) => `/financeiro/extrato/importar?conta=${encodeURIComponent(accountId)}`;

function Amount({ cents, className }: { cents: number; className?: string }) {
  return (
    <span
      className={cn(
        "shrink-0 text-right num font-semibold whitespace-nowrap",
        cents < 0 ? "text-destructive" : "text-success",
        className,
      )}
    >
      {brl(cents)}
    </span>
  );
}

function LineCell({ line }: { line: OpenLine }) {
  const who = line.counterparty || line.description;
  return (
    <div className="flex min-w-0 flex-1 items-baseline gap-2">
      <span className="shrink-0 num text-xs text-muted-foreground">
        {dateBR(line.date)}
        {line.time && <span className="ml-1">{timeBR(line.time)}</span>}
      </span>
      <span className="min-w-0 flex-1">
        {line.kind && <span className="mr-1.5 text-xs text-muted-foreground">{line.kind}</span>}
        <span
          data-copy
          className="font-medium break-words"
          title={line.externalId ? `${line.description} · ID ${shortOfxId(line.externalId)}` : line.description}
        >
          {who}
        </span>
      </span>
      <Amount cents={line.amountCents} />
    </div>
  );
}

function EntryCell({ entry }: { entry: OpenEntry }) {
  return (
    <div className="flex min-w-0 flex-1 items-baseline gap-2">
      <span className="shrink-0 num text-xs text-muted-foreground">{dateBR(entry.date)}</span>
      <span className="min-w-0 flex-1">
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
        {entry.unassigned && (
          <Badge variant="outline" className="ml-1.5" title="Digitado sem conta; ao vincular, passa para esta conta">
            Sem conta
          </Badge>
        )}
      </span>
      <Amount cents={entry.totalCents} />
    </div>
  );
}

/**
 * Linha de uma lista: caixa de seleção, conteúdo, no máximo uma ação visível e o resto no ⋯ (que também abre no
 * clique direito da linha, como nas outras listas do app).
 */
function Row({
  checked,
  onToggle,
  label,
  children,
  action,
  menu,
  hint,
}: {
  checked?: boolean;
  onToggle?: () => void;
  label: string;
  children: ReactNode;
  action?: ReactNode;
  menu?: RowActionGroups;
  hint?: ReactNode;
}) {
  return (
    <RowContextMenu
      groups={menu ?? []}
      render={<li className={cn("grid gap-1 border-b px-3 py-1.5 last:border-b-0", checked && "bg-primary/5")} />}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {onToggle && <Checkbox checked={checked} onCheckedChange={onToggle} aria-label={label} />}
        <div className="flex min-w-0 flex-1 basis-60 items-center">{children}</div>
        {(action || menu) && (
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {action}
            {menu && <RowActionsButton groups={menu} label={`Mais ações: ${label.replace(/^Selecionar /, "")}`} />}
          </div>
        )}
      </div>
      {hint && <span className={cn("text-xs text-muted-foreground", onToggle && "pl-6.5")}>{hint}</span>}
    </RowContextMenu>
  );
}

function Column({
  title,
  count,
  empty,
  action,
  children,
  after,
}: {
  title: string;
  count: number;
  empty: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  after?: ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0 overflow-hidden surface">
      <h2 className="m-0 flex min-h-10 items-center gap-2 border-b bg-muted/60 px-3 py-1.5 text-sm font-semibold">
        {title} <span className="num text-xs font-medium text-muted-foreground">{count}</span>
        {action && <span className="ml-auto">{action}</span>}
      </h2>
      {count ? (
        <ul className="m-0 list-none p-0">{children}</ul>
      ) : (
        <div className="px-3 py-4 text-muted-foreground">{empty}</div>
      )}
      {after}
    </section>
  );
}

function Collapsible({
  title,
  count,
  note,
  children,
  className,
}: {
  title: string;
  count: number;
  note?: string;
  children: ReactNode;
  className?: string;
}) {
  if (!count) return null;
  return (
    <details className={cn("group", className ?? "surface")}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-1.5 px-3 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <IconChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden /> {title}{" "}
        <span className="num text-xs font-medium text-muted-foreground">({count})</span>
        {note && (
          <span className="basis-full pl-5.5 text-xs font-normal text-muted-foreground sm:basis-auto sm:pl-0 sm:before:mr-1 sm:before:content-['·']">
            {note}
          </span>
        )}
      </summary>
      <ul className="m-0 list-none border-t p-0">{children}</ul>
    </details>
  );
}

const toggle = (set: Set<string>, id: string) => {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * A resposta da tela, no topo: o período fecha com o extrato? Quanto falta, o que está pendente e o próximo passo
 * (cadastrar o saldo inicial, importar, ir ao mês com linhas abertas).
 */
function StatusBand({
  data,
  pendingLines,
  pendingEntries,
}: {
  data: BoardData;
  pendingLines: number;
  pendingEntries: number;
}) {
  const { closing, elsewhere } = data;
  const closes = closing.ok && closing.differenceCents === 0;
  const headline = !data.hasImports ? (
    <>
      <IconUpload className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      Nenhum extrato importado em {data.accountName}.
    </>
  ) : closes ? (
    <>
      <IconCircleCheck className="size-5 shrink-0 text-success" aria-hidden />O período fecha com o extrato.
    </>
  ) : closing.ok ? (
    <>
      <IconAlertTriangle className="size-5 shrink-0 text-warning" aria-hidden />
      <span>
        Faltam <span className="num">{brl(closing.differenceCents)}</span> para fechar com o extrato.
      </span>
    </>
  ) : (
    <>
      <IconInfoCircle className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      Ainda não dá para conferir o saldo deste período.
    </>
  );

  return (
    <section
      aria-label="Situação do período"
      className="grid gap-x-8 gap-y-3 surface px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start"
    >
      <div className="grid min-w-0 gap-1.5">
        <p className="m-0 flex items-start gap-2 text-base font-semibold text-pretty">{headline}</p>
        <div className="grid gap-1 pl-7 text-sm text-pretty text-muted-foreground">
          {data.hasImports && (
            <p className="m-0">
              {pendingLines || pendingEntries ? (
                <>
                  Para conciliar:{" "}
                  <strong className="num text-foreground">{plural(pendingLines, "linha", "linhas")}</strong> do extrato
                  e{" "}
                  <strong className="num text-foreground">{plural(pendingEntries, "lançamento", "lançamentos")}</strong>
                  {closing.ok && closing.pendingCents !== 0 && (
                    <>
                      {" "}
                      (as linhas abertas somam <span className="num">{brl(closing.pendingCents)}</span>)
                    </>
                  )}
                  .
                </>
              ) : (
                "Nada pendente neste período."
              )}
            </p>
          )}
          {data.hasImports && !closing.ok && <p className="m-0">{closing.reason}</p>}
          {elsewhere && (
            <p className="m-0">
              <Link
                href={elsewhere.href}
                className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
              >
                {plural(elsewhere.count, "linha aberta", "linhas abertas")} em outros meses, a partir de{" "}
                {elsewhere.label}
                <IconArrowRight className="size-3.5" aria-hidden />
              </Link>
            </p>
          )}
          {!data.hasImports && <p className="m-0">Importe o extrato OFX da conta para começar a conciliar.</p>}
        </div>
        {(!data.hasImports || (!closing.ok && closing.missing === "inicial")) && (
          <div className="flex flex-wrap gap-2 pt-1 pl-7">
            {!data.hasImports ? (
              <Link href={importHref(data.accountId)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <IconUpload data-icon="inline-start" aria-hidden /> Importar extrato
              </Link>
            ) : (
              <Link href={ACCOUNTS_HREF} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Cadastrar o saldo inicial da conta
              </Link>
            )}
          </div>
        )}
      </div>
      {closing.ok && (
        <dl className="m-0 grid grid-cols-[auto_auto] gap-x-6 gap-y-0.5 text-xs md:justify-end">
          <dt className="text-muted-foreground">
            Saldo inicial em <span className="num">{dateBR(closing.openingDate)}</span>
          </dt>
          <dd className="m-0 text-right num">{brl(closing.openingCents)}</dd>
          <dt className="text-muted-foreground">+ Movimentos conciliados ou ignorados</dt>
          <dd className="m-0 text-right num">{brl(closing.movementsCents)}</dd>
          <dt className="text-muted-foreground">= Saldo calculado</dt>
          <dd className="m-0 text-right num font-semibold">{brl(closing.openingCents + closing.movementsCents)}</dd>
          <dt className="text-muted-foreground">
            Saldo do extrato em <span className="num">{dateBR(closing.closingDate)}</span>
          </dt>
          <dd className="m-0 text-right num font-semibold">{brl(closing.closingCents)}</dd>
        </dl>
      )}
    </section>
  );
}

export function ReconciliationBoard({ data, canEdit }: { data: BoardData; canEdit: boolean }) {
  const [selectedLines, setSelectedLines] = useState<Set<string>>(new Set());
  const [selectedEntries, setSelectedEntries] = useState<Set<string>>(new Set());
  const [ignoring, setIgnoring] = useState<OpenLine[] | null>(null);
  const [creating, setCreating] = useState<OpenLine[] | null>(null);
  const [moving, setMoving] = useState<OpenEntry | null>(null);
  const [pending, startTransition] = useTransition();

  const lineById = useMemo(() => new Map(data.lines.map((l) => [l.id, l])), [data.lines]);
  const entryById = useMemo(() => new Map(data.entries.map((e) => [e.id, e])), [data.entries]);
  const { exact, ambiguous, near } = data.suggestions;
  // itens de sugestões e grupos ambíguos aparecem só na área de sugestões
  const suggested = useMemo(
    () =>
      new Set([
        ...exact.flatMap((s) => [s.lineId, s.entryId]),
        ...near.flatMap((s) => [s.lineId, s.entryId]),
        ...ambiguous.flatMap((g) => [...g.lineIds, ...g.entryIds]),
      ]),
    [exact, near, ambiguous],
  );
  const columnLines = data.lines.filter((l) => !suggested.has(l.id));
  const columnEntries = data.entries.filter((e) => !suggested.has(e.id) && !e.unassigned);
  // Lançamentos sem conta ("A definir") aparecem em todas as contas: ficam num grupo à parte, fora da contagem.
  const unassignedEntries = data.entries.filter((e) => !suggested.has(e.id) && e.unassigned);
  const ownEntries = data.entries.filter((e) => !e.unassigned).length;

  // seleção só com itens ainda abertos (a lista muda depois de cada ação)
  const chosenLines = [...selectedLines].map((id) => lineById.get(id)).filter((l): l is OpenLine => Boolean(l));
  const chosenEntries = [...selectedEntries].map((id) => entryById.get(id)).filter((e): e is OpenEntry => Boolean(e));
  const summary = selectionSummary(
    chosenLines.map((l) => l.amountCents),
    chosenEntries.map((e) => e.totalCents),
  );
  const hasSelection = chosenLines.length + chosenEntries.length > 0;
  const clearSelection = () => {
    setSelectedLines(new Set());
    setSelectedEntries(new Set());
  };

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

  const lineToggle = (id: string) => (canEdit ? () => setSelectedLines((s) => toggle(s, id)) : undefined);
  const entryToggle = (id: string) => (canEdit ? () => setSelectedEntries((s) => toggle(s, id)) : undefined);
  const createHref = (line: OpenLine) =>
    `/financeiro/lancamentos/novo?linha=${line.id}&voltar=${encodeURIComponent(data.returnQuery)}`;

  const lineAction = (line: OpenLine) =>
    canEdit && (
      <Link href={createHref(line)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
        <IconPlus data-icon="inline-start" aria-hidden /> Criar lançamento
      </Link>
    );
  const lineMenu = (line: OpenLine): RowActionGroups | undefined =>
    canEdit
      ? [
          [{ label: "Criar lançamento a partir desta linha", href: createHref(line) }],
          [{ label: "Ignorar…", onSelect: () => setIgnoring([line]) }],
        ]
      : undefined;
  const entryMenu = (entry: OpenEntry): RowActionGroups | undefined =>
    canEdit
      ? [
          [
            {
              label: "Não passa pelo banco (fora do extrato)",
              disabled: pending,
              onSelect: () =>
                run(
                  () => setOutsideStatement(entry.id, true),
                  undefined,
                  () => setOutsideStatement(entry.id, false),
                ),
            },
            { label: "Trocar conta…", disabled: !data.otherAccounts.length, onSelect: () => setMoving(entry) },
          ],
          [{ label: "Abrir o lançamento", href: `/financeiro/lancamentos/${entry.id}` }],
        ]
      : undefined;

  const suggestionCount = exact.length + near.length + ambiguous.length;
  const allColumnLinesSelected = columnLines.length > 0 && columnLines.every((l) => selectedLines.has(l.id));

  const suggestionActions = (line: OpenLine, entry: OpenEntry) =>
    canEdit && (
      <div className="flex gap-1 justify-self-end">
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => linkReconciliation([line.id], [entry.id]))}
        >
          <IconCheck data-icon="inline-start" aria-hidden /> Aceitar
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={pending}
          onClick={() => run(() => rejectSuggestion(line.id, entry.id))}
        >
          <IconX data-icon="inline-start" aria-hidden /> Recusar
        </Button>
      </div>
    );

  const selectionHint = summary.manyToMany ? (
    <span className="text-warning">Vincule uma linha a vários lançamentos ou um lançamento a várias linhas.</span>
  ) : !chosenEntries.length ? (
    <span className="text-muted-foreground">Marque também o lançamento correspondente para vincular.</span>
  ) : !chosenLines.length ? (
    <span className="text-muted-foreground">Marque também a linha do extrato correspondente para vincular.</span>
  ) : summary.difference === 0 ? (
    <span className="inline-flex items-center gap-1 text-success">
      <IconCheck className="size-4" aria-hidden /> Somas conferem
    </span>
  ) : (
    <span className="text-destructive">
      Diferença de <span className="num">{brl(summary.difference)}</span>: as somas precisam bater para vincular.
    </span>
  );

  return (
    <div className="grid gap-4 text-sm">
      <StatusBand data={data} pendingLines={data.lines.length} pendingEntries={ownEntries} />

      {data.truncated && (
        <Alert className="border-0 bg-secondary px-3 py-2">
          <AlertDescription className="text-foreground">
            Período com muitas linhas: só as primeiras 5.000 de cada lado foram carregadas. Reduza o período.
          </AlertDescription>
        </Alert>
      )}

      {suggestionCount > 0 && (
        <section aria-label="Sugestões" className="overflow-hidden surface">
          <div className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 border-b bg-muted/60 px-3 py-1.5">
            <h2 className="m-0 text-sm font-semibold">
              Sugestões <span className="num text-xs font-medium text-muted-foreground">({suggestionCount})</span>
            </h2>
            <span className="text-xs text-muted-foreground">mesmo valor, no mesmo dia ou até 3 dias de diferença</span>
            {canEdit && exact.length > 0 && (
              <Button
                size="sm"
                className="ml-auto"
                disabled={pending}
                onClick={() =>
                  run(
                    () => acceptSuggestions(exact),
                    undefined,
                    () => unlinkReconciliations(exact.map((s) => s.lineId)),
                  )
                }
              >
                <IconCheck data-icon="inline-start" aria-hidden /> Aceitar as do mesmo dia ({exact.length})
              </Button>
            )}
          </div>
          <ul className="m-0 list-none p-0">
            {exact.map((s) => {
              const line = lineById.get(s.lineId)!;
              const entry = entryById.get(s.entryId)!;
              return (
                <li
                  key={`${s.lineId}:${s.entryId}`}
                  className="grid gap-2 border-b px-3 py-2 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-4"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="shrink-0">
                      Mesmo dia
                    </Badge>
                    <LineCell line={line} />
                  </div>
                  <EntryCell entry={entry} />
                  {suggestionActions(line, entry)}
                </li>
              );
            })}
            {near.map((s) => {
              const line = lineById.get(s.lineId)!;
              const entry = entryById.get(s.entryId)!;
              const days = Math.abs(s.days);
              return (
                <li
                  key={`near:${s.lineId}:${s.entryId}`}
                  className="grid gap-2 border-b px-3 py-2 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-4"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="shrink-0" title="Mesmo valor, data diferente">
                      {days} {days === 1 ? "dia" : "dias"} {s.days < 0 ? "antes" : "depois"}
                    </Badge>
                    <LineCell line={line} />
                  </div>
                  <EntryCell entry={entry} />
                  {suggestionActions(line, entry)}
                </li>
              );
            })}
            {ambiguous.map((group) => (
              <li key={`${group.date}|${group.amountCents}`} className="grid gap-2 border-b px-3 py-2 last:border-b-0">
                <p className="m-0 text-xs text-muted-foreground">
                  <strong className="text-foreground">Vários candidatos</strong> em{" "}
                  <span className="num">{dateBR(group.date)}</span> com <Amount cents={group.amountCents} />:{" "}
                  {canEdit
                    ? "marque cada par (os mais parecidos estão lado a lado) e use Vincular."
                    : "a escolha fica com a tesouraria."}
                </p>
                <div className="grid gap-2 md:grid-cols-2">
                  <ul className="m-0 list-none rounded-md border p-0">
                    {group.lineIds.map((id) => {
                      const line = lineById.get(id)!;
                      const best = entryById.get(group.candidates[id]?.[0] ?? "");
                      return (
                        <Row
                          key={id}
                          label={`Selecionar linha do extrato ${lineText(line)}`}
                          checked={selectedLines.has(id)}
                          onToggle={lineToggle(id)}
                          hint={best && `Mais parecido: ${best.name}`}
                          menu={lineMenu(line)}
                        >
                          <LineCell line={line} />
                        </Row>
                      );
                    })}
                  </ul>
                  <ul className="m-0 list-none rounded-md border p-0">
                    {group.entryIds.map((id) => {
                      const entry = entryById.get(id)!;
                      return (
                        <Row
                          key={id}
                          label={`Selecionar lançamento ${entry.name}`}
                          checked={selectedEntries.has(id)}
                          onToggle={entryToggle(id)}
                          menu={entryMenu(entry)}
                        >
                          <EntryCell entry={entry} />
                        </Row>
                      );
                    })}
                  </ul>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Column
          title="Extrato"
          count={columnLines.length}
          empty={
            data.lines.length ? (
              "As linhas abertas restantes estão nas sugestões."
            ) : !data.hasImports ? (
              <span>
                Nenhum extrato importado nesta conta.{" "}
                {canEdit && (
                  <Link href={importHref(data.accountId)} className="text-primary underline underline-offset-4">
                    Importar extrato
                  </Link>
                )}
              </span>
            ) : (
              "Nenhuma linha aberta neste período."
            )
          }
          action={
            canEdit &&
            columnLines.length > 1 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setSelectedLines((set) => {
                    const next = new Set(set);
                    for (const line of columnLines) {
                      if (allColumnLinesSelected) next.delete(line.id);
                      else next.add(line.id);
                    }
                    return next;
                  })
                }
              >
                {allColumnLinesSelected ? "Desmarcar todas" : "Marcar todas"}
              </Button>
            )
          }
        >
          {columnLines.map((line) => (
            <Row
              key={line.id}
              label={`Selecionar linha do extrato ${lineText(line)}`}
              checked={selectedLines.has(line.id)}
              onToggle={lineToggle(line.id)}
              action={lineAction(line)}
              menu={lineMenu(line)}
            >
              <LineCell line={line} />
            </Row>
          ))}
        </Column>
        <Column
          title="Lançamentos"
          count={columnEntries.length}
          empty={
            ownEntries
              ? "Os lançamentos restantes estão nas sugestões."
              : "Nenhum lançamento sem vínculo nesta conta e período."
          }
          after={
            <Collapsible
              className="border-t"
              title="Sem conta (A definir)"
              count={unassignedEntries.length}
              note={`digitados sem conta; ao vincular, passam para ${data.accountName}`}
            >
              {unassignedEntries.map((entry) => (
                <Row
                  key={entry.id}
                  label={`Selecionar lançamento ${entry.name}`}
                  checked={selectedEntries.has(entry.id)}
                  onToggle={entryToggle(entry.id)}
                  menu={entryMenu(entry)}
                >
                  <EntryCell entry={entry} />
                </Row>
              ))}
            </Collapsible>
          }
        >
          {columnEntries.map((entry) => (
            <Row
              key={entry.id}
              label={`Selecionar lançamento ${entry.name}`}
              checked={selectedEntries.has(entry.id)}
              onToggle={entryToggle(entry.id)}
              menu={entryMenu(entry)}
            >
              <EntryCell entry={entry} />
            </Row>
          ))}
        </Column>
      </div>

      <div className="grid gap-2">
        <Collapsible title="Vinculados" count={data.linked.length}>
          {data.linked.map((set) => (
            <li
              key={set.id}
              className="grid gap-2 border-b px-3 py-2 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-4"
            >
              <div className="grid gap-1">
                {set.lines.map((line) => (
                  <LineCell key={line.id} line={line} />
                ))}
              </div>
              <div className="grid gap-1">
                {set.entries.map((entry) => (
                  <EntryCell key={entry.id} entry={entry} />
                ))}
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="justify-self-end"
                  disabled={pending}
                  onClick={() => run(() => unlinkReconciliation(set.lines[0].id))}
                >
                  <IconArrowBackUp data-icon="inline-start" aria-hidden /> Desfazer
                </Button>
              )}
            </li>
          ))}
        </Collapsible>
        <Collapsible title="Ignoradas" count={data.ignored.length}>
          {data.ignored.map((line) => (
            <Row
              key={line.id}
              label={lineText(line)}
              hint={`Motivo: ${line.reason}`}
              action={
                canEdit && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => run(() => reopenStatementLine(line.id))}
                  >
                    <IconArrowBackUp data-icon="inline-start" aria-hidden /> Reabrir
                  </Button>
                )
              }
            >
              <LineCell line={line} />
            </Row>
          ))}
        </Collapsible>
        <Collapsible title="Fora do extrato" note="não passam pelo banco (ex.: dinheiro)" count={data.outside.length}>
          {data.outside.map((entry) => (
            <Row
              key={entry.id}
              label={entry.name}
              action={
                canEdit && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => run(() => setOutsideStatement(entry.id, false))}
                  >
                    <IconArrowBackUp data-icon="inline-start" aria-hidden /> Desfazer
                  </Button>
                )
              }
            >
              <EntryCell entry={entry} />
            </Row>
          ))}
        </Collapsible>
      </div>

      {canEdit && hasSelection && (
        <div
          role="region"
          aria-label="Seleção"
          className="fixed inset-x-0 bottom-0 z-40 border-t bg-card px-4 py-3 shadow-lg"
        >
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span>
              Extrato ({chosenLines.length}): <strong className="num">{brl(summary.lines)}</strong>
            </span>
            <span>
              Lançamentos ({chosenEntries.length}): <strong className="num">{brl(summary.entries)}</strong>
            </span>
            <span role="status" aria-live="polite" className="font-medium">
              {selectionHint}
            </span>
            <div className="ml-auto flex flex-wrap gap-2">
              <Button variant="outline" onClick={clearSelection} disabled={pending}>
                Limpar
              </Button>
              {chosenLines.length > 0 && chosenEntries.length === 0 && (
                <>
                  <Button variant="outline" disabled={pending} onClick={() => setIgnoring(chosenLines)}>
                    Ignorar ({chosenLines.length})
                  </Button>
                  <Button variant="outline" disabled={pending} onClick={() => setCreating(chosenLines)}>
                    <IconPlus data-icon="inline-start" aria-hidden /> Criar lançamentos ({chosenLines.length})
                  </Button>
                </>
              )}
              <Button
                disabled={!summary.canLink || pending}
                onClick={() =>
                  run(
                    () =>
                      linkReconciliation(
                        chosenLines.map((l) => l.id),
                        chosenEntries.map((e) => e.id),
                      ),
                    clearSelection,
                  )
                }
              >
                <IconLink data-icon="inline-start" aria-hidden /> Vincular
              </Button>
            </div>
          </div>
        </div>
      )}

      <IgnoreDialog
        lines={ignoring}
        pending={pending}
        onClose={() => setIgnoring(null)}
        onConfirm={(lines, reason) =>
          run(
            () =>
              ignoreStatementLines(
                lines.map((l) => l.id),
                reason,
              ),
            () => {
              setIgnoring(null);
              setSelectedLines((s) => {
                const next = new Set(s);
                for (const l of lines) next.delete(l.id);
                return next;
              });
            },
          )
        }
      />
      <BulkCreateDialog
        lines={creating}
        paymentMethods={data.paymentMethods}
        pending={pending}
        onClose={() => setCreating(null)}
        onConfirm={(items) =>
          startTransition(async () => {
            // em lotes de BULK_BATCH: cada lote é tudo-ou-nada; as linhas sem forma continuam selecionadas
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
                `${created} ${created === 1 ? "lançamento criado e conciliado" : "lançamentos criados e conciliados"}. Recategorize em Lançamentos › Detalhamento.`,
              );
            setCreating(null);
            setSelectedLines((set) => new Set([...set].filter((id) => !done.has(id))));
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

function IgnoreDialog({
  lines,
  pending,
  onClose,
  onConfirm,
}: {
  lines: OpenLine[] | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (lines: OpenLine[], reason: string) => void;
}) {
  const line = lines?.length === 1 ? lines[0] : null;
  const [choice, setChoice] = useState<string>(IGNORE_REASONS[0]);
  const [detail, setDetail] = useState("");
  const reason = ignoreReasonText(choice, detail);
  const options = [...IGNORE_REASONS, OTHER_REASON].map((value) => ({ value, label: value }));
  return (
    <Dialog
      open={lines !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setDetail("");
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {line ? "Ignorar linha do extrato?" : `Ignorar ${lines?.length ?? 0} linhas do extrato?`}
          </DialogTitle>
          <DialogDescription>
            {line ? (
              <>
                “{lineText(line)}” de <span className="num">{dateBR(line.date)}</span>,{" "}
                <span className="num">{brl(line.amountCents)}</span>, sai das pendências. Dá para reabrir depois em
                Ignoradas.
              </>
            ) : (
              lines && (
                <>
                  As linhas selecionadas (
                  <span className="num">{brl(lines.reduce((sum, l) => sum + l.amountCents, 0))}</span> no total) saem
                  das pendências com o mesmo motivo. Dá para reabrir depois em Ignoradas.
                </>
              )
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          id="ignore-form"
          className="grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (lines?.length && reason) onConfirm(lines, reason);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="ignore-reason">Motivo</Label>
            <OptionSelect
              id="ignore-reason"
              value={choice}
              onValueChange={(value) => value && setChoice(value)}
              options={options}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ignore-detail">{choice === OTHER_REASON ? "Explique" : "Observação (opcional)"}</Label>
            <Input
              id="ignore-detail"
              maxLength={150}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              required={choice === OTHER_REASON}
            />
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="ignore-form" disabled={pending || !reason}>
            {pending ? "Salvando…" : "Ignorar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MoveDialog({
  entry,
  accounts,
  pending,
  onClose,
  onConfirm,
}: {
  entry: OpenEntry | null;
  accounts: Option[];
  pending: boolean;
  onClose: () => void;
  onConfirm: (entry: OpenEntry, accountId: string) => void;
}) {
  const [accountId, setAccountId] = useState("");
  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setAccountId("");
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Trocar a conta do lançamento</DialogTitle>
          <DialogDescription>
            {entry && (
              <>
                “{entry.name}” (<span className="num">{brl(entry.totalCents)}</span>) sai desta conciliação e passa para
                a conta escolhida.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          id="move-form"
          className="grid gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (entry && accountId) onConfirm(entry, accountId);
          }}
        >
          <Label htmlFor="move-account">Nova conta</Label>
          <OptionSelect
            id="move-account"
            value={accountId}
            onValueChange={setAccountId}
            options={accounts}
            placeholder="Escolha a conta…"
          />
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="move-form" disabled={pending || !accountId}>
            {pending ? "Salvando…" : "Trocar conta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type BulkItem = { lineId: string; name: string; paymentMethodId: string };

/**
 * Cria um lançamento por linha selecionada, já conciliado. Rubrica automática pelo sinal
 * (entrada → 1 Receitas, saída → 2 Despesas); histórico e forma editáveis por linha.
 */
function BulkCreateDialog({
  lines,
  paymentMethods,
  pending,
  onClose,
  onConfirm,
}: {
  lines: OpenLine[] | null;
  paymentMethods: BoardData["paymentMethods"];
  pending: boolean;
  onClose: () => void;
  onConfirm: (items: BulkItem[]) => void;
}) {
  return (
    <Dialog
      open={lines !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-[min(56rem,calc(100%-2rem))] lg:max-w-[80vw]">
        {lines && (
          <BulkCreateForm
            key={lines.map((l) => l.id).join()}
            lines={lines}
            paymentMethods={paymentMethods}
            pending={pending}
            onClose={onClose}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

const BULK_BATCH = 500;
const BULK_VISIBLE = 300;

function BulkCreateForm({
  lines,
  paymentMethods,
  pending,
  onClose,
  onConfirm,
}: {
  lines: OpenLine[];
  paymentMethods: BoardData["paymentMethods"];
  pending: boolean;
  onClose: () => void;
  onConfirm: (items: BulkItem[]) => void;
}) {
  const [items, setItems] = useState<BulkItem[]>(() =>
    lines.map((line) => ({
      lineId: line.id,
      name: suggestedEntryName(line),
      paymentMethodId: guessPaymentMethod(line, paymentMethods) ?? "",
    })),
  );
  const [allMethod, setAllMethod] = useState("");
  const [showAll, setShowAll] = useState(false);
  const options = paymentMethods.filter((m) => m.active).map((m) => ({ value: m.id, label: m.name }));
  const update = (index: number, patch: Partial<BulkItem>) =>
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const isReady = (item: BulkItem) => !!item.paymentMethodId && item.name.trim().length >= 2;
  const ready = items.filter(isReady);
  const missing = items.length - ready.length;
  const income = lines.filter((l) => l.amountCents > 0).length;
  // por padrão, só as que faltam completar; as prontas ficam a um clique
  const rows = lines.map((line, index) => ({ line, index })).filter(({ index }) => showAll || !isReady(items[index]));
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready.length) onConfirm(ready);
      }}
    >
      <DialogHeader>
        <DialogTitle>
          Criar lançamentos a partir de {lines.length.toLocaleString("pt-BR")} {lines.length === 1 ? "linha" : "linhas"}{" "}
          do extrato
        </DialogTitle>
        <DialogDescription>
          Cada linha vira um lançamento já conciliado, com uma rubrica automática:
          {income > 0 && (
            <>
              {" "}
              {income} {income === 1 ? "entrada vai" : "entradas vão"} para <strong>1 Receitas</strong>
            </>
          )}
          {income > 0 && income < lines.length && " e"}
          {income < lines.length && (
            <>
              {" "}
              {lines.length - income} {lines.length - income === 1 ? "saída vai" : "saídas vão"} para{" "}
              <strong>2 Despesas</strong>
            </>
          )}
          . Depois, recategorize em Lançamentos › Detalhamento (filtrando pelas rubricas raiz).
        </DialogDescription>
      </DialogHeader>
      <p className="m-0 text-xs">
        <strong className="num">{ready.length.toLocaleString("pt-BR")}</strong>{" "}
        {ready.length === 1 ? "pronta" : "prontas"} (forma de pagamento sugerida)
        {missing > 0 && (
          <>
            {" "}
            · <strong className="num text-warning">{missing.toLocaleString("pt-BR")}</strong> sem forma de pagamento:
            completam aqui ou ficam selecionadas para depois
          </>
        )}
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="bulk-method">Forma de pagamento</Label>
        <div className="flex flex-wrap items-center gap-2">
          <OptionSelect
            id="bulk-method"
            className="w-56"
            value={allMethod}
            onValueChange={setAllMethod}
            options={options}
            placeholder="Escolha…"
          />
          <Button
            type="button"
            variant="outline"
            disabled={!allMethod || !missing}
            onClick={() =>
              setItems((current) =>
                current.map((item) => (item.paymentMethodId ? item : { ...item, paymentMethodId: allMethod })),
              )
            }
          >
            Aplicar às que faltam
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={!allMethod}
            onClick={() => setItems((current) => current.map((item) => ({ ...item, paymentMethodId: allMethod })))}
          >
            Aplicar a todas
          </Button>
          <Toggle variant="outline" className="ml-auto" pressed={showAll} onPressedChange={setShowAll}>
            Mostrar também as prontas
          </Toggle>
        </div>
      </div>
      {rows.length > 0 ? (
        <div className="max-h-[50vh] overflow-y-auto rounded-md border">
          <Table className="min-w-0 text-xs">
            <TableHeader className="sticky top-0 z-10">
              <TableRow>
                <TableHead className="px-2">Data</TableHead>
                <TableHead className="px-2">{ENTRY_NAME_LABEL}</TableHead>
                <TableHead className="px-2">Forma</TableHead>
                <TableHead className="px-2 text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, BULK_VISIBLE).map(({ line, index }) => (
                <TableRow key={line.id}>
                  <TableCell className="px-2 py-1 num whitespace-nowrap">{dateBR(line.date)}</TableCell>
                  <TableCell className="px-2 py-1">
                    <Input
                      aria-label={`${ENTRY_NAME_LABEL} da linha de ${dateBR(line.date)}`}
                      value={items[index].name}
                      maxLength={200}
                      title={line.description}
                      onChange={(event) => update(index, { name: event.target.value })}
                      aria-invalid={items[index].name.trim().length < 2 || undefined}
                    />
                  </TableCell>
                  <TableCell className="px-2 py-1">
                    <OptionSelect
                      aria-label={`Forma de pagamento da linha de ${dateBR(line.date)}`}
                      className="w-40"
                      value={items[index].paymentMethodId}
                      onValueChange={(value) => update(index, { paymentMethodId: value })}
                      options={options}
                      invalid={!items[index].paymentMethodId}
                    />
                  </TableCell>
                  <TableCell className="px-2 py-1 text-right">
                    <Amount cents={line.amountCents} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length > BULK_VISIBLE && (
            <p className="m-0 border-t px-2 py-1.5 text-xs text-muted-foreground">
              Mostrando {BULK_VISIBLE} de {rows.length.toLocaleString("pt-BR")}. Use “Aplicar às que faltam” para o
              restante.
            </p>
          )}
        </div>
      ) : (
        <p className="m-0 rounded-md border px-3 py-4 text-xs text-muted-foreground">
          Todas as linhas têm forma de pagamento sugerida. Marque “Mostrar também as prontas” para revisar.
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending || !ready.length}>
          {pending
            ? "Criando…"
            : missing
              ? `Criar ${ready.length.toLocaleString("pt-BR")} prontas (${missing.toLocaleString("pt-BR")} ficam para depois)`
              : `Criar ${ready.length.toLocaleString("pt-BR")} ${ready.length === 1 ? "lançamento" : "lançamentos"}`}
        </Button>
      </DialogFooter>
    </form>
  );
}
