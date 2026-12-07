"use client";

import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { registerRevenueInvoice } from "@/app/(financeiro)/financeiro/recibos/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Label } from "@geas/ui/components/label";
import { dateBR, formatCents } from "@/lib/format";
import { parseMoneyToCents } from "@/lib/money";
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
  today,
  canEdit,
}: {
  totals: RevenueInvoiceTotal[];
  invoices: Awaited<ReturnType<typeof invoicesForYear>>;
  today: string;
  canEdit: boolean;
}) {
  const [target, setTarget] = useState<RevenueInvoiceTotal | null>(null);
  const [amount, setAmount] = useState("");
  const amountCents = amount.trim() ? parseMoneyToCents(amount) : null;
  const due = totals.some((row) => row.pendingCents > 0 && row.month.slice(0, 7) < today.slice(0, 7));

  return (
    <SectionCard id="notas" aria-labelledby="notas-title">
      <SectionHeader
        title="Notas fiscais"
        titleId="notas-title"
        description={due ? "Emitir notas para as receitas com documento pendente dos meses anteriores." : undefined}
      />
      {totals.length ? (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mês</TableHead>
                <TableHead>Grupo de rubricas</TableHead>
                <TableHead className="text-right">Fluxo de caixa</TableHead>
                <TableHead className="text-right">Notas emitidas</TableHead>
                <TableHead className="text-right">Documento pendente</TableHead>
                {canEdit && (
                  <TableHead>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                )}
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
                  <TableCell className="text-right num">
                    {formatCents(row.issuedCents)}
                    {row.issuedCents > 0 && row.issuedCents !== row.cashCents && (
                      <span className="block text-xs text-caution">
                        {formatCents(Math.abs(row.issuedCents - row.cashCents))}{" "}
                        {row.issuedCents > row.cashCents ? "acima" : "abaixo"} do caixa
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right num">{formatCents(row.pendingCents)}</TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      {row.cashCents > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setAmount("");
                            setTarget(row);
                          }}
                        >
                          Registrar nota emitida
                        </Button>
                      )}
                    </TableCell>
                  )}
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
          <h3 className="text-sm font-semibold">Notas registradas</h3>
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
      {target && (
        <ActionDialog
          open
          onOpenChange={(open) => {
            if (!open) setTarget(null);
          }}
          title="Registrar nota emitida"
          description={`${target.label} · ${target.month.slice(5, 7)}/${target.month.slice(0, 4)} · ${formatCents(target.cashCents)} no fluxo de caixa. A nota documenta os rateios deste mês e grupo.`}
          action={registerRevenueInvoice}
          submitLabel="Registrar nota"
          hidden={{
            invoiceGroupId: target.invoiceGroupId ?? "",
            categoryId: target.categoryId ?? "",
            month: target.month,
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="invoice-number">Número da nota</Label>
            <Input id="invoice-number" name="number" required maxLength={60} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="invoice-date">Data de emissão</Label>
            <Input id="invoice-date" name="issuedOn" type="date" defaultValue={today} required />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="invoice-amount">Valor da nota</Label>
            <Input
              id="invoice-amount"
              name="amount"
              inputMode="decimal"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          {amountCents !== null && (
            <p className="self-end num text-sm" aria-live="polite">
              Diferença para o caixa: {formatCents(target.cashCents - target.issuedCents - amountCents)}
            </p>
          )}
        </ActionDialog>
      )}
    </SectionCard>
  );
}
