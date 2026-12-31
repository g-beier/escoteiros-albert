import { redirect } from "next/navigation";
import { amountTone } from "@/components/finance/amount-tone";
import { canSeeFeeNames, financeHref } from "@/lib/finance/access";
import { upperCaseName } from "@geas/ui/lib/text";
import type { ReactNode } from "react";
import { Link } from "@geas/ui/components/link";
import { IconChevronRight } from "@tabler/icons-react";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import { AppHeader } from "@/components/finance/app-header";
import { NewEntryButton } from "@/components/finance/entries/entry-editor";
import { PageBody, PageHeader } from "@/components/finance/nav/page-header";
import { ChartSwatch, YearChart } from "@/components/finance/year-chart";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { MONTHS } from "@/lib/finance/export/period";
import { ALL_DATES, currentYear } from "@/lib/finance/filters";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import { dateBR, formatCents } from "@/lib/format";
import * as home from "@/lib/server/finance/home";
import { invoiceTotals } from "@/lib/server/finance/revenue-invoices";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Resumo" };

/** Linhas de "Últimos lançamentos"; o resto fica em Movimentações. */
const RECENT_SHOWN = 8;
/** Nomes e notas listados embaixo de cada pendência; o resto fica na tela de controle. */
const PENDING_SHOWN = 3;

/** Resumo do Financeiro, para prestar contas: uma pergunta por faixa (como foi o ano, onde está o dinheiro, o que falta resolver). */
export default async function FinanceSummary() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  if (!member.can("financeiro:ver-resumo")) redirect(financeHref(member) ?? "/");
  const canEdit = member.can("financeiro:lancar");
  const configures = member.can("financeiro:configurar");
  const seesEntries = member.can("financeiro:ver-lancamentos");
  const seesFees = member.can("mensalidades:ver");
  const seesFeeNames = canSeeFeeNames(member);
  const seesDebts = member.can("dividas:ver");
  const seesInvoices = seesEntries && member.can("recibos:ver");
  const year = currentYear();
  const today = todayInSaoPaulo();

  const [months, pendingDocs, accounts, recentRows, overdue, openDebts, invoiceGroups] = await Promise.all([
    home.yearMonths(db, groupId, year),
    seesEntries ? home.pendingDocuments(db, groupId) : 0,
    home.accountBalances(db, groupId, today),
    seesEntries ? home.recentEntries(db, groupId, today, { minimum: RECENT_SHOWN, limit: RECENT_SHOWN }) : [],
    home.overdueFees(db, groupId, year),
    seesDebts ? home.openDebtTotals(db, groupId) : { openCents: 0, debtors: 0 },
    seesInvoices ? invoiceTotals(db, groupId, year) : [],
  ]);
  const income = months.reduce((sum, m) => sum + m.income, 0);
  const expense = months.reduce((sum, m) => sum + m.expense, 0);
  const inAccounts = accounts.reduce((sum, a) => sum + (a.balanceCents ?? 0), 0);
  const pendingInvoiceGroups = invoiceGroups.filter((row) => row.pendingCents > 0);
  // Grupo começando: em vez de zeros, o primeiro passo.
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
  const yearRange = `de=${year}-01-01&ate=${year}-12-31`;
  const pendingInvoiceCents = pendingInvoiceGroups.reduce((sum, row) => sum + row.pendingCents, 0);

  return (
    <div className="shell">
      <AppHeader member={member} current="/financeiro" />
      <PageBody>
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
                accounts.length
                  ? member.can("extrato:conciliar") && (
                      <Link href="/financeiro/extrato/importar" className={buttonVariants({ variant: "outline" })}>
                        Importar extrato
                      </Link>
                    )
                  : configures && (
                      <Link href="/financeiro/configuracoes/contas" className={buttonVariants()}>
                        Cadastrar conta
                      </Link>
                    )
              }
            />
          </section>
        ) : (
          <Band
            id="year-title"
            title="Como foi o ano"
            description="Receitas e despesas realizadas"
            link={{ href: `/financeiro/lancamentos/realizado?ano=${year}`, label: "Realizado" }}
          >
            <ul className={FIGURES}>
              <Figure
                label={`Resultado de ${year}`}
                value={formatCents(income - expense)}
                negative={income < expense}
              />
              <Figure
                label={`Receitas em ${year}`}
                value={formatCents(income)}
                swatch={<ChartSwatch series="income" />}
                href={seesEntries ? `/financeiro/lancamentos/detalhamento?${yearRange}` : undefined}
              />
              <Figure
                label={`Despesas em ${year}`}
                value={formatCents(expense)}
                swatch={<ChartSwatch series="expense" />}
                href={seesEntries ? `/financeiro/lancamentos/detalhamento?${yearRange}` : undefined}
              />
            </ul>
            <div className="@container mt-6">
              <YearChart months={months} year={year} currentMonth={thisMonth} />
            </div>
            <details className="group mt-4">
              <summary className="-ml-1 inline-flex cursor-pointer list-none items-center gap-1 rounded-md text-sm font-semibold text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
                <IconChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
                Valores mês a mês
              </summary>
              <div className="mt-2 overflow-hidden surface">
                <Table className="w-auto min-w-full" aria-label="Mês a mês">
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
                    {monthRows.map((m) => (
                      <TableRow
                        key={m.label}
                        className={cn(m.income === 0 && m.expense === 0 && "text-muted-foreground")}
                      >
                        <TableCell>{m.label}</TableCell>
                        <TableCell className="text-right num">{formatCents(m.income)}</TableCell>
                        <TableCell className="text-right num">{formatCents(m.expense)}</TableCell>
                        <TableCell className={cn("text-right num font-semibold", m.balance < 0 && "text-expense")}>
                          {formatCents(m.balance)}
                        </TableCell>
                        <TableCell className={cn("text-right num", m.accumulated < 0 && "text-expense")}>
                          {formatCents(m.accumulated)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </details>
          </Band>
        )}

        <Band id="accounts-title" title="Onde está o dinheiro" description="Saldo de cada conta hoje">
          {accounts.length === 0 ? (
            <p className="m-0 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              Nenhuma conta ativa.
              {configures && !empty && (
                <Link href="/financeiro/configuracoes/contas" className={buttonVariants({ variant: "outline" })}>
                  Cadastrar conta
                </Link>
              )}
            </p>
          ) : (
            <ul className={FIGURES}>
              <Figure label="Total nas contas" value={formatCents(inAccounts)} negative={inAccounts < 0} />
              {accounts.map((account) => (
                <Figure
                  key={account.id}
                  label={account.name}
                  value={account.balanceCents === null ? "sem saldo" : formatCents(account.balanceCents)}
                  negative={(account.balanceCents ?? 0) < 0}
                  quiet={account.balanceCents === null}
                  detail={
                    account.balanceCents === null &&
                    account.openingDate &&
                    `Saldo inicial em ${dateBR(account.openingDate)}`
                  }
                  href={
                    seesEntries
                      ? `/financeiro/lancamentos/movimentacoes?conta=${account.id}&de=${ALL_DATES}`
                      : undefined
                  }
                />
              ))}
            </ul>
          )}
        </Band>

        <Band id="pending-title" title="O que falta resolver" description="Cobranças e documentos">
          <ul className={cn(FIGURES, "max-sm:grid-cols-1")}>
            <Figure
              label="Mensalidades atrasadas"
              value={
                overdue.length > 0
                  ? `${overdue.length} ${overdue.length === 1 ? "associado" : "associados"}`
                  : "Nenhuma"
              }
              quiet={overdue.length === 0}
              href={seesFees ? "/financeiro/mensalidades/controle?atrasados=1" : undefined}
              count={seesFeeNames ? overdue.length : 0}
            >
              {(seesFeeNames ? overdue : []).slice(0, PENDING_SHOWN).map(({ associate, overdue: count }) => (
                <PendingRow
                  key={associate.id}
                  href={
                    associate.section
                      ? `/financeiro/mensalidades/controle?${new URLSearchParams({ secao: associate.section })}`
                      : "/financeiro/mensalidades/controle"
                  }
                  label={upperCaseName(associate.name)}
                  value={`${count} ${count === 1 ? "mês" : "meses"}`}
                />
              ))}
            </Figure>
            {seesDebts && (
              <Figure
                label="Valores em aberto"
                value={openDebts.openCents > 0 ? formatCents(openDebts.openCents) : "Nenhum"}
                quiet={openDebts.openCents === 0}
                detail={
                  openDebts.debtors > 0 && `${openDebts.debtors} ${openDebts.debtors === 1 ? "devedor" : "devedores"}`
                }
                href="/financeiro/mensalidades/devedores"
              />
            )}
            {seesEntries && (
              <Figure
                label="Documentos pendentes"
                value={pendingDocs > 0 ? String(pendingDocs) : "Nenhum"}
                quiet={pendingDocs === 0}
                detail={pendingDocs > 0 && "Lançamentos sem documento na pasta"}
                href={
                  pendingDocs > 0 ? `/financeiro/lancamentos/movimentacoes?pasta=pendente&de=${ALL_DATES}` : undefined
                }
              />
            )}
            {seesInvoices && (
              <Figure
                label="Notas fiscais pendentes"
                value={pendingInvoiceGroups.length > 0 ? formatCents(pendingInvoiceCents) : "Nenhuma"}
                quiet={pendingInvoiceGroups.length === 0}
                count={pendingInvoiceGroups.length}
                href={`/financeiro/comprovantes?ano=${year}`}
              >
                {pendingInvoiceGroups.slice(0, PENDING_SHOWN).map((row) => (
                  <PendingRow
                    key={`${row.month}:${row.scopeId}`}
                    href={`/financeiro/comprovantes?ano=${year}#nota-${row.month}-${row.scopeId}`}
                    label={`${MONTHS[Number(row.month.slice(5, 7)) - 1].slice(0, 3)} · ${row.label}`}
                    value={formatCents(row.pendingCents)}
                  />
                ))}
              </Figure>
            )}
          </ul>
        </Band>

        {!empty && seesEntries && (
          <Band
            id="recent-title"
            title="Últimos lançamentos"
            link={{ href: "/financeiro/lancamentos/movimentacoes", label: "Ver todos" }}
          >
            {recentRows.length === 0 ? (
              <p className="m-0 text-sm text-muted-foreground">Nenhum lançamento ainda.</p>
            ) : (
              <ul className="m-0 -my-2 list-none p-0">
                {recentRows.map((r) => (
                  <li key={r.entry_id} className="border-t first:border-t-0">
                    <Link
                      href={`/financeiro/lancamentos/${r.entry_id}`}
                      className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:min-h-11"
                    >
                      <span className="w-20 shrink-0 num text-muted-foreground">{dateBR(r.entry_date)}</span>
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                      <span className={cn("shrink-0 num font-semibold", amountTone(r.total_cents))}>
                        {formatCents(r.total_cents)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Band>
        )}
      </PageBody>
    </div>
  );
}

/** As mesmas quatro colunas em todas as faixas, para os números alinharem de cima a baixo. */
const FIGURES = "m-0 grid list-none grid-cols-2 gap-x-6 gap-y-5 p-0 lg:grid-cols-4";

/** Faixa do Resumo: a pergunta à esquerda, a resposta à direita; em tela menor, uma embaixo da outra. */
function Band({
  id,
  title,
  description,
  link,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-4 border-t pt-5 pb-2 lg:grid-cols-[13rem_minmax(0,1fr)]"
    >
      <header className="flex items-start justify-between gap-3 lg:flex-col lg:justify-start lg:gap-1">
        <div>
          <h2 id={id} className="m-0 text-base font-semibold">
            {title}
          </h2>
          {description && <p className="m-0 text-xs text-muted-foreground">{description}</p>}
        </div>
        {link && (
          <Link
            href={link.href}
            className="inline-flex shrink-0 items-center text-sm font-semibold text-primary hover:underline pointer-coarse:min-h-11"
          >
            {link.label}
          </Link>
        )}
      </header>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** Número de uma faixa; com `href`, rótulo e valor são o link. `quiet` = nada a resolver; `children` = as primeiras linhas. */
function Figure({
  label,
  value,
  negative = false,
  quiet = false,
  swatch,
  detail,
  href,
  children,
  count = 0,
}: {
  label: string;
  value: string;
  negative?: boolean;
  quiet?: boolean;
  swatch?: ReactNode;
  detail?: ReactNode;
  href?: string;
  children?: ReactNode[];
  /** Total de linhas da pendência: o que não coube vira "mais N". */
  count?: number;
}) {
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
        {swatch}
        <span className="truncate" title={label}>
          {label}
        </span>
      </span>{" "}
      <span
        className={cn(
          "block num text-xl leading-7",
          quiet ? "text-muted-foreground" : "font-semibold",
          negative && "text-expense",
        )}
      >
        {value}
      </span>
      {detail && <span className="block text-xs text-muted-foreground">{detail}</span>}
    </>
  );
  return (
    <li className="min-w-0">
      {href ? (
        <Link
          href={href}
          className="-mx-2 -my-1 block rounded-md px-2 py-1 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {body}
        </Link>
      ) : (
        body
      )}
      {children && children.length > 0 && (
        <ul className="m-0 mt-2 list-none p-0">
          {children}
          {count > children.length && (
            <li className="py-1 text-xs text-muted-foreground">mais {count - children.length}</li>
          )}
        </ul>
      )}
    </li>
  );
}

/** Uma das primeiras linhas de uma pendência. */
function PendingRow({ href, label, value }: { href: string; label: string; value: string }) {
  return (
    <li>
      <Link
        href={href}
        className="-mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none pointer-coarse:min-h-11"
      >
        <span className="min-w-0 truncate" title={label}>
          {label}
        </span>
        <span className="shrink-0 num text-muted-foreground">{value}</span>
      </Link>
    </li>
  );
}
