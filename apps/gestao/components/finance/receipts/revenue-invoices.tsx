import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { IconCircleCheck } from "@tabler/icons-react";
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

/** Link para a mesma página com (ou sem) `notas=todas`, mantendo o ano. */
function withAll(baseHref: string, all: boolean) {
  const [path, query = ""] = baseHref.split("?");
  const params = new URLSearchParams(query);
  if (all) params.set("notas", "todas");
  else params.delete("notas");
  const text = params.toString();
  return `${path}${text ? `?${text}` : ""}#notas`;
}

/**
 * Conferência das notas fiscais das receitas. Por padrão só as linhas (mês × grupo de rubricas) em que o documentado
 * não fecha com o caixa; as que fecharam ficam atrás de "Mostrar todas" (`?notas=todas`). Com tudo fechado, a seção
 * inteira vira uma linha.
 */
export function RevenueInvoices({
  year,
  totals,
  invoices,
  showAll,
  baseHref,
}: {
  year: number;
  totals: RevenueInvoiceTotal[];
  invoices: Awaited<ReturnType<typeof invoicesForYear>>;
  showAll: boolean;
  baseHref: string;
}) {
  const open = totals.filter((row) => row.pendingCents !== 0);
  const closed = totals.length - open.length;
  const rows = showAll ? totals : open;

  if (!rows.length)
    return (
      <section
        id="notas"
        aria-label="Notas fiscais"
        className="flex flex-wrap items-center gap-x-2 gap-y-1 surface px-4 py-3 text-sm"
      >
        <IconCircleCheck className="size-4 shrink-0 text-success" aria-hidden />
        <span className="font-semibold">Notas fiscais</span>
        <span className="text-muted-foreground">
          {totals.length
            ? `Tudo conferido em ${year}: o valor documentado fecha com o caixa em todos os meses.`
            : `Nenhuma receita para conferir em ${year}.`}
        </span>
        {closed > 0 && (
          <Link href={withAll(baseHref, true)} className="text-primary hover:underline">
            Ver os meses
          </Link>
        )}
      </section>
    );

  return (
    <SectionCard id="notas" aria-labelledby="notas-title">
      <SectionHeader
        title="Notas fiscais"
        titleId="notas-title"
        description={
          open.length
            ? "Receitas sem nota: preencha o número do documento no lançamento e marque o documento como arquivado."
            : "Todos os meses conferidos: o valor documentado fecha com o caixa."
        }
      />
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Mês</TableHead>
              <TableHead>Grupo de rubricas</TableHead>
              <TableHead className="w-36 text-right">Fluxo de caixa</TableHead>
              <TableHead className="w-36 text-right">Documentado</TableHead>
              <TableHead className="w-36 text-right">Falta documentar</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={`${row.month}:${row.scopeId}`} id={`nota-${row.month}-${row.scopeId}`}>
                <TableCell className="num">
                  {row.month.slice(5, 7)}/{row.month.slice(0, 4)}
                </TableCell>
                <TableCell>
                  {row.categoryTokens.length > 0 ? <Link href={cashHref(row)}>{row.label}</Link> : row.label}
                </TableCell>
                <TableCell className="text-right num">{formatCents(row.cashCents)}</TableCell>
                <TableCell className="text-right num">{formatCents(row.issuedCents)}</TableCell>
                <TableCell
                  className={cn(
                    "text-right num",
                    row.pendingCents !== 0 ? "font-semibold text-caution" : "text-muted-foreground",
                  )}
                >
                  {row.pendingCents !== 0 ? formatCents(row.pendingCents) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {closed > 0 && (
        <p className="m-0 border-t px-4 py-2.5 text-sm text-muted-foreground">
          {showAll ? (
            <Link href={withAll(baseHref, false)} className="text-primary hover:underline">
              Mostrar só as que faltam
            </Link>
          ) : (
            <>
              {closed === 1 ? "Mais 1 linha já fechada. " : `Mais ${closed} linhas já fechadas. `}
              <Link href={withAll(baseHref, true)} className="text-primary hover:underline">
                Mostrar todas
              </Link>
            </>
          )}
        </p>
      )}
      {showAll && invoices.length > 0 && (
        <div className="border-t px-4 py-3">
          <h3 className="m-0 text-sm font-semibold">Notas registradas anteriormente</h3>
          <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-sm">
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
