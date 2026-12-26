import { upperCaseName } from "@geas/ui/lib/text";
import type { CSSProperties } from "react";
import { Link } from "@geas/ui/components/link";
import { IconFolderExclamation } from "@tabler/icons-react";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { ListCard, StatCard as Stat } from "@geas/ui/components/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { AppHeader } from "@/components/finance/app-header";
import { NewEntryButton } from "@/components/finance/entries/entry-editor";
import { PAGE_BODY, PageHeader } from "@/components/finance/nav/page-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { MONTHS } from "@/lib/finance/export/period";
import { ALL_DATES, currentYear } from "@/lib/finance/filters";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import { dateBR, formatCents } from "@/lib/format";
import * as home from "@/lib/server/finance/home";
import { invoiceTotals } from "@/lib/server/finance/revenue-invoices";
import { pageSession } from "@/lib/server/session";

/** Resumo do Financeiro: o ano em números, saldo das contas, valores em aberto (Devedores), mês a mês, últimos lançamentos e mensalidades atrasadas. */
export default async function FinanceSummary() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const canEdit = member.finance.canWrite;
  const year = currentYear();
  const today = todayInSaoPaulo();

  const [months, pendingDocs, accounts, recentRows, overdue, openDebts, invoiceGroups] = await Promise.all([
    home.yearMonths(db, groupId, year),
    home.pendingDocuments(db, groupId),
    home.accountBalances(db, groupId, today),
    home.recentEntries(db, groupId, today),
    home.overdueFees(db, groupId, year),
    home.openDebtTotals(db, groupId),
    invoiceTotals(db, groupId, year),
  ]);
  const income = months.reduce((sum, m) => sum + m.income, 0);
  const expense = months.reduce((sum, m) => sum + m.expense, 0);
  const inAccounts = accounts.reduce((sum, a) => sum + (a.balanceCents ?? 0), 0);
  const pendingInvoiceGroups = invoiceGroups.filter((row) => row.pendingCents > 0);
  // Grupo começando: em vez de seis R$ 0,00, o primeiro passo.
  const empty = recentRows.length === 0 && income === 0 && expense === 0 && inAccounts === 0;
  // meses até o atual, ou meses com movimento (se houver lançamentos futuros)
  const thisMonth = Number(today.slice(5, 7));
  const lastMonth = Math.max(thisMonth, ...months.map((m, i) => (m.income || m.expense ? i + 1 : 0)));
  const monthRows = months.slice(0, lastMonth).map((m, i) => ({
    label: MONTHS[i],
    ...m,
    balance: m.income - m.expense,
    accumulated: months.slice(0, i + 1).reduce((sum, x) => sum + x.income - x.expense, 0),
  }));
  // No desktop largo, Contas e Mensalidades atrasadas dividem uma coluna; Mês a mês fica inteiro em outra.
  const yearRange = `de=${year}-01-01&ate=${year}-12-31`;
  const overdueCard = (
    <ListCard
      title={overdue.length > 0 ? `Mensalidades atrasadas (${overdue.length})` : "Mensalidades atrasadas"}
      titleId="overdue-title"
      href="/financeiro/mensalidades/controle?atrasados=1"
      linkLabel="Controle"
      empty={`Nenhuma mensalidade atrasada em ${year}.`}
    >
      {overdue.length > 0 && (
        <ul className="relative m-0 max-h-96 list-none overflow-auto overscroll-contain p-0">
          {overdue.map(({ associate, overdue: count }) => (
            <li key={associate.id} className="border-t first:border-t-0">
              <Link
                href={
                  associate.section
                    ? `/financeiro/mensalidades/controle?${new URLSearchParams({ secao: associate.section })}`
                    : "/financeiro/mensalidades/controle"
                }
                className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted"
              >
                <span className="min-w-0 flex-1 truncate">
                  {upperCaseName(associate.name)}
                  {associate.section && <span className="text-muted-foreground"> · {associate.section}</span>}
                </span>
                <span
                  className="min-w-7 shrink-0 rounded-full bg-destructive-soft px-2 py-0.5 text-center num font-semibold text-destructive"
                  title={`${count} ${count === 1 ? "mês atrasado" : "meses atrasados"}`}
                >
                  {count} <span className="sr-only">{count === 1 ? "mês atrasado" : "meses atrasados"}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </ListCard>
  );

  return (
    // Desktop largo: a tela cabe na janela, em vez de a página inteira rolar poucos pixels. As caixas mantêm a altura
    // do conteúdo; só as listas longas rolam por dentro.
    <div className={cn("shell", !empty && "xl:flex xl:h-dvh xl:flex-col xl:overflow-visible")}>
      <AppHeader member={member} current="/financeiro" />
      <main
        id="conteudo"
        tabIndex={-1}
        className={cn(PAGE_BODY, !empty && "xl:min-h-0 xl:flex-1", !empty && "xl:grid-rows-[auto_auto_minmax(0,1fr)]")}
      >
        <PageHeader
          title={`Resumo de ${year}`}
          crumbs={[{ label: `Resumo de ${year}` }]}
          actions={<>{canEdit && <NewEntryButton returnHref="" />}</>}
        />

        {empty ? (
          <section aria-label="Primeiros passos" className="surface">
            <EmptyState
              className="py-10"
              title={accounts.length ? `Nenhum lançamento em ${year} ainda.` : "Nenhuma conta cadastrada."}
              description={
                accounts.length
                  ? "Registre as receitas e despesas em Novo lançamento, ou importe o extrato do banco (OFX) e crie os lançamentos pela conciliação. Os totais do ano aparecem aqui."
                  : "Comece pelas contas do grupo (banco, caixa). Depois os lançamentos entram nelas e os totais do ano aparecem aqui."
              }
              action={
                canEdit &&
                (accounts.length ? (
                  member.finance.canReview && (
                    <Link href="/financeiro/extrato/importar" className={buttonVariants({ variant: "outline" })}>
                      Importar extrato
                    </Link>
                  )
                ) : (
                  <Link href="/financeiro/configuracoes/contas" className={buttonVariants()}>
                    Cadastrar conta
                  </Link>
                ))
              }
            />
          </section>
        ) : (
          <section aria-label="Totais" className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Stat
              label="Saldo nas contas hoje"
              value={formatCents(inAccounts)}
              tone={inAccounts < 0 ? "destructive" : "neutral"}
            />
            <Stat
              label={`Receitas em ${year}`}
              value={formatCents(income)}
              tone="success"
              href={`/financeiro/lancamentos/detalhamento?${yearRange}`}
            />
            <Stat
              label={`Despesas em ${year}`}
              value={formatCents(expense)}
              tone="destructive"
              href={`/financeiro/lancamentos/detalhamento?${yearRange}`}
            />
            <Stat
              label={`Resultado de ${year}`}
              value={formatCents(income - expense)}
              tone={income - expense < 0 ? "destructive" : "neutral"}
            />
            <Stat
              label={
                openDebts.debtors > 0
                  ? `Valores em aberto (${openDebts.debtors} ${openDebts.debtors === 1 ? "devedor" : "devedores"})`
                  : "Valores em aberto"
              }
              value={formatCents(openDebts.openCents)}
              tone={openDebts.openCents > 0 ? "warning" : "neutral"}
              href="/financeiro/mensalidades/devedores"
            />
            <Stat
              label="Documentos pendentes"
              value={String(pendingDocs)}
              tone={pendingDocs > 0 ? "warning" : "neutral"}
              href={
                pendingDocs > 0 ? `/financeiro/lancamentos/movimentacoes?pasta=pendente&de=${ALL_DATES}` : undefined
              }
              icon={pendingDocs > 0 && <IconFolderExclamation className="size-5" aria-hidden />}
            />
          </section>
        )}

        {/* Sem movimento no ano, Mês a mês e Últimos lançamentos seriam só zeros: ficam as contas e as mensalidades. */}
        <div
          className={cn(
            "grid items-start gap-5 lg:gap-x-3",
            empty
              ? "md:grid-cols-2"
              : "lg:grid-cols-[minmax(calc(33.333333%_-_0.5rem),auto)_minmax(0,1fr)] xl:grid-cols-[minmax(calc(16.666667%_-_0.625rem),auto)_minmax(0,1fr)_minmax(0,1fr)]",
          )}
        >
          <div
            className="grid content-start gap-5 xl:flex xl:min-h-0 xl:flex-col"
            // altura natural do cartão de Contas (cabeçalho + uma linha por conta): é a base do flex, e ele encolhe até
            // CONTAS_MIN rolando por dentro quando a janela é baixa
            style={{ "--accounts-height": `${43 + Math.max(accounts.length, 1) * 37}px` } as CSSProperties}
          >
            <ListCard
              title="Contas"
              titleId="accounts-title"
              className="xl:min-h-32 xl:flex-[0_1_var(--accounts-height)]"
            >
              {accounts.length === 0 ? (
                <EmptyState
                  title="Nenhuma conta ativa."
                  action={
                    canEdit && (
                      <Link href="/financeiro/configuracoes/contas" className={buttonVariants({ variant: "outline" })}>
                        Cadastrar conta
                      </Link>
                    )
                  }
                />
              ) : (
                <ul className="relative m-0 list-none overscroll-contain p-0 xl:min-h-0 xl:flex-1 xl:overflow-auto xl:[contain:size]">
                  {accounts.map((account) => (
                    <li key={account.id} className="border-t first:border-t-0">
                      <Link
                        href={`/financeiro/lancamentos/movimentacoes?conta=${account.id}&de=${ALL_DATES}`}
                        className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted"
                      >
                        <span className="min-w-0 flex-1 truncate">{account.name}</span>
                        {account.balanceCents === null ? (
                          <span
                            className="text-muted-foreground"
                            title={account.openingDate ? `Saldo inicial em ${dateBR(account.openingDate)}` : undefined}
                          >
                            sem saldo
                          </span>
                        ) : (
                          <span
                            className={cn("shrink-0 num font-semibold", account.balanceCents < 0 && "text-destructive")}
                          >
                            {formatCents(account.balanceCents)}
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </ListCard>

            {!empty && overdueCard}
          </div>

          {!empty && (
            <ListCard title="Mês a mês" titleId="monthly-title" className="xl:shrink-0">
              <Table className="w-auto min-w-full" aria-labelledby="monthly-title">
                <TableHeader>
                  <TableRow>
                    <TableHead>Mês</TableHead>
                    <TableHead className="text-right">Receitas</TableHead>
                    <TableHead className="text-right">Despesas</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead className="text-right">Acumulado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthRows.map((m) => {
                    const quiet = m.income === 0 && m.expense === 0;
                    return (
                      <TableRow key={m.label} className={cn("h-8", quiet && "text-muted-foreground")}>
                        <TableCell>{m.label}</TableCell>
                        <TableCell className={cn("text-right num", !quiet && "text-success")}>
                          {formatCents(m.income)}
                        </TableCell>
                        <TableCell className={cn("text-right num", !quiet && "text-destructive")}>
                          {formatCents(m.expense)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right num",
                            !quiet && "font-semibold",
                            m.balance < 0 && "text-destructive",
                          )}
                        >
                          {formatCents(m.balance)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right num text-muted-foreground",
                            m.accumulated < 0 && "text-destructive",
                          )}
                        >
                          {formatCents(m.accumulated)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ListCard>
          )}

          {/* No desktop, as listas rolam dentro dos cartões e não determinam a altura mínima da linha. */}
          {!empty && (
            <div className="grid gap-5 lg:max-xl:col-span-2">
              <ListCard
                title="Últimos lançamentos"
                titleId="recent-title"
                href="/financeiro/lancamentos/movimentacoes"
                empty="Nenhum lançamento ainda."
              >
                {recentRows.length > 0 && (
                  <ul className="relative m-0 max-h-96 list-none overflow-auto overscroll-contain p-0">
                    {recentRows.map((r) => (
                      <li key={r.entry_id} className="border-t first:border-t-0">
                        <Link
                          href={`/financeiro/lancamentos/${r.entry_id}`}
                          className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted"
                        >
                          <span className="w-20 shrink-0 num text-muted-foreground">{dateBR(r.entry_date)}</span>
                          <span className="min-w-0 flex-1 truncate">{r.name}</span>
                          <span
                            className={cn(
                              "shrink-0 num font-semibold",
                              r.total_cents < 0 ? "text-destructive" : "text-success",
                            )}
                          >
                            {formatCents(r.total_cents)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </ListCard>
              {pendingInvoiceGroups.length > 0 && (
                <ListCard
                  title={`Notas fiscais pendentes (${pendingInvoiceGroups.length})`}
                  titleId="pending-invoices-title"
                  href={`/financeiro/comprovantes?ano=${year}`}
                  linkLabel="Controle"
                  className="xl:min-h-0"
                >
                  {/* colunas comuns a todas as linhas (subgrid): o mês ocupa a largura do mais longo, sem encostar no rótulo */}
                  <ul className="relative m-0 grid max-h-40 list-none grid-cols-[max-content_minmax(0,1fr)_max-content] gap-x-3 overflow-auto overscroll-contain p-0">
                    {pendingInvoiceGroups.map((row) => (
                      <li
                        key={`${row.month}:${row.scopeId}`}
                        className="col-span-3 grid grid-cols-subgrid border-t first:border-t-0"
                      >
                        <Link
                          href={`/financeiro/comprovantes?ano=${year}#nota-${row.month}-${row.scopeId}`}
                          className="col-span-3 grid grid-cols-subgrid items-baseline px-4 py-2 text-sm hover:bg-muted"
                        >
                          <span className="whitespace-nowrap text-muted-foreground">
                            {MONTHS[Number(row.month.slice(5, 7)) - 1]}
                          </span>
                          <span className="min-w-0 truncate" title={row.label}>
                            {row.label}
                          </span>
                          <span className="text-right num font-semibold whitespace-nowrap text-caution">
                            {formatCents(row.pendingCents)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </ListCard>
              )}
            </div>
          )}

          {empty && overdueCard}
        </div>
      </main>
    </div>
  );
}
