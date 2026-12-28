"use client";

import { upperCaseName } from "@geas/ui/lib/text";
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
} from "@/app/(financeiro)/financeiro/comprovantes/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { DocumentInput } from "./document-input";
import { centsToInput, dateBR, formatCents } from "@/lib/format";
import {
  formatCnpj,
  formatDocument,
  moneyInWords,
  PAYMENT_KIND_LABELS,
  paymentReference,
  PAYMENT_KINDS,
  RECEIPT_KIND_TITLES,
  receiptNumber,
  type DonationReceipt,
  type PaymentKind,
  type ReceiptKind,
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

const pdfHref = (id: string, download = false) => `/financeiro/comprovantes/${id}${download ? "?baixar=1" : ""}`;

const KIND_SHORT: Record<ReceiptKind, string> = { doacao: "Doação", pagamento: "Pagamento" };

/**
 * Recibos numa tabela: número, data, quem doou (ou recebeu), documento, valor e lançamento; o PDF fica à vista e o
 * resto (baixar, cancelar) no ⋯ e no clique direito. Só o cancelado leva selo: válido é o normal. Sem `kind`, a lista
 * mistura doação e pagamento e cada número diz o tipo.
 */
export function ReceiptsTable({
  kind,
  receipts,
  canEdit,
  showEntry = false,
  caption,
}: {
  /** Tipo de todos os recibos da lista; sem ele, a lista é mista. */
  kind?: ReceiptKind;
  receipts: DonationReceipt[];
  canEdit: boolean;
  /** Coluna com o link do lançamento (lista de recibos). */
  showEntry?: boolean;
  caption: string;
}) {
  const [canceling, setCanceling] = useState<DonationReceipt | null>(null);
  const actions = (receipt: DonationReceipt): RowActionGroups => [
    [
      { label: "Abrir PDF", onSelect: () => window.open(pdfHref(receipt.id), "_blank", "noopener") },
      { label: "Baixar PDF", onSelect: () => window.location.assign(pdfHref(receipt.id, true)) },
    ],
    [
      canEdit &&
        !receipt.canceledAt && { label: "Cancelar recibo…", destructive: true, onSelect: () => setCanceling(receipt) },
    ],
  ];
  const nameOf = (receipt: DonationReceipt) =>
    `${RECEIPT_KIND_TITLES[receipt.kind].toLowerCase()} ${receiptNumber(receipt.number, receipt.year)}`;
  const pdfLink = (receipt: DonationReceipt) => (
    <a
      href={pdfHref(receipt.id)}
      target="_blank"
      rel="noopener"
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-primary hover:bg-muted pointer-coarse:py-2"
      aria-label={`Abrir o ${nameOf(receipt)} em PDF`}
    >
      <IconFileTypePdf className="size-4" aria-hidden />
      PDF
    </a>
  );
  return (
    <>
      {/* celular: um bloco por recibo; a tabela só a partir de sm */}
      <ul className="m-0 list-none p-0 sm:hidden">
        {receipts.map((receipt) => {
          const canceled = Boolean(receipt.canceledAt);
          return (
            <li
              key={receipt.id}
              className={cn("grid gap-0.5 border-t px-4 py-3 first:border-t-0", canceled && "text-muted-foreground")}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm">
                  <span className="num font-semibold" data-copy>
                    {receiptNumber(receipt.number, receipt.year)}
                  </span>
                  {!kind && <span className="text-muted-foreground"> · {KIND_SHORT[receipt.kind]}</span>}
                </span>
                <span className={cn("num font-semibold", canceled && "line-through")}>
                  {formatCents(receipt.amountCents)}
                </span>
              </div>
              <span className="text-sm break-words" data-copy>
                {upperCaseName(receipt.donorName)}
              </span>
              {receipt.description && <span className="text-xs text-muted-foreground">{receipt.description}</span>}
              <span className="text-xs text-muted-foreground">
                <span className="num">{dateBR(receipt.receivedOn)}</span>
                {receipt.donorDocument && (
                  <>
                    {" · "}
                    <span className="num" data-copy>
                      {formatDocument(receipt.donorDocument)}
                    </span>
                  </>
                )}
              </span>
              <div className="-ml-2 flex items-center gap-1">
                {pdfLink(receipt)}
                {canceled && (
                  <Badge variant="outline" title={receipt.cancelReason ?? undefined}>
                    Cancelado
                  </Badge>
                )}
                <span className="ml-auto">
                  <RowActionsButton groups={actions(receipt)} label={`Mais ações do ${nameOf(receipt)}`} />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto sm:block">
        <Table>
          <TableCaption className="sr-only">{caption}</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead className={kind ? "w-24" : "w-32"}>Nº</TableHead>
              <TableHead className="w-24">Data</TableHead>
              <TableHead>{kind === "pagamento" ? "Recebido por" : kind === "doacao" ? "Doador" : "Nome"}</TableHead>
              <TableHead className="w-40">CPF/CNPJ</TableHead>
              <TableHead className="w-28 text-right">Valor</TableHead>
              {showEntry && <TableHead>Lançamento</TableHead>}
              <TableHead className="w-24 text-right">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {receipts.map((receipt) => {
              const canceled = Boolean(receipt.canceledAt);
              const number = receiptNumber(receipt.number, receipt.year);
              const groups = actions(receipt);
              return (
                <RowContextMenu
                  key={receipt.id}
                  groups={groups}
                  render={<TableRow className={canceled ? "text-muted-foreground" : undefined} />}
                >
                  <TableCell className="whitespace-normal">
                    <span className="num font-semibold" data-copy>
                      {number}
                    </span>
                    {!kind && <span className="block text-xs text-muted-foreground">{KIND_SHORT[receipt.kind]}</span>}
                    {canceled && (
                      <Badge variant="outline" className="mt-0.5" title={receipt.cancelReason ?? undefined}>
                        Cancelado
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="num">{dateBR(receipt.receivedOn)}</TableCell>
                  <TableCell className="whitespace-normal" data-copy>
                    {upperCaseName(receipt.donorName)}
                    {receipt.description && (
                      <span className="block text-xs text-muted-foreground">{receipt.description}</span>
                    )}
                  </TableCell>
                  <TableCell className="num" data-copy>
                    {formatDocument(receipt.donorDocument)}
                  </TableCell>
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
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-0.5">
                      {pdfLink(receipt)}
                      <RowActionsButton groups={groups} label={`Mais ações do ${nameOf(receipt)}`} />
                    </div>
                  </TableCell>
                </RowContextMenu>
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
          description={
            canceling.kind === "pagamento"
              ? "O número não volta a ser usado: a 2ª via sai marcada como cancelada, com o motivo, e a linha do recibo na observação do lançamento ganha “(cancelado)”. Para corrigir, emita outro recibo."
              : "O número não volta a ser usado: a 2ª via sai marcada como cancelada, com o motivo. Para corrigir, emita outro recibo."
          }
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

/**
 * Diálogo "Emitir recibo de doação" ou "de pagamento" (dados do lançamento sugeridos; nome e CPF/CNPJ digitados).
 * O de pagamento pede também a que se refere ("referente a …").
 */
/** Quem está do outro lado no extrato (nome e CPF/CNPJ completos), para preencher recibo e dispensa. */
export type ReceiptParty = { name?: string; document?: string; documentKind?: "cpf" | "cnpj" };

const FROM_STATEMENT = "Preenchido com os dados do extrato; confira.";

export function IssueDialog({
  entryId,
  defaults,
  entryName,
  party,
  onClose,
  onIssued,
}: {
  entryId: string;
  defaults: ReceiptDefaults;
  entryName?: string;
  party?: ReceiptParty;
  onClose: () => void;
  onIssued?: () => void;
}) {
  const [kind, setKind] = useState<PaymentKind>(defaults.paymentKind);
  const payment = defaults.kind === "pagamento";
  const [description, setDescription] = useState(defaults.description);
  const [amountCents, setAmountCents] = useState(defaults.amountCents);
  const reference = paymentReference(description);
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Emitir ${RECEIPT_KIND_TITLES[defaults.kind].toLowerCase()}`}
      description={
        <>
          {entryName && (
            <>
              <strong>{entryName}</strong>.{" "}
            </>
          )}
          {payment
            ? "O recibo sai numerado no ano do recebimento, para quem recebeu assinar; o número entra numa linha da observação do lançamento. Confira nome e CPF/CNPJ. Depois de emitido, só é possível cancelar."
            : "O recibo sai numerado no ano do recebimento, com a assinatura do presidente. Confira nome e CPF/CNPJ. Depois de emitido, só é possível cancelar."}
        </>
      }
      action={async (previous, data) => {
        const result = await issueReceipt(previous, data);
        if (result.success) onIssued?.();
        return result;
      }}
      submitLabel="Emitir recibo"
      hidden={{ entryId, kind: defaults.kind, paymentKind: kind }}
    >
      <Field
        id="receipt-donor"
        name="donorName"
        label={payment ? "Nome completo de quem recebeu" : "Nome completo do doador"}
        hint={party?.name ? FROM_STATEMENT : undefined}
        className="sm:col-span-2"
      >
        <Input
          id="receipt-donor"
          name="donorName"
          defaultValue={party?.name}
          required
          minLength={3}
          maxLength={160}
          autoComplete="off"
        />
      </Field>
      <Field
        id="receipt-document"
        name="donorDocument"
        label={payment ? "CPF ou CNPJ de quem recebeu" : "CPF ou CNPJ do doador"}
      >
        <DocumentInput
          accept="cpf-cnpj"
          id="receipt-document"
          name="donorDocument"
          defaultValue={party?.document}
          required
          className="num"
        />
      </Field>
      <Field id="receipt-amount" name="amount" label="Valor">
        <MoneyInput
          id="receipt-amount"
          name="amount"
          defaultValue={centsToInput(defaults.amountCents)}
          onValueChange={(_, cents) => setAmountCents(cents ?? 0)}
          required
        />
      </Field>
      <Field id="receipt-date" name="receivedOn" label="Data do recebimento">
        <Input id="receipt-date" name="receivedOn" type="date" defaultValue={defaults.receivedOn} required />
      </Field>
      {payment && (
        <Field
          id="receipt-description"
          name="description"
          label="Referente a"
          hint="Complete a frase do recibo com a atividade, o período, a parcela ou o documento de referência. O ponto final já vem no recibo."
          className="sm:col-span-2"
        >
          <Input
            id="receipt-description"
            name="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
            minLength={3}
            maxLength={300}
            placeholder="Ex.: oficina de primeiros socorros do acampamento de julho"
            aria-describedby="receipt-description-preview"
          />
          <p
            id="receipt-description-preview"
            className="m-0 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground"
            aria-live="polite"
          >
            <span className="font-medium text-foreground">No recibo:</span> “… a importância de{" "}
            <span className="num">{formatCents(amountCents)}</span>
            {amountCents > 0 && ` (${moneyInWords(amountCents)})`}, referente a{" "}
            {reference ? (
              <mark className="rounded-sm bg-brand-yellow-soft px-0.5 text-foreground">{reference}</mark>
            ) : (
              "______"
            )}
            .”
          </p>
        </Field>
      )}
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
export function WaiveDialog({
  entryId,
  party,
  onClose,
}: {
  entryId: string;
  party?: ReceiptParty;
  onClose: () => void;
}) {
  const company = party?.documentKind === "cnpj" ? party : undefined;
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
      <Field
        id="waiver-name"
        name="donorName"
        label="Nome da empresa"
        hint={company ? FROM_STATEMENT : undefined}
        className="sm:col-span-2"
      >
        <Input
          id="waiver-name"
          name="donorName"
          defaultValue={company?.name}
          required
          minLength={3}
          maxLength={160}
          autoComplete="off"
        />
      </Field>
      <Field id="waiver-cnpj" name="donorCnpj" label="CNPJ">
        <DocumentInput
          accept="cnpj"
          id="waiver-cnpj"
          name="donorCnpj"
          defaultValue={company?.document}
          required
          className="num"
        />
      </Field>
    </ActionDialog>
  );
}

/**
 * Página do lançamento: recibos emitidos e o botão para emitir outro. Receita → recibo de doação (com a assinatura do
 * presidente e a dispensa de empresa); despesa → recibo de pagamento (assina quem recebeu).
 */
export function EntryReceipts({
  entryId,
  kind,
  receipts,
  canEdit,
  defaults,
  signatureReady,
  canSetSignature,
  waiver,
  pending,
  party,
}: {
  entryId: string;
  kind: ReceiptKind;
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
  /** Nome e CPF/CNPJ do extrato conciliado, para preencher os diálogos. */
  party?: ReceiptParty;
}) {
  const [dialog, setDialog] = useState<"emitir" | "empresa" | "desfazer" | null>(null);
  const payment = kind === "pagamento";
  const canIssue = canEdit && (payment || signatureReady) && defaults !== null && !waiver;
  const hasValid = receipts.some((r) => !r.canceledAt);
  const missing = pending ? pending.donationCents - pending.receiptedCents : 0;
  return (
    <SectionCard id="recibos" aria-labelledby="receipts-title">
      <SectionHeader
        title={payment ? "Recibos de pagamento" : "Recibos de doação"}
        titleId="receipts-title"
        description={
          payment ? (
            "Recibo para quem recebeu o pagamento assinar, com nome, CPF ou CNPJ e a que se refere. O número entra na observação do lançamento."
          ) : canEdit && !signatureReady ? (
            canSetSignature ? (
              <>
                Antes do primeiro recibo, cadastre a assinatura do presidente em{" "}
                <Link href="/financeiro/configuracoes/comprovantes" className="text-primary hover:underline">
                  Configurações › Comprovantes
                </Link>
                .
              </>
            ) : (
              "Antes do primeiro recibo, é preciso cadastrar a assinatura do presidente em Configurações › Comprovantes. Peça a quem configura os recibos."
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
          {!hasValid && party?.documentKind === "cnpj" && " O extrato mostra um CNPJ: pode ser doação de empresa."}
        </p>
      )}
      {waiver && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-sm">
          <span data-copy>
            Recibo dispensado: doação de empresa, <strong>{upperCaseName(waiver.donorName)}</strong> (CNPJ{" "}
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
        <ReceiptsTable
          kind={kind}
          receipts={receipts}
          canEdit={canEdit}
          caption={`${payment ? "Recibos de pagamento" : "Recibos de doação"} deste lançamento`}
        />
      ) : (
        !waiver && <p className="m-0 px-5 py-4 text-sm text-muted-foreground">Nenhum recibo emitido.</p>
      )}
      {dialog === "emitir" && defaults && (
        <IssueDialog entryId={entryId} defaults={defaults} party={party} onClose={() => setDialog(null)} />
      )}
      {dialog === "empresa" && <WaiveDialog entryId={entryId} party={party} onClose={() => setDialog(null)} />}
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
