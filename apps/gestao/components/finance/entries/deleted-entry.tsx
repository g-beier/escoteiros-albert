import { IconTrash } from "@tabler/icons-react";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { dateBR, money } from "@/lib/format";
import type { DeletedEntry, HistoryNames } from "@/lib/finance/entry-history";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const nameOf = (map: Map<string, string>, id: string | null | undefined) => (id ? (map.get(id) ?? "(removido)") : "—");

/**
 * Lançamento que não existe mais (063): aviso de quando e por quem saiu e os dados como a auditoria os guardou. Serve
 * para quem chega pelo QR code de um recibo cancelado.
 */
export function DeletedEntryDetails({ deleted, names }: { deleted: DeletedEntry; names: HistoryNames }) {
  const { snapshot } = deleted;
  const total = snapshot.total_cents ?? 0;
  const fields: [string, string][] = [
    ["Data", snapshot.entry_date ? dateBR(snapshot.entry_date) : "—"],
    ["Nome do lançamento", snapshot.name ?? "—"],
    ["Conta", nameOf(names.accounts, snapshot.account_id)],
    ["Forma de pagamento", nameOf(names.paymentMethods, snapshot.payment_method_id)],
    ["Total", money(total / 100)],
  ];
  return (
    <>
      <p className="m-0 flex items-start gap-2 surface bg-destructive-soft px-4 py-3 text-sm" role="status">
        <IconTrash className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
        <span>
          {deleted.reason === "agrupado" ? (
            <>
              Este lançamento foi <strong>agrupado em outro</strong> em{" "}
              <span className="num">{dateTime.format(new Date(deleted.at))}</span> por {deleted.actor} e deixou de
              existir.{" "}
              {deleted.into && (
                <Link href={`/financeiro/lancamentos/${deleted.into}`} className="text-primary hover:underline">
                  Abrir o lançamento que ficou
                </Link>
              )}
            </>
          ) : (
            <>
              Este lançamento foi <strong>excluído</strong> em{" "}
              <span className="num">{dateTime.format(new Date(deleted.at))}</span> por {deleted.actor}. Abaixo, os dados
              como estavam no momento da exclusão.
            </>
          )}
        </span>
      </p>
      <SectionCard aria-labelledby="deleted-entry-title">
        <SectionHeader
          title="Dados do lançamento"
          titleId="deleted-entry-title"
          description="Somente consulta: o lançamento não existe mais."
        />
        <dl className="m-0 grid gap-x-6 gap-y-2 px-5 py-4 text-sm sm:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label} className="grid gap-0.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className={label === "Total" ? "m-0 num font-semibold" : "m-0"}>{value}</dd>
            </div>
          ))}
          {snapshot.notes?.trim() && (
            <div className="grid gap-0.5 sm:col-span-2">
              <dt className="text-xs text-muted-foreground">Observações</dt>
              <dd className="m-0 whitespace-pre-line">{snapshot.notes}</dd>
            </div>
          )}
        </dl>
        {(snapshot.splits?.length ?? 0) > 0 && (
          <Table>
            <TableCaption className="sr-only">Rubricas do lançamento excluído</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead>Rubrica</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Associado</TableHead>
                <TableHead className="w-28 text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {snapshot.splits!.map((split, index) => (
                <TableRow key={index}>
                  <TableCell className="whitespace-normal">{nameOf(names.categories, split.category_id)}</TableCell>
                  <TableCell className="whitespace-normal">
                    {split.description?.trim() || "—"}
                    <div className="text-xs text-muted-foreground">
                      {(split.document_filed ?? snapshot.document_filed) ? "Arquivado" : "Pendente"}
                    </div>
                  </TableCell>
                  <TableCell>{nameOf(names.associates, split.associate_id)}</TableCell>
                  <TableCell className="text-right num">{money((split.amount_cents ?? 0) / 100)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </SectionCard>
    </>
  );
}
