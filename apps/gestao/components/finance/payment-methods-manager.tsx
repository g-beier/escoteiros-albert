"use client";

import { useActionState, useEffect, useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import {
  deletePaymentMethod,
  savePaymentMethod,
  setPaymentMethodActive,
  type CatalogFormState,
} from "@/app/(financeiro)/financeiro/configuracoes/actions";
import { ActionForm } from "@geas/ui/components/action-form";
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
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { CATALOG_KINDS } from "@/lib/finance/catalogs";
import { RowContextMenu } from "@/components/shell/row-actions";
import { ActiveBadge, catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";

export type PaymentMethodItem = {
  id: string;
  name: string;
  active: boolean;
  usage: number;
  /** Conta usada quando o lançamento não informa outra. */
  defaultAccountId: string | null;
};

const initial: CatalogFormState = {};
const { maxLength } = CATALOG_KINDS.payment_methods;

/** Formas de pagamento: nome e conta padrão (sugerida nos lançamentos), como Contas: Nova + diálogo, ⋯ por linha. */
export function PaymentMethodsManager({
  items,
  accounts,
  canEdit,
}: {
  items: PaymentMethodItem[];
  /** Contas ativas, para a conta padrão. */
  accounts: Option[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<PaymentMethodItem | "new" | null>(null);
  const accountName = (id: string | null) => accounts.find((a) => a.value === id)?.label;
  return (
    <SectionCard aria-labelledby="payment-methods-title">
      <SectionHeader title="Formas de pagamento" titleId="payment-methods-title">
        <SectionCount>
          {items.filter((i) => i.active).length} ativas de {items.length}
        </SectionCount>
        {canEdit && (
          <Button onClick={() => setEditing("new")}>
            <IconPlus data-icon="inline-start" /> Nova forma de pagamento
          </Button>
        )}
      </SectionHeader>
      <Table>
        <TableCaption className="sr-only">Formas de pagamento do grupo</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Nome</TableHead>
            <TableHead>Conta padrão</TableHead>
            <TableHead className="text-right">Uso</TableHead>
            <TableHead className="w-24">Status</TableHead>
            {canEdit && (
              <TableHead className="w-20">
                <span className="sr-only">Ações</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <PaymentMethodRow
              key={item.id}
              item={item}
              account={accountName(item.defaultAccountId)}
              canEdit={canEdit}
              onEdit={() => setEditing(item)}
            />
          ))}
        </TableBody>
      </Table>
      {canEdit && (
        <Dialog
          open={editing !== null}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        >
          <DialogContent className="w-[min(30rem,calc(100%-2rem))]">
            {editing !== null && (
              <PaymentMethodForm
                key={editing === "new" ? "new" : editing.id}
                item={editing === "new" ? null : editing}
                accounts={accounts}
                onDone={() => setEditing(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </SectionCard>
  );
}

function PaymentMethodRow({
  item,
  account,
  canEdit,
  onEdit,
}: {
  item: PaymentMethodItem;
  account: string | undefined;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const [run, pending] = useCatalogCommand();
  const groups = canEdit
    ? catalogActionGroups({
        onEdit,
        active: item.active,
        busy: pending,
        onToggle: () => run(() => setPaymentMethodActive(item.id, !item.active)),
        deleteBlocked: item.usage > 0 ? `Tem ${item.usage} ${item.usage === 1 ? "lançamento" : "lançamentos"}` : null,
        onDelete: () =>
          run(() => deletePaymentMethod(item.id), {
            title: `Excluir a forma de pagamento “${item.name}”?`,
            description: "Ela nunca foi usada num lançamento e sai do cadastro.",
            confirmLabel: "Excluir forma de pagamento",
          }),
      })
    : [];
  return (
    <RowContextMenu groups={groups} render={<TableRow className={cn(!item.active && "text-muted-foreground")} />}>
      <TableCell className="font-medium">
        <span data-copy>{item.name}</span>
      </TableCell>
      <TableCell>{account ?? <span className="text-muted-foreground">—</span>}</TableCell>
      <TableCell className="text-right num" title="Lançamentos com esta forma de pagamento">
        {item.usage}
      </TableCell>
      <TableCell>
        <ActiveBadge active={item.active} />
      </TableCell>
      {canEdit && (
        <TableCell>
          <CatalogRowActions name={item.name} groups={groups} onEdit={onEdit} />
        </TableCell>
      )}
    </RowContextMenu>
  );
}

function PaymentMethodForm({
  item,
  accounts,
  onDone,
}: {
  item: PaymentMethodItem | null;
  accounts: Option[];
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(savePaymentMethod, initial);
  const [account, setAccount] = useState(item?.defaultAccountId ?? "");
  useActionToast(state);
  useEffect(() => {
    if (state.success) onDone();
  }, [state, onDone]);
  const field = (id: string) => `payment-method-${item?.id ?? "new"}-${id}`;
  return (
    <ActionForm action={action} result={state} className="grid gap-3">
      <DialogHeader>
        <DialogTitle>{item ? `Editar ${item.name}` : "Nova forma de pagamento"}</DialogTitle>
        <DialogDescription>
          A conta padrão vem preenchida nos lançamentos desta forma (ex.: Dinheiro → Caixa) e pode ser trocada em cada
          um.
        </DialogDescription>
      </DialogHeader>
      {item && <input type="hidden" name="id" value={item.id} />}
      <input type="hidden" name="defaultAccountId" value={account} />
      <input type="hidden" name="previousAccountId" value={item?.defaultAccountId ?? ""} />
      <div className="grid gap-1.5">
        <Label htmlFor={field("name")}>Nome</Label>
        <Input
          id={field("name")}
          name="name"
          defaultValue={item?.name}
          minLength={2}
          maxLength={maxLength}
          placeholder="Ex.: Pix"
          required
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={field("account")}>Conta padrão (opcional)</Label>
        <OptionSelect
          id={field("account")}
          value={account}
          onValueChange={setAccount}
          options={accounts}
          emptyLabel="Nenhuma"
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : item ? "Salvar forma de pagamento" : "Cadastrar forma de pagamento"}
        </Button>
      </DialogFooter>
    </ActionForm>
  );
}
