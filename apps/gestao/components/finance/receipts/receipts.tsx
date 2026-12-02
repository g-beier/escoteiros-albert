"use client";

import { useState, type ReactNode } from "react";
import { IconFileTypePdf } from "@tabler/icons-react";
import { useFieldError } from "@geas/ui/components/action-form";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { MoneyInput } from "@geas/ui/components/money-input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import {
  cancelReceipt,
  issueReceipt,
  removeReceiptWaiver,
  waiveReceipt,
} from "@/app/(financeiro)/financeiro/recibos/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { DocumentInput } from "./document-input";
import { centsToInput, dateBR, formatCents } from "@/lib/format";
import {
  formatCnpj,
  formatDocument,
  PAYMENT_KIND_LABELS,
  PAYMENT_KINDS,
  receiptNumber,
  type DonationReceipt,
  type PaymentKind,
  type PendingDonation,
  type ReceiptDefaults,
  type ReceiptWaiver,
} from "@/lib/finance/receipts";

/** Campo com rótulo visível e o erro da action (ActionForm, `data-field`). */
function Field({
  id,
  name,
  label,
  hint,
  className,
  children,
}: {
  id: string;
  name: string;
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  const { error } = useFieldError(name);
  return (
    <div className={cn("grid gap-1.5", className)} data-field={name} data-field-managed="">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p className="m-0 text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p className="m-0 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const pdfHref = (id: string, download = false) => `/financeiro/recibos/${id}${download ? "?baixar=1" : ""}`;

/** Recibos numa tabela: número, doador, valor, situação, PDF e cancelar. */
export function ReceiptsTable({
  receipts,
  canEdit,
  showEntry = false,
  caption,
}: {
  receipts: DonationReceipt[];
  canEdit: boolean;
  /** Coluna com o link do lançamento (lista de recibos). */
  showEntry?: boolean;
  caption: string;
}) {
  const [canceling, setCanceling] = useState<DonationReceipt | null>(null);
  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <TableCaption className="sr-only">{caption}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Nº</TableHead>
              <TableHead className="w-24">Recebido</TableHead>
              <TableHead>Doador</TableHead>
              <TableHead className="w-40">CPF/CNPJ</TableHead>
              <TableHead className="w-28 text-right">Valor</TableHead>
              {showEntry && <TableHead>Lançamento</TableHead>}
              <TableHead className="w-24">Situação</TableHead>
              <TableHead className="w-40 text-right">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {receipts.map((receipt) => {
              const canceled = Boolean(receipt.canceledAt);
              return (
                <TableRow key={receipt.id} className={canceled ? "text-muted-foreground" : undefined}>
                  <TableCell className="num font-semibold">{receiptNumber(receipt.number, receipt.year)}</TableCell>
                  <TableCell className="num">{dateBR(receipt.receivedOn)}</TableCell>
                  <TableCell className="whitespace-normal">{receipt.donorName}</TableCell>
                  <TableCell className="num">{formatDocument(receipt.donorDocument)}</TableCell>
                  <TableCell className={cn("text-right num font-semibold", canceled && "line-through")}>
                    {formatCents(receipt.amountCents)}
                  </TableCell>
                  {showEntry && (
                    <TableCell className="whitespace-normal">
                      {receipt.entryId ? (
                        <Link
                          href={`/financeiro/lancamentos/${receipt.entryId}`}
                          className="text-primary hover:underline"
                        >
                          {receipt.entryReference}
                        </Link>
                      ) : (
                        receipt.entryReference
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    {canceled ? (
                      <Badge variant="outline" title={receipt.cancelReason ?? undefined}>
                        Cancelado
                      </Badge>
                    ) : (
                      <Badge variant="success">Válido</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <a
                        href={pdfHref(receipt.id)}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-primary hover:bg-muted"
                        aria-label={`Abrir o recibo ${receiptNumber(receipt.number, receipt.year)} em PDF`}
                      >
                        <IconFileTypePdf className="size-4" aria-hidden />
                        PDF
                      </a>
                      {canEdit && !canceled && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setCanceling(receipt)}
                          aria-label={`Cancelar o recibo ${receiptNumber(receipt.number, receipt.year)}`}
                        >
                          Cancelar…
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {canceling && (
        <ActionDialog
          open
          onOpenChange={(open) => !open && setCanceling(null)}
          title={`Cancelar o recibo nº ${receiptNumber(canceling.number, canceling.year)}`}
          description="O número não volta a ser usado: a 2ª via sai marcada como cancelada, com o motivo. Para corrigir, emita outro recibo."
          action={cancelReceipt}
          submitLabel="Cancelar recibo"
          destructive
          hidden={{ receiptId: canceling.id, entryId: canceling.entryId ?? "" }}
        >
          <Field id="receipt-cancel-reason" name="reason" label="Motivo" className="sm:col-span-2">
            <Input id="receipt-cancel-reason" name="reason" required maxLength={300} placeholder="Ex.: valor errado" />
          </Field>
        </ActionDialog>
      )}
    </>
  );
}

const kindOptions = PAYMENT_KINDS.map((kind) => ({ value: kind, label: PAYMENT_KIND_LABELS[kind] }));

/** Diálogo "Emitir recibo de doação" (dados do lançamento sugeridos; doador e CPF/CNPJ digitados). */
function IssueDialog({
  entryId,
  defaults,
  onClose,
}: {
  entryId: string;
  defaults: ReceiptDefaults;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<PaymentKind>(defaults.paymentKind);
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Emitir recibo de doação"
      description="O recibo sai numerado no ano do recebimento, com a assinatura do presidente. Confira nome e CPF/CNPJ: depois de emitido, só cancelando."
      action={issueReceipt}
      submitLabel="Emitir recibo"
      hidden={{ entryId, paymentKind: kind }}
    >
      <Field id="receipt-donor" name="donorName" label="Nome completo do doador" className="sm:col-span-2">
        <Input id="receipt-donor" name="donorName" required minLength={3} maxLength={160} autoComplete="off" />
      </Field>
      <Field id="receipt-document" name="donorDocument" label="CPF ou CNPJ do doador">
        <DocumentInput accept="cpf-cnpj" id="receipt-document" name="donorDocument" required className="num" />
      </Field>
      <Field id="receipt-amount" name="amount" label="Valor">
        <MoneyInput id="receipt-amount" name="amount" defaultValue={centsToInput(defaults.amountCents)} required />
      </Field>
      <Field id="receipt-date" name="receivedOn" label="Data do recebimento">
        <Input id="receipt-date" name="receivedOn" type="date" defaultValue={defaults.receivedOn} required />
      </Field>
      <Field id="receipt-kind" name="paymentKind" label="Forma de pagamento">
        <OptionSelect
          id="receipt-kind"
          value={kind}
          onValueChange={(value) => setKind(value as PaymentKind)}
          options={kindOptions}
        />
      </Field>
      {kind === "outra" && (
        <Field id="receipt-other" name="paymentOther" label="Qual forma" className="sm:col-span-2">
          <Input
            id="receipt-other"
            name="paymentOther"
            defaultValue={defaults.paymentOther}
            required
            maxLength={60}
            placeholder="Ex.: cheque"
          />
        </Field>
      )}
    </ActionDialog>
  );
}

/** Diálogo "Doação de empresa": dispensa o recibo com nome e CNPJ. */
function WaiveDialog({ entryId, onClose }: { entryId: string; onClose: () => void }) {
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Doação de empresa"
      description="Doação de pessoa jurídica é a única que dispensa o recibo. Registre a empresa e o CNPJ: a doação deixa de aparecer como pendente."
      action={waiveReceipt}
      submitLabel="Dispensar recibo"
      hidden={{ entryId }}
    >
      <Field id="waiver-name" name="donorName" label="Nome da empresa" className="sm:col-span-2">
        <Input id="waiver-name" name="donorName" required minLength={3} maxLength={160} autoComplete="off" />
      </Field>
      <Field id="waiver-cnpj" name="donorCnpj" label="CNPJ">
        <DocumentInput accept="cnpj" id="waiver-cnpj" name="donorCnpj" required className="num" />
      </Field>
    </ActionDialog>
  );
}

/** Página do lançamento: recibos de doação emitidos e o botão para emitir outro. */
export function EntryReceipts({
  entryId,
  receipts,
  canEdit,
  defaults,
  signatureReady,
  canSetSignature,
  waiver,
  pending,
}: {
  entryId: string;
  receipts: DonationReceipt[];
  canEdit: boolean;
  /** Sugestões do lançamento; `null` quando não cabe mais recibo (já coberto). */
  defaults: ReceiptDefaults | null;
  signatureReady: boolean;
  canSetSignature: boolean;
  /** Recibo dispensado (doação de empresa). */
  waiver: ReceiptWaiver | null;
  /** Doação (rubrica marcada) ainda sem recibo nem dispensa. */
  pending: PendingDonation | null;
}) {
  const [dialog, setDialog] = useState<"emitir" | "empresa" | "desfazer" | null>(null);
  const canIssue = canEdit && signatureReady && defaults !== null && !waiver;
  const hasValid = receipts.some((r) => !r.canceledAt);
  const missing = pending ? pending.donationCents - pending.receiptedCents : 0;
  return (
    <SectionCard aria-labelledby="receipts-title">
      <SectionHeader
        title="Recibos de doação"
        titleId="receipts-title"
        description={
          canEdit && !signatureReady ? (
            canSetSignature ? (
              <>
                Antes do primeiro recibo, cadastre a assinatura do presidente em{" "}
                <Link href="/financeiro/configuracoes/recibos" className="text-primary hover:underline">
                  Configurações › Recibos
                </Link>
                .
              </>
            ) : (
              "Antes do primeiro recibo, o Administrador do Financeiro cadastra a assinatura do presidente em Configurações › Recibos."
            )
          ) : (
            "Recibo para o doador, com nome, CPF ou CNPJ e a assinatura do presidente."
          )
        }
      >
        <div className="flex flex-wrap gap-2">
          {canEdit && pending && !hasValid && (
            <Button type="button" variant="outline" onClick={() => setDialog("empresa")}>
              Doação de empresa…
            </Button>
          )}
          {canIssue && (
            <Button type="button" onClick={() => setDialog("emitir")}>
              Emitir recibo
            </Button>
          )}
        </div>
      </SectionHeader>
      {pending && (
        <p className="m-0 border-b bg-caution-soft px-5 py-2.5 text-sm text-caution" role="status">
          Doação sem recibo: {hasValid ? "faltam " : ""}
          <span className="num font-semibold">{formatCents(missing)}</span> em rubrica de doação
          {hasValid ? " sem recibo." : "."} Toda doação precisa de recibo, exceto a de empresa (CNPJ).
        </p>
      )}
      {waiver && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-sm">
          <span>
            Recibo dispensado: doação de empresa, <strong>{waiver.donorName}</strong> (CNPJ{" "}
            <span className="num">{formatCnpj(waiver.donorCnpj)}</span>).
          </span>
          {canEdit && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setDialog("desfazer")}>
              Desfazer dispensa…
            </Button>
          )}
        </div>
      )}
      {receipts.length > 0 ? (
        <ReceiptsTable receipts={receipts} canEdit={canEdit} caption="Recibos de doação deste lançamento" />
      ) : (
        !waiver && <p className="m-0 px-5 py-4 text-sm text-muted-foreground">Nenhum recibo emitido.</p>
      )}
      {dialog === "emitir" && defaults && (
        <IssueDialog entryId={entryId} defaults={defaults} onClose={() => setDialog(null)} />
      )}
      {dialog === "empresa" && <WaiveDialog entryId={entryId} onClose={() => setDialog(null)} />}
      {dialog === "desfazer" && (
        <ActionDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          title="Desfazer a dispensa de recibo"
          description="O lançamento volta a pedir recibo de doação."
          action={removeReceiptWaiver}
          submitLabel="Desfazer dispensa"
          hidden={{ entryId }}
        >
          {null}
        </ActionDialog>
      )}
    </SectionCard>
  );
}
