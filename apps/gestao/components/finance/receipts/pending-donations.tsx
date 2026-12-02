import { Badge } from "@geas/ui/components/badge";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { dateBR, formatCents } from "@/lib/format";
import { monthStart, type PendingDonation } from "@/lib/finance/receipts";

/**
 * Doações (rateio em rubrica marcada "doação") sem recibo válido nem dispensa. As de meses já fechados são as que o
 * Início acusa; as do mês corrente aparecem aqui para adiantar.
 */
export function PendingDonations({ items, today }: { items: PendingDonation[]; today: string }) {
  const start = monthStart(today);
  const closed = items.filter((item) => item.date < start).length;
  return (
    <SectionCard aria-labelledby="sem-recibo">
      <SectionHeader
        title="Doações sem recibo"
        titleId="sem-recibo"
        description={
          <>
            Toda doação recebe recibo, exceto a de empresa: abra o lançamento e emita o recibo ou registre o CNPJ em
            “Doação de empresa…”.{" "}
            {closed > 0 && (
              <>
                {closed} de {closed === 1 ? "mês já fechado" : "meses já fechados"}.
              </>
            )}
          </>
        }
      />
      <div className="overflow-x-auto">
        <Table>
          <TableCaption className="sr-only">Doações sem recibo</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Data</TableHead>
              <TableHead>Lançamento</TableHead>
              <TableHead className="w-28 text-right">Doação</TableHead>
              <TableHead className="w-28 text-right">Sem recibo</TableHead>
              <TableHead className="w-28">
                <span className="sr-only">Mês</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.entryId}>
                <TableCell className="num">{dateBR(item.date)}</TableCell>
                <TableCell className="whitespace-normal">
                  <Link href={`/financeiro/lancamentos/${item.entryId}`} className="text-primary hover:underline">
                    {item.name}
                  </Link>
                </TableCell>
                <TableCell className="text-right num">{formatCents(item.donationCents)}</TableCell>
                <TableCell className="text-right num font-semibold">
                  {formatCents(item.donationCents - item.receiptedCents)}
                </TableCell>
                <TableCell>
                  {item.date < start ? (
                    <Badge variant="warning">Mês fechado</Badge>
                  ) : (
                    <Badge variant="outline">Este mês</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </SectionCard>
  );
}
