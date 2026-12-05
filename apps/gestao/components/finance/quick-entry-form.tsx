"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { FieldIds } from "@geas/ui/lib/field-error";
import { showActionError } from "@geas/ui/lib/use-action-toast";
import { IconCamera } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import {
  Field as ChoiceField,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@geas/ui/components/field";
import { Input } from "@geas/ui/components/input";
import { MoneyInput } from "@geas/ui/components/money-input";
import { FilePicker } from "@geas/ui/components/file-picker";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { RadioGroup, RadioGroupItem } from "@geas/ui/components/radio-group";
import { Textarea } from "@geas/ui/components/textarea";
import { EntryNameLabel } from "@/components/finance/entries/entry-name-label";
import { quickEntry } from "@/app/(gestao)/rapido/actions";
import { upload } from "@/components/finance/entries/entry-attachments";
import { ATTACHMENT_ACCEPT, attachmentProblem } from "@/lib/finance/attachments";
import { ATTACHMENTS_ENABLED } from "@/lib/features";
import { formatCents } from "@/lib/format";
import { parseMoneyToCents } from "@/lib/money";
import { enqueue, isConnectionError, offlineQueueAvailable, type QueuedEntry } from "@/lib/offline-queue";
import { quickDoneHref } from "@/lib/quick";
import { useToday } from "@/components/shell/use-today";

// Lançamento pelo registro rápido (celular): só o essencial, receita ou despesa (sem rubrica: entra em "1 Receitas" ou
// "2 Despesas") e o comprovante (se ligado, `lib/features.ts`). A conta é a padrão da forma de pagamento (ou "A definir");
// rubrica, documento, rateio e conciliação quem revisa completa. Sem sinal, o lançamento vai para a fila do aparelho
// (lib/offline-queue.ts) e é enviado quando a conexão voltar; o comprovante não entra na fila (anexa-se depois).

type Direction = "saida" | "entrada";
const BIG = "h-11 text-base";
/** Enviar fica preso ao pé da tela no celular (o formulário é longo e o teclado cobre o fim). */
const STICKY_SUBMIT =
  "sticky bottom-0 z-10 -mx-4 -mb-4 grid gap-2 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:m-0 sm:border-0 sm:bg-transparent sm:p-0";

const Field = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => (
  <div className="grid gap-1.5">
    <Label htmlFor={id}>{label}</Label>
    {children}
  </div>
);

/** Campo da action → id do controle (os que não têm `name` próprio no formulário). */
const QUICK_ENTRY_IDS: FieldIds = (field) =>
  ({ totalCents: "quick-total", paymentMethodId: "quick-payment", date: "quick-date", name: "quick-name" })[field];
export function QuickEntryForm({
  paymentMethods,
  today: serverToday,
  userId,
}: {
  paymentMethods: { id: string; name: string; active: boolean }[];
  today: string;
  /** Dono dos registros guardados na fila sem sinal. */
  userId: string;
}) {
  const router = useRouter();
  const today = useToday(serverToday);
  const [pending, startTransition] = useTransition();
  const [direction, setDirection] = useState<Direction>("saida");
  const [paymentMethodId, setPaymentMethodId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [step, setStep] = useState<string | null>(null);
  /** Muda depois de guardar na fila: o formulário volta limpo para o próximo registro. */
  const [formKey, setFormKey] = useState(0);
  const methods = paymentMethods.filter((m) => m.active).map((m) => ({ value: m.id, label: m.name }));

  function onFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = [...(event.target.files ?? [])];
    const problem = picked.map(attachmentProblem).find(Boolean);
    if (problem) {
      toast.error(problem);
      event.target.value = "";
      return;
    }
    setFiles(picked);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const cents = Math.abs(parseMoneyToCents(String(data.get("total") ?? "")) ?? 0);
    if (!cents) {
      showActionError(form, { error: "Informe o valor.", field: "totalCents" }, QUICK_ENTRY_IDS);
      return;
    }
    if (!paymentMethodId) {
      showActionError(form, { error: "Escolha a forma de pagamento.", field: "paymentMethodId" }, QUICK_ENTRY_IDS);
      return;
    }
    const payload: QueuedEntry = {
      date: String(data.get("date") ?? ""),
      name: String(data.get("name") ?? "").trim(),
      paymentMethodId,
      totalCents: direction === "saida" ? -cents : cents,
      description: String(data.get("description") ?? "").trim() || null,
      notes: String(data.get("notes") ?? "").trim() || null,
    };
    // a mesma chave online e na fila: se a resposta se perder no caminho, o reenvio não grava de novo
    const clientKey = crypto.randomUUID();
    const queue = async () => {
      const label = `${direction === "saida" ? "Despesa" : "Receita"} ${formatCents(cents)} · ${payload.name}`;
      await enqueue({ kind: "lancamento", key: clientKey, userId, label, payload });
      setStep(null);
      setFiles([]);
      setPaymentMethodId("");
      setFormKey((key) => key + 1);
      toast.success("Sem sinal: lançamento guardado na fila. Vai ser enviado quando a conexão voltar.");
      if (files.length) toast.warning("O comprovante não vai pela fila: anexe depois, no lançamento.");
    };
    startTransition(async () => {
      setStep("Salvando…");
      const canQueue = offlineQueueAvailable();
      if (canQueue && !navigator.onLine) return queue();
      let result: Awaited<ReturnType<typeof quickEntry>>;
      try {
        result = await quickEntry({ ...payload, clientKey });
      } catch (error) {
        if (canQueue && isConnectionError(error)) return queue();
        throw error;
      }
      if (result.error || !result.id) {
        setStep(null);
        showActionError(form, { ...result, error: result.error ?? "Não foi possível salvar." }, QUICK_ENTRY_IDS);
        return;
      }
      for (const file of files) {
        setStep(`Enviando “${file.name}”…`);
        const error = await upload(result.id, file);
        if (error) toast.error(`${error} O lançamento foi salvo: anexe o comprovante depois, no lançamento.`);
      }
      router.push(quickDoneHref("lancamento", result.id));
    });
  }

  return (
    <form key={formKey} onSubmit={submit} className="grid gap-4">
      <fieldset className="m-0 grid gap-2 border-0 p-0">
        <legend className="mb-1.5 text-xs font-medium">Tipo</legend>
        <p className="m-0 -mt-1 text-xs text-muted-foreground">A rubrica quem revisa escolhe depois.</p>
        <RadioGroup
          value={direction}
          onValueChange={(value) => setDirection(value as Direction)}
          className="grid gap-2 sm:grid-cols-2"
          aria-label="Tipo"
        >
          {(
            [
              ["saida", "Despesa", "Pagamento, compra, reembolso"],
              ["entrada", "Receita", "Recebimento, doação, venda"],
            ] as const
          ).map(([value, title, examples]) => (
            <FieldLabel key={value} htmlFor={`quick-direction-${value}`} className="has-data-checked:border-primary">
              <ChoiceField orientation="horizontal">
                <FieldContent>
                  <FieldTitle>{title}</FieldTitle>
                  <FieldDescription className="italic">Ex.: {examples}</FieldDescription>
                </FieldContent>
                <RadioGroupItem value={value} id={`quick-direction-${value}`} />
              </ChoiceField>
            </FieldLabel>
          ))}
        </RadioGroup>
      </fieldset>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field id="quick-total" label="Valor">
          <MoneyInput id="quick-total" name="total" required groupClassName="h-11" />
        </Field>
        <Field id="quick-date" label="Data">
          <Input
            id="quick-date"
            name="date"
            type="date"
            defaultValue={today}
            max={today}
            required
            className={`${BIG} num`}
          />
        </Field>
      </div>
      <div className="grid gap-1.5">
        <EntryNameLabel htmlFor="quick-name" detail="descricao" />
        <Input
          id="quick-name"
          name="name"
          required
          minLength={2}
          maxLength={200}
          placeholder="Ex.: Mercado Bom Preço"
          autoComplete="off"
          className={BIG}
        />
      </div>
      <Field id="quick-payment" label="Forma de pagamento">
        <OptionSelect
          id="quick-payment"
          value={paymentMethodId}
          onValueChange={setPaymentMethodId}
          options={methods}
          className={BIG}
        />
      </Field>
      <Field id="quick-description" label="Descrição (opcional)">
        <Input
          id="quick-description"
          name="description"
          maxLength={200}
          placeholder="Ex.: lanche do acampamento"
          autoComplete="off"
          className={BIG}
        />
      </Field>
      {ATTACHMENTS_ENABLED && (
        <div className="grid gap-1.5">
          <Label htmlFor="quick-receipt">Comprovante (opcional)</Label>
          <FilePicker
            id="quick-receipt"
            size="lg"
            icon={<IconCamera className="size-5 shrink-0 text-muted-foreground" aria-hidden />}
            text={files.length ? files.map((f) => f.name).join(", ") : "Foto ou PDF da nota ou recibo…"}
            multiple
            accept={ATTACHMENT_ACCEPT}
            onChange={onFiles}
            disabled={pending}
          />
        </div>
      )}
      <Field id="quick-notes" label="Observações (opcional)">
        <Textarea id="quick-notes" name="notes" maxLength={2000} rows={2} />
      </Field>
      <div className={STICKY_SUBMIT}>
        <Button type="submit" size="lg" className={BIG} disabled={pending}>
          {step ?? "Registrar"}
        </Button>
      </div>
    </form>
  );
}
