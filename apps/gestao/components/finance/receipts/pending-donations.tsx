"use client";

import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { IssueDialog, WaiveDialog } from "./receipts";
import { Badge } from "@geas/ui/components/badge";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { dateBR, formatCents } from "@/lib/format";
import { monthStart, receiptDefaults, type PendingDonation } from "@/lib/finance/receipts";

/**
 * Doações (rateio em rubrica marcada "doação") sem recibo válido nem dispensa. As de meses já fechados são as que o
 * Início acusa; as do mês corrente aparecem aqui para adiantar.
 */
type PendingRow = PendingDonation & { paymentMethodName: string };

export function PendingDonations({
  items,
  today,
  canEdit,
  signatureReady,
}: {
  items: PendingRow[];
  today: string;
  canEdit: boolean;
  signatureReady: boolean;
}) {
  const [dialog, setDialog] = useState<{ item: PendingRow; mode: "emitir" | "empresa" } | null>(null);
  const defaults =
    dialog &&
    receiptDefaults(
      { date: dialog.item.date, totalCents: dialog.item.donationCents - dialog.item.receiptedCents },
      dialog.item.paymentMethodName,
      [],
    );
  const start = monthStart(today);
  const closed = items.filter((item) => item.date < start).length;
  return (
    <SectionCard aria-labelledby="sem-recibo">
      <SectionHeader
        title="Doações sem recibo"
        titleId="sem-recibo"
        description={
          <>
            Toda doação precisa de recibo, exceto doações de empresa.{" "}
            {canEdit &&
              !signatureReady &&
              "Cadastre a assinatura do presidente em Configurações › Comprovantes para emitir."}{" "}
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
              <TableHead>
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const entryHref = `/financeiro/lancamentos/${item.entryId}`;
              const issue = () => setDialog({ item, mode: "emitir" });
              const groups: RowActionGroups = [
                [
                  canEdit && signatureReady && { label: "Emitir recibo…", onSelect: issue },
                  item.receiptedCents > 0 && { label: "Ver recibos", href: `${entryHref}#recibos` },
                  canEdit &&
                    item.receiptedCents === 0 && {
                      label: "Doação de empresa…",
                      onSelect: () => setDialog({ item, mode: "empresa" }),
                    },
                ],
              ];
              return (
                <RowContextMenu key={item.entryId} groups={groups} render={<TableRow />}>
                  <TableCell className="num">{dateBR(item.date)}</TableCell>
                  <TableCell className="whitespace-normal">
                    <Link href={`${entryHref}#recibos`} className="text-primary hover:underline">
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
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      {canEdit && signatureReady && (
                        <Button size="sm" variant="outline" onClick={issue}>
                          Emitir recibo…
                        </Button>
                      )}
                      <RowActionsButton groups={groups} label={`Ações da doação: ${item.name}`} />
                    </div>
                  </TableCell>
                </RowContextMenu>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {dialog?.mode === "emitir" && defaults && (
        <IssueDialog
          entryId={dialog.item.entryId}
          entryName={dialog.item.name}
          defaults={defaults}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.mode === "empresa" && <WaiveDialog entryId={dialog.item.entryId} onClose={() => setDialog(null)} />}
    </SectionCard>
  );
}
