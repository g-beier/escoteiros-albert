"use client";

import { useActionState, useState } from "react";
import { ActionForm, useFieldError } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { FilePicker } from "@geas/ui/components/file-picker";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { useActionToast, type ActionResult } from "@geas/ui/lib/use-action-toast";
import { saveReceiptSignature } from "@/app/(financeiro)/financeiro/recibos/actions";
import type { ReceiptSignature } from "@/lib/finance/receipts";
import { DocumentInput } from "./document-input";

function FieldError({ name }: { name: string }) {
  const { error } = useFieldError(name);
  return error ? (
    <p className="m-0 text-xs text-destructive" role="alert">
      {error}
    </p>
  ) : null;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

/**
 * Configurações › Recibos: nome, CPF e assinatura (PNG) do presidente impressos nos recibos de doação. Cada troca é
 * uma versão nova; os recibos já emitidos continuam com a versão da emissão.
 */
export function ReceiptSettingsForm({ signature, canEdit }: { signature: ReceiptSignature | null; canEdit: boolean }) {
  const [state, action, pending] = useActionState(saveReceiptSignature, {} as ActionResult);
  useActionToast(state);
  const [fileName, setFileName] = useState("");
  // a prévia muda de endereço a cada versão salva (o navegador não reaproveita a imagem antiga)
  const preview = signature ? `/financeiro/recibos/assinatura?v=${encodeURIComponent(signature.id)}` : null;

  return (
    <SectionCard aria-labelledby="receipt-settings-title">
      <SectionHeader
        title="Assinatura dos recibos de doação"
        titleId="receipt-settings-title"
        description={
          signature
            ? `Versão atual de ${dateTime.format(new Date(signature.createdAt))}. Trocar não muda os recibos já emitidos.`
            : "Sem assinatura cadastrada: os recibos só podem ser emitidos depois de cadastrá-la."
        }
      />
      <ActionForm action={action} result={state} className="grid gap-3 p-3">
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5" data-field="presidentName" data-field-managed="">
            <Label htmlFor="receipt-president">Nome do presidente</Label>
            <Input
              id="receipt-president"
              name="presidentName"
              className="uppercase"
              defaultValue={signature?.presidentName ?? ""}
              required
              minLength={3}
              maxLength={120}
              disabled={!canEdit}
            />
            <FieldError name="presidentName" />
          </div>
          <div className="grid gap-1.5" data-field="presidentCpf" data-field-managed="">
            <Label htmlFor="receipt-president-cpf">CPF do presidente</Label>
            <DocumentInput
              accept="cpf"
              id="receipt-president-cpf"
              name="presidentCpf"
              defaultValue={signature?.presidentCpf ?? ""}
              required
              className="num"
              disabled={!canEdit}
            />
            <FieldError name="presidentCpf" />
          </div>
        </div>
        <div className="grid gap-1.5" data-field="signature" data-field-managed="">
          <Label htmlFor="receipt-signature">Assinatura (PNG, fundo transparente ou branco, até 1 MB)</Label>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element -- imagem privada do grupo, servida pela rota
            <img
              src={preview}
              alt="Assinatura atual do presidente"
              className="h-20 w-fit max-w-full surface bg-card object-contain p-2"
            />
          )}
          {canEdit && (
            <FilePicker
              id="receipt-signature"
              name="signature"
              accept="image/png"
              required={!signature}
              onChange={(event) => setFileName(event.target.files?.[0]?.name ?? "")}
              text={fileName || (signature ? "Trocar a imagem…" : "Escolher a imagem…")}
            />
          )}
          <FieldError name="signature" />
        </div>
        {canEdit ? (
          <div>
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        ) : (
          <p className="m-0 text-xs text-muted-foreground">Só o Administrador do Financeiro troca a assinatura.</p>
        )}
      </ActionForm>
    </SectionCard>
  );
}
