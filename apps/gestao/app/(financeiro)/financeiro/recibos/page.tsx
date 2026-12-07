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
export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const member = await pageMember();
  if (!member.finance.canRead) notFound();
  const { db, groupId } = member;
  const thisYear = currentYear();
  const requested = Number((await searchParams).ano);
  const year = Number.isInteger(requested) && requested >= 2000 && requested <= 2100 ? requested : thisYear;
  const [list, withReceipts, pending, signature, totals, invoices, invoiceReferenceYears] = await Promise.all([
    receipts.listForYear(db, groupId, year),
    receipts.years(db, groupId),
    receipts.pending(db, groupId),
    member.finance.canReview ? receipts.currentSignature(db, groupId) : null,
    invoiceTotals(db, groupId, year),
    invoicesForYear(db, groupId, year),
    invoiceYears(db, groupId),
  ]);
  const years = [...new Set([thisYear, year, ...withReceipts, ...invoiceReferenceYears])].sort((a, b) => b - a);
  const kinds = (["doacao", "pagamento"] as const).map((kind) => {
    const ofKind = list.filter((r) => r.kind === kind);
    const valid = ofKind.filter((r) => !r.canceledAt);
    return { kind, list: ofKind, valid: valid.length, total: valid.reduce((sum, r) => sum + r.amountCents, 0) };
  });

  return (
    <div className="shell">
      <AppHeader member={member} current="/financeiro/recibos" />
      <PageBody className="gap-4">
        <PageHeader
          title="Comprovantes"
          crumbs={[{ label: "Comprovantes" }]}
          actions={
            <YearSelect
              year={year}
              links={years.map((y) => ({
                year: y,
                href: y === thisYear ? "/financeiro/recibos" : `/financeiro/recibos?ano=${y}`,
              }))}
            />
          }
          description="Confira as notas fiscais das receitas e consulte os recibos de doação e de pagamento."
        />
        <RevenueInvoices
          totals={totals}
          invoices={invoices}
          today={todayInSaoPaulo()}
          canEdit={member.finance.canReview}
        />
        {pending.length > 0 && (
          <PendingDonations
            items={pending}
            today={todayInSaoPaulo()}
            canEdit={member.finance.canReview}
            signatureReady={signature !== null}
          />
        )}
        {kinds.map(({ kind, list: ofKind, valid, total }) => {
          const title = kind === "pagamento" ? "Recibos de pagamento" : "Recibos de doação";
          return (
            <SectionCard key={kind} aria-labelledby={`recibos-${kind}`}>
              <SectionHeader
                title={title}
                titleId={`recibos-${kind}`}
                description={
                  ofKind.length > 0 ? (
                    <>
                      {valid} {valid === 1 ? "válido" : "válidos"} em {year}, total{" "}
                      <span className="num font-semibold text-foreground">{formatCents(total)}</span>.
                    </>
                  ) : undefined
                }
              />
              {ofKind.length > 0 ? (
                <ReceiptsTable
                  kind={kind}
                  receipts={ofKind}
                  canEdit={member.finance.canReview}
                  showEntry
                  caption={`${title} de ${year}`}
                />
              ) : (
                <p className="m-0 px-5 py-4 text-sm text-muted-foreground">Nenhum recibo emitido em {year}.</p>
              )}
            </SectionCard>
          );
        })}
      </PageBody>
    </div>
  );
}
