import { notFound } from "next/navigation";
import { AppHeader } from "@/components/finance/app-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import {
  ReconciliationBoard,
  type BoardData,
  type LinkSet,
} from "@/components/finance/reconciliation/reconciliation-board";
import {
  ReconciliationFilters,
  ReconciliationPeriod,
} from "@/components/finance/reconciliation/reconciliation-filters";
import {
  byDateThenAmount,
  closingCheck,
  defaultPeriod,
  monthLabel,
  monthOf,
  parsePeriod,
  reconciliationHref,
  suggestMatches,
  type OpenEntry,
  type OpenLine,
} from "@/lib/finance/reconciliation";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { pageSession } from "@/lib/server/session";
import { extratoCrumbs, ExtratoTabs, HowItWorks, PAGE_BODY, PageHeader } from "@/components/finance/nav/page-header";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import * as reconciliation from "@/lib/server/finance/reconciliation";
import type { LinkRow } from "@/lib/server/finance/reconciliation";
import { PLACEHOLDER_ACCOUNT_NAME } from "@/lib/finance/accounts";

export const metadata = { title: "Conciliação · GEAS Financeiro" };

type RawParams = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

type LineRow = reconciliation.LineRow;
type EntryRow = reconciliation.EntryRow;
const { LIMIT } = reconciliation;

export default async function ReconciliationPage({ searchParams }: { searchParams: Promise<RawParams> }) {
  const params = await searchParams;
  const { user, member: membership } = await pageSession();
  if (!membership) return <SetupNeeded email={user.email} />;
  const { db, groupId } = membership;
  if (!membership.can("extrato:conciliar")) notFound();

  const { accounts, error: accountError } = await reconciliation.accounts(db, groupId);
  // Só contas com extrato bancário, as mesmas da importação: Caixa e "A definir" não recebem extrato.
  const statementAccounts = accounts.filter((a) => a.kind !== "caixa" && a.name !== PLACEHOLDER_ACCOUNT_NAME);
  const requested = first(params.conta);
  const lastImported = requested ? null : await reconciliation.lastImportAccount(db, groupId);
  const account =
    statementAccounts.find((a) => a.id === requested) ??
    statementAccounts.find((a) => a.id === lastImported) ??
    statementAccounts.find((a) => a.active) ??
    statementAccounts[0];

  const header = <AppHeader member={membership} current="/financeiro/extrato/conciliar" />;
  if (!account) {
    return (
      <div className="shell">
        {header}
        <main id="conteudo" tabIndex={-1} className={PAGE_BODY}>
          <PageHeader
            title="Extrato"
            crumbs={extratoCrumbs("conciliar")}
            tabs={<ExtratoTabs current="conciliar" />}
            description={
              accountError ? (
                `Não foi possível carregar as contas: ${accountError}`
              ) : (
                <>
                  Cadastre a conta do banco em{" "}
                  <Link href="/financeiro/configuracoes/contas" className="underline">
                    Configurações › Contas
                  </Link>{" "}
                  e importe o extrato dela para conciliar.
                </>
              )
            }
          />
        </main>
      </div>
    );
  }

  // Sem período na URL: o mês da linha aberta mais antiga, senão o da última importação, senão o atual.
  const explicitPeriod = first(params.de) || first(params.ate);
  const period = explicitPeriod
    ? parsePeriod(first(params.de), first(params.ate))
    : defaultPeriod(await reconciliation.accountState(db, account.id, null));
  const state = await reconciliation.accountState(db, account.id, period);
  const elsewhere =
    state.openOutside > 0 && state.firstOpenOutside
      ? {
          count: state.openOutside,
          label: monthLabel(monthOf(state.firstOpenOutside)),
          href: reconciliationHref({ conta: account.id, ...monthOf(state.firstOpenOutside) }),
        }
      : null;

  // Lançamentos digitados sem conta ("A definir") também são candidatos; ao vincular, vão para esta conta.
  const placeholder = accounts.find((a) => a.name === PLACEHOLDER_ACCOUNT_NAME && a.id !== account.id);
  const entryAccounts = placeholder ? [account.id, placeholder.id] : [account.id];
  const {
    lines: lineRows,
    entries: entryRows,
    links,
    rejections,
    imports,
    methods,
    error: loadError,
  } = await reconciliation.board(db, groupId, account.id, entryAccounts, period);
  const toLine = (l: LineRow): OpenLine => ({
    id: l.id,
    date: l.line_date,
    time: l.line_time,
    amountCents: Number(l.amount_cents),
    description: l.description,
    kind: l.kind,
    counterparty: l.counterparty,
    externalId: l.external_id,
    trnType: l.trn_type,
  });
  const toEntry = (e: EntryRow): OpenEntry => ({
    id: e.entry_id,
    date: e.entry_date,
    totalCents: Number(e.total_cents),
    name: e.name,
    paymentMethodName: e.payment_method_name,
    unassigned: e.account_id !== account.id,
  });
  // linhas na ordem do extrato, como vieram da consulta (data, hora do banco, ordem no arquivo)
  const openLines = lineRows.filter((l) => l.status === "aberta").map(toLine);
  const openEntries = entryRows
    .filter((e) => !e.outside_statement)
    .map(toEntry)
    .sort(
      byDateThenAmount(
        (e) => e.date,
        (e) => e.totalCents,
      ),
    );
  const rejectionPairs = rejections.map((r) => ({ lineId: r.statement_line_id, entryId: r.ledger_entry_id }));

  const linkSets = new Map<string, LinkSet>();
  for (const link of links as LinkRow[]) {
    const set = linkSets.get(link.link_set_id) ?? { id: link.link_set_id, lines: [], entries: [] };
    if (!set.lines.some((l) => l.id === link.statement_line_id)) {
      set.lines.push({
        id: link.statement_line_id,
        date: link.line_date,
        time: link.line_time,
        amountCents: Number(link.line_amount_cents),
        description: link.line_description,
        kind: link.line_kind,
        counterparty: link.line_counterparty,
      });
    }
    if (!set.entries.some((e) => e.id === link.ledger_entry_id)) {
      set.entries.push({
        id: link.ledger_entry_id,
        date: link.entry_date,
        totalCents: Number(link.entry_total_cents),
        name: link.entry_name,
      });
    }
    linkSets.set(link.link_set_id, set);
  }

  const data: BoardData = {
    accountId: account.id,
    accountName: account.name,
    elsewhere,
    hasImports: state.hasImports,
    returnQuery: new URLSearchParams({ conta: account.id, de: period.from, ate: period.to }).toString(),
    lines: openLines,
    entries: openEntries,
    suggestions: suggestMatches(openLines, openEntries, rejectionPairs),
    ignored: lineRows
      .filter((l) => l.status === "ignorada")
      .map((l) => ({ ...toLine(l), reason: l.ignored_reason ?? "" })),
    outside: entryRows.filter((e) => e.outside_statement && e.account_id === account.id).map(toEntry),
    paymentMethods: methods as BoardData["paymentMethods"],
    linked: [...linkSets.values()],
    otherAccounts: accounts
      .filter((a) => a.active && a.id !== account.id && a.name !== PLACEHOLDER_ACCOUNT_NAME)
      .map((a) => ({ value: a.id, label: a.name })),
    closing: closingCheck(
      period,
      imports.map((i) => ({
        periodFrom: i.period_from,
        periodTo: i.period_to,
        openingCents: i.opening_balance_cents === null ? null : Number(i.opening_balance_cents),
        closingCents: i.closing_balance_cents === null ? null : Number(i.closing_balance_cents),
      })),
      { openingBalanceCents: Number(account.opening_balance_cents), openingDate: account.opening_date },
      lineRows.map((l) => ({
        date: l.line_date,
        amountCents: Number(l.amount_cents),
        status: l.status,
        ignoredReason: l.ignored_reason,
      })),
    ),
    truncated: lineRows.length >= LIMIT || entryRows.length >= LIMIT,
  };

  return (
    <div className="shell">
      {header}
      <main id="conteudo" tabIndex={-1} className={cn(PAGE_BODY, "pb-28")}>
        <PageHeader
          title="Extrato"
          crumbs={extratoCrumbs("conciliar")}
          tabs={<ExtratoTabs current="conciliar" accountId={account.id} />}
          actions={
            <>
              <ReconciliationPeriod accountId={account.id} from={period.from} to={period.to} />
              <HowItWorks />
            </>
          }
          description="Ligue cada linha do extrato do banco ao lançamento correspondente, até o período fechar."
        >
          <ReconciliationFilters
            key={`${account.id}|${period.from}|${period.to}`}
            accounts={statementAccounts.map((a) => ({ value: a.id, label: a.active ? a.name : `${a.name} (inativa)` }))}
            accountId={account.id}
            from={period.from}
            to={period.to}
          />
        </PageHeader>
        {loadError && (
          <Alert variant="destructive">
            <AlertDescription>Não foi possível carregar a conciliação: {loadError}</AlertDescription>
          </Alert>
        )}
        <ReconciliationBoard data={data} canEdit />
      </main>
    </div>
  );
}
