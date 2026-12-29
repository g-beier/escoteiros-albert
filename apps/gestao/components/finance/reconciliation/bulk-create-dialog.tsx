"use client";

import { useState } from "react";
import { Button } from "@geas/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { Toggle } from "@geas/ui/components/toggle";
import { ENTRY_NAME_LABEL } from "@/lib/finance/entry-name";
import { guessPaymentMethod, suggestedEntryName, type OpenLine } from "@/lib/finance/reconciliation";
import { dateBR } from "@/lib/format";
import { Amount, type PaymentMethodOption } from "./parts";

export type BulkItem = { lineId: string; name: string; paymentMethodId: string };

/**
 * Cria um lançamento por linha selecionada, já conciliado. Rubrica automática pelo sinal
 * (entrada → 1 Receitas, saída → 2 Despesas); histórico e forma editáveis por linha.
 */
export function BulkCreateDialog({
  lines,
  paymentMethods,
  pending,
  onClose,
  onConfirm,
}: {
  lines: OpenLine[] | null;
  paymentMethods: PaymentMethodOption[];
  pending: boolean;
  onClose: () => void;
  onConfirm: (items: BulkItem[]) => void;
}) {
  return (
    <Dialog
      open={lines !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-[min(56rem,calc(100%-2rem))] lg:max-w-[80vw]">
        {lines && (
          <BulkCreateForm
            key={lines.map((l) => l.id).join()}
            lines={lines}
            paymentMethods={paymentMethods}
            pending={pending}
            onClose={onClose}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export const BULK_BATCH = 500;
const BULK_VISIBLE = 300;

function BulkCreateForm({
  lines,
  paymentMethods,
  pending,
  onClose,
  onConfirm,
}: {
  lines: OpenLine[];
  paymentMethods: PaymentMethodOption[];
  pending: boolean;
  onClose: () => void;
  onConfirm: (items: BulkItem[]) => void;
}) {
  const [items, setItems] = useState<BulkItem[]>(() =>
    lines.map((line) => ({
      lineId: line.id,
      name: suggestedEntryName(line),
      paymentMethodId: guessPaymentMethod(line, paymentMethods) ?? "",
    })),
  );
  const [allMethod, setAllMethod] = useState("");
  const [showAll, setShowAll] = useState(false);
  const options = paymentMethods.filter((m) => m.active).map((m) => ({ value: m.id, label: m.name }));
  const update = (index: number, patch: Partial<BulkItem>) =>
    setItems((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const isReady = (item: BulkItem) => !!item.paymentMethodId && item.name.trim().length >= 2;
  const ready = items.filter(isReady);
  const missing = items.length - ready.length;
  const income = lines.filter((l) => l.amountCents > 0).length;
  // por padrão, só as que faltam completar; as prontas ficam a um clique
  const rows = lines.map((line, index) => ({ line, index })).filter(({ index }) => showAll || !isReady(items[index]));
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready.length) onConfirm(ready);
      }}
    >
      <DialogHeader>
        <DialogTitle>
          Criar lançamentos a partir de {lines.length.toLocaleString("pt-BR")} {lines.length === 1 ? "linha" : "linhas"}{" "}
          do extrato
        </DialogTitle>
        <DialogDescription>
          Cada linha vira um lançamento já conciliado, com uma rubrica automática:
          {income > 0 && (
            <>
              {" "}
              {income} {income === 1 ? "entrada vai" : "entradas vão"} para <strong>1 Receitas</strong>
            </>
          )}
          {income > 0 && income < lines.length && " e"}
          {income < lines.length && (
            <>
              {" "}
              {lines.length - income} {lines.length - income === 1 ? "saída vai" : "saídas vão"} para{" "}
              <strong>2 Despesas</strong>
            </>
          )}
          . Depois, recategorize em Lançamentos › Detalhamento (filtrando pelas rubricas raiz).
        </DialogDescription>
      </DialogHeader>
      <p className="m-0 text-xs">
        <strong className="num">{ready.length.toLocaleString("pt-BR")}</strong>{" "}
        {ready.length === 1 ? "pronta" : "prontas"} (forma de pagamento sugerida)
        {missing > 0 && (
          <>
            {" "}
            · <strong className="num text-warning">{missing.toLocaleString("pt-BR")}</strong> sem forma de pagamento:
            complete aqui, ou ficam marcadas para depois
          </>
        )}
      </p>
      <div className="grid gap-1.5">
        <Label htmlFor="bulk-method">Forma de pagamento</Label>
        <div className="flex flex-wrap items-center gap-2">
          <OptionSelect
            id="bulk-method"
            className="w-56"
            value={allMethod}
            onValueChange={setAllMethod}
            options={options}
            placeholder="Escolha…"
          />
          <Button
            type="button"
            variant="outline"
            disabled={!allMethod || !missing}
            onClick={() =>
              setItems((current) =>
                current.map((item) => (item.paymentMethodId ? item : { ...item, paymentMethodId: allMethod })),
              )
            }
          >
            Aplicar às que faltam
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={!allMethod}
            onClick={() => setItems((current) => current.map((item) => ({ ...item, paymentMethodId: allMethod })))}
          >
            Aplicar a todas
          </Button>
          <Toggle variant="outline" className="ml-auto" pressed={showAll} onPressedChange={setShowAll}>
            Mostrar também as prontas
          </Toggle>
        </div>
      </div>
      {rows.length > 0 ? (
        <div className="max-h-[50vh] overflow-y-auto rounded-md border">
          <Table className="min-w-0 text-xs">
            <TableHeader className="sticky top-0 z-10">
              <TableRow>
                <TableHead className="px-2">Data</TableHead>
                <TableHead className="px-2">{ENTRY_NAME_LABEL}</TableHead>
                <TableHead className="px-2">Forma</TableHead>
                <TableHead className="px-2 text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice(0, BULK_VISIBLE).map(({ line, index }) => (
                <TableRow key={line.id}>
                  <TableCell className="px-2 py-1 num whitespace-nowrap">{dateBR(line.date)}</TableCell>
                  <TableCell className="px-2 py-1">
                    <Input
                      aria-label={`${ENTRY_NAME_LABEL} da linha de ${dateBR(line.date)}`}
                      value={items[index].name}
                      maxLength={200}
                      title={line.description}
                      onChange={(event) => update(index, { name: event.target.value })}
                      aria-invalid={items[index].name.trim().length < 2 || undefined}
                    />
                  </TableCell>
                  <TableCell className="px-2 py-1">
                    <OptionSelect
                      aria-label={`Forma de pagamento da linha de ${dateBR(line.date)}`}
                      className="w-40"
                      value={items[index].paymentMethodId}
                      onValueChange={(value) => update(index, { paymentMethodId: value })}
                      options={options}
                      invalid={!items[index].paymentMethodId}
                    />
                  </TableCell>
                  <TableCell className="px-2 py-1 text-right">
                    <Amount cents={line.amountCents} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length > BULK_VISIBLE && (
            <p className="m-0 border-t px-2 py-1.5 text-xs text-muted-foreground">
              Mostrando {BULK_VISIBLE} de {rows.length.toLocaleString("pt-BR")}. Use “Aplicar às que faltam” para o
              restante.
            </p>
          )}
        </div>
      ) : (
        <p className="m-0 rounded-md border px-3 py-4 text-xs text-muted-foreground">
          Todas as linhas têm forma de pagamento sugerida. Marque “Mostrar também as prontas” para revisar.
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending || !ready.length}>
          {pending
            ? "Criando…"
            : missing
              ? `Criar ${ready.length.toLocaleString("pt-BR")} prontas (${missing.toLocaleString("pt-BR")} ficam para depois)`
              : `Criar ${ready.length.toLocaleString("pt-BR")} ${ready.length === 1 ? "lançamento" : "lançamentos"}`}
        </Button>
      </DialogFooter>
    </form>
  );
}
