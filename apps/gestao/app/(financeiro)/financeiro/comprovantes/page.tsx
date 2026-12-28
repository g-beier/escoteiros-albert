import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconFileInvoice, IconReceiptOff } from "@tabler/icons-react";
import { RevenueInvoices } from "@/components/finance/receipts/revenue-invoices";
import { invoicesForYear, invoiceTotals, invoiceYears } from "@/lib/server/finance/revenue-invoices";
import { AppHeader } from "@/components/finance/app-header";
import { PageBody, PageHeader } from "@/components/finance/nav/page-header";
import { PendingDonations } from "@/components/finance/receipts/pending-donations";
import { ReceiptsTable } from "@/components/finance/receipts/receipts";
import { YearSelect } from "@/components/shell/year-select";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { currentYear } from "@/lib/finance/filters";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import { formatCents } from "@/lib/format";
import * as receipts from "@/lib/server/finance/receipts";
import { pageMember } from "@/lib/server/session";
import { notFound } from "next/navigation";

export const metadata = { title: "Comprovantes · GEAS Financeiro" };

/**
 * Recibos do ano (`?ano=`): de doação (emitidos em lançamentos de receita) e de pagamento (em despesas), cada tipo com a
 * própria numeração.
 */
export default async function ReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; notas?: string }>;
}) {
  const member = await pageMember();
  if (!member.can("recibos:ver")) notFound();
  const canIssue = member.can("recibos:emitir");
  // notas e doações sem recibo são lidas dos lançamentos
  const seesEntries = member.can("financeiro:ver-lancamentos");
  const { db, groupId } = member;
  const thisYear = currentYear();
  const params = await searchParams;
  const requested = Number(params.ano);
  const year = Number.isInteger(requested) && requested >= 2000 && requested <= 2100 ? requested : thisYear;
  const [list, withReceipts, pending, signature, totals, invoices, invoiceReferenceYears] = await Promise.all([
    receipts.listForYear(db, groupId, year),
    receipts.years(db, groupId),
    receipts.pending(db, groupId),
    canIssue ? receipts.currentSignature(db, groupId) : null,
    invoiceTotals(db, groupId, year),
    invoicesForYear(db, groupId, year),
    invoiceYears(db, groupId),
  ]);
  const years = [...new Set([thisYear, year, ...withReceipts, ...invoiceReferenceYears])].sort((a, b) => b - a);
  const kinds = (["doacao", "pagamento"] as const)
    .map((kind) => {
      const valid = list.filter((r) => r.kind === kind && !r.canceledAt);
      return { kind, count: valid.length, total: valid.reduce((sum, r) => sum + r.amountCents, 0) };
    })
    .filter((k) => k.count > 0);
  const issued = [...list].sort(
    (a, b) => b.receivedOn.localeCompare(a.receivedOn) || a.kind.localeCompare(b.kind) || b.number - a.number,
  );
  const openInvoices = totals.filter((row) => row.pendingCents !== 0).length;
  const baseHref = year === thisYear ? "/financeiro/comprovantes" : `/financeiro/comprovantes?ano=${year}`;

  return (
    <div className="shell">
      <AppHeader member={member} current="/financeiro/comprovantes" />
      <PageBody className="gap-4">
        <PageHeader
          title="Comprovantes"
          crumbs={[{ label: "Comprovantes" }]}
          actions={
            <YearSelect
              year={year}
              links={years.map((y) => ({
                year: y,
                href: y === thisYear ? "/financeiro/comprovantes" : `/financeiro/comprovantes?ano=${y}`,
              }))}
            />
          }
          description="Notas fiscais das receitas e recibos de doação e de pagamento emitidos pelo grupo."
          notices={
            pending.length > 0 || openInvoices > 0 ? (
              <>
                {pending.length > 0 && (
                  <AttentionLink href="#sem-recibo" icon={<IconReceiptOff aria-hidden />}>
                    {pending.length} {pending.length === 1 ? "doação sem recibo" : "doações sem recibo"}
                  </AttentionLink>
                )}
                {openInvoices > 0 && (
                  <AttentionLink href="#notas" icon={<IconFileInvoice aria-hidden />}>
                    {openInvoices} {openInvoices === 1 ? "nota fiscal a conferir" : "notas fiscais a conferir"}
                  </AttentionLink>
                )}
              </>
            ) : undefined
          }
        />
        {pending.length > 0 && (
          <PendingDonations
            items={pending}
            today={todayInSaoPaulo()}
            canEdit={canIssue}
            signatureReady={signature !== null}
          />
        )}
        {seesEntries && (
          <RevenueInvoices
            year={year}
            totals={totals}
            invoices={invoices}
            showAll={params.notas === "todas"}
            baseHref={baseHref}
          />
        )}
        <SectionCard aria-labelledby="recibos-emitidos">
          <SectionHeader
            title={`Recibos emitidos em ${year}`}
            titleId="recibos-emitidos"
            description={
              kinds.length ? (
                kinds.map(({ kind, count, total }, index) => (
                  <span key={kind}>
                    {index > 0 && " · "}
                    {count} de {kind === "doacao" ? "doação" : "pagamento"},{" "}
                    <span className="num font-semibold text-foreground">{formatCents(total)}</span>
                  </span>
                ))
              ) : (
                <>Emita no lançamento: recibo de doação nas receitas, de pagamento nas despesas.</>
              )
            }
          />
          {issued.length > 0 ? (
            <ReceiptsTable
              receipts={seesEntries ? issued : issued.map((receipt) => ({ ...receipt, entryId: null }))}
              canEdit={canIssue}
              showEntry
              caption={`Recibos emitidos em ${year}`}
            />
          ) : (
            <p className="m-0 px-4 py-3 text-sm text-muted-foreground">Nenhum recibo emitido em {year}.</p>
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
