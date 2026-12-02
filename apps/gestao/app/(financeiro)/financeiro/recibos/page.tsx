import { AppHeader } from "@/components/finance/app-header";
import { PageBody, PageHeader } from "@/components/finance/nav/page-header";
import { PendingDonations } from "@/components/finance/receipts/pending-donations";
import { ReceiptsTable } from "@/components/finance/receipts/receipts";
import { YearSelect } from "@/components/shell/year-select";
import { SectionCard } from "@geas/ui/components/section-card";
import { currentYear } from "@/lib/finance/filters";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import { formatCents } from "@/lib/format";
import * as receipts from "@/lib/server/finance/receipts";
import { pageMember } from "@/lib/server/session";
import { notFound } from "next/navigation";

export const metadata = { title: "Recibos · GEAS Financeiro" };

/** Recibos de doação do ano (`?ano=`), numerados; emitidos na página de cada lançamento de receita. */
export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const member = await pageMember();
  if (!member.finance.canRead) notFound();
  const { db, groupId } = member;
  const thisYear = currentYear();
  const requested = Number((await searchParams).ano);
  const year = Number.isInteger(requested) && requested >= 2000 && requested <= 2100 ? requested : thisYear;
  const [list, withReceipts, pending] = await Promise.all([
    receipts.listForYear(db, groupId, year),
    receipts.years(db, groupId),
    receipts.pending(db, groupId),
  ]);
  const years = [...new Set([thisYear, year, ...withReceipts])].sort((a, b) => b - a);
  const valid = list.filter((r) => !r.canceledAt);
  const total = valid.reduce((sum, r) => sum + r.amountCents, 0);

  return (
    <div className="shell">
      <AppHeader member={member} current="/financeiro/recibos" />
      <PageBody className="gap-4">
        <PageHeader
          title="Recibos de doação"
          crumbs={[{ label: "Recibos" }]}
          actions={
            <YearSelect
              year={year}
              links={years.map((y) => ({
                year: y,
                href: y === thisYear ? "/financeiro/recibos" : `/financeiro/recibos?ano=${y}`,
              }))}
            />
          }
          description={
            <>
              Emita o recibo na página do lançamento de receita (botão “Emitir recibo”). Numeração por ano do
              recebimento; um recibo errado é cancelado, e o número não volta.
              {list.length > 0 && (
                <>
                  {" "}
                  {valid.length} {valid.length === 1 ? "válido" : "válidos"} em {year}, total{" "}
                  <span className="num font-semibold text-foreground">{formatCents(total)}</span>.
                </>
              )}
            </>
          }
        />
        {pending.length > 0 && <PendingDonations items={pending} today={todayInSaoPaulo()} />}
        <SectionCard>
          {list.length > 0 ? (
            <ReceiptsTable
              receipts={list}
              canEdit={member.finance.canReview}
              showEntry
              caption={`Recibos de doação de ${year}`}
            />
          ) : (
            <p className="m-0 px-5 py-4 text-sm text-muted-foreground">Nenhum recibo emitido em {year}.</p>
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
