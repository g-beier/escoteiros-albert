import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { dateBR, formatCents } from "@/lib/format";
import type { RevenueInvoiceTotal, invoicesForYear } from "@/lib/server/finance/revenue-invoices";

function cashHref({ month, categoryTokens }: RevenueInvoiceTotal) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return `/financeiro/lancamentos/detalhamento?de=${month}&ate=${month.slice(0, 7)}-${lastDay}&rubrica=${categoryTokens.join(",")}`;
}

export function RevenueInvoices({
  totals,
  invoices,
}: {
  totals: RevenueInvoiceTotal[];
  invoices: Awaited<ReturnType<typeof invoicesForYear>>;
}) {
  return (
    <SectionCard id="notas" aria-labelledby="notas-title">
      <SectionHeader
        title="Notas fiscais"
        titleId="notas-title"
        description="Preencha o número do documento no lançamento de receita e marque o documento como arquivado."
      />
      {totals.length ? (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mês</TableHead>
                <TableHead>Grupo de rubricas</TableHead>
                <TableHead className="text-right">Fluxo de caixa</TableHead>
                <TableHead className="text-right">Valor documentado</TableHead>
                <TableHead className="text-right">Documento pendente</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {totals.map((row) => (
                <TableRow key={`${row.month}:${row.scopeId}`} id={`nota-${row.month}-${row.scopeId}`}>
                  <TableCell className="num">
                    {row.month.slice(5, 7)}/{row.month.slice(0, 4)}
                  </TableCell>
                  <TableCell>
                    {row.categoryTokens.length > 0 ? <Link href={cashHref(row)}>{row.label}</Link> : row.label}
                  </TableCell>
                  <TableCell className="text-right num">{formatCents(row.cashCents)}</TableCell>
                  <TableCell className="text-right num">{formatCents(row.issuedCents)}</TableCell>
                  <TableCell className="text-right num">{formatCents(row.pendingCents)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="px-5 py-4 text-sm text-muted-foreground">Nenhuma receita para conferência neste ano.</p>
      )}
      {invoices.length > 0 && (
        <div className="border-t px-5 py-4">
          <h3 className="text-sm font-semibold">Notas registradas anteriormente</h3>
          <ul className="mt-2 grid gap-1 text-sm">
            {invoices.map((invoice) => (
              <li key={invoice.id} className="num">
                Nº {invoice.number} · emitida em {dateBR(invoice.issuedOn)} · {invoice.label} · referência{" "}
                {invoice.month.slice(5, 7)}/{invoice.month.slice(0, 4)} · {formatCents(invoice.amountCents)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </SectionCard>
  );
}
