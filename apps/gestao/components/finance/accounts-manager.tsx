"use client";

import { useActionState, useEffect, useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import {
  createAccount,
  deleteAccount,
  setAccountActive,
  updateAccount,
  type CatalogFormState,
} from "@/app/(financeiro)/financeiro/configuracoes/actions";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { LedgerCodeInput } from "@/components/finance/ledger-code-input";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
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
import { MoneyInput } from "@geas/ui/components/money-input";
import { Label, RequiredNote } from "@geas/ui/components/label";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { ACCOUNT_KINDS, accountDetails, type Account, type AccountKind } from "@/lib/finance/accounts";
import { centsToInput, dateBR, money } from "@/lib/format";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { ActionForm } from "@geas/ui/components/action-form";
import { RowContextMenu } from "@/components/shell/row-actions";
import { ActiveBadge, catalogActionGroups, CatalogRowActions, useCatalogCommand } from "@/components/shell/catalog-row";

/** Conta com quantos lançamentos e linhas de extrato a usam (com algum dos dois, não se exclui). */
export type AccountItem = Account & { usage: number; statements: number };

const initial: CatalogFormState = {};
const kindOptions = Object.entries(ACCOUNT_KINDS).map(([value, label]) => ({ value, label }));

export function AccountsManager({ accounts, canEdit }: { accounts: AccountItem[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<AccountItem | "new" | null>(null);
  return (
    <SectionCard aria-labelledby="accounts-title">
      <SectionHeader title="Contas" titleId="accounts-title">
        <SectionCount>
          {accounts.filter((a) => a.active).length} ativas de {accounts.length}
        </SectionCount>
        {canEdit && (
          <Button onClick={() => setEditing("new")}>
            <IconPlus data-icon="inline-start" /> Nova conta
          </Button>
        )}
      </SectionHeader>
      <Table>
        <TableCaption className="sr-only">Contas do grupo</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Nome</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Conta contábil</TableHead>
            <TableHead className="text-right">Saldo inicial</TableHead>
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
          {accounts.map((account) => (
            <AccountRow key={account.id} account={account} canEdit={canEdit} onEdit={() => setEditing(account)} />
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
          <DialogContent className="w-[min(36rem,calc(100%-2rem))]">
            {editing !== null && (
              <AccountForm
                key={editing === "new" ? "new" : editing.id}
                account={editing === "new" ? null : editing}
                onDone={() => setEditing(null)}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </SectionCard>
  );
}

/** Motivo de a conta não poder ser excluída, ou null. */
function accountInUse(account: AccountItem) {
  const parts = [
    account.usage > 0 && `${account.usage} ${account.usage === 1 ? "lançamento" : "lançamentos"}`,
    account.statements > 0 && `${account.statements} ${account.statements === 1 ? "linha" : "linhas"} de extrato`,
  ].filter(Boolean);
  return parts.length ? `Tem ${parts.join(" e ")}` : null;
}

function AccountRow({ account, canEdit, onEdit }: { account: AccountItem; canEdit: boolean; onEdit: () => void }) {
  const [run, pending] = useCatalogCommand();
  const details = accountDetails(account);
  const toggle = () => {
    const data = new FormData();
    data.set("id", account.id);
    data.set("active", String(!account.active));
    run(() => setAccountActive({}, data));
  };
  const groups = canEdit
    ? catalogActionGroups({
        onEdit,
        active: account.active,
        busy: pending,
        onToggle: toggle,
        deleteBlocked: accountInUse(account),
        onDelete: () =>
          run(() => deleteAccount(account.id), {
            title: `Excluir a conta “${account.name}”?`,
            description: "A conta nunca foi usada. Ela sai do cadastro e das formas de pagamento que a sugeriam.",
            confirmLabel: "Excluir conta",
          }),
      })
    : [];
  return (
    <RowContextMenu groups={groups} render={<TableRow className={cn(!account.active && "text-muted-foreground")} />}>
      <TableCell>
        <div className="font-medium" data-copy>
          {account.name}
        </div>
        {details && <div className="text-xs text-muted-foreground">{details}</div>}
      </TableCell>
      <TableCell>{ACCOUNT_KINDS[account.kind]}</TableCell>
      <TableCell className="num">{account.ledger_code ?? <span className="text-muted-foreground">—</span>}</TableCell>
      <TableCell className="text-right num">
        {money(account.opening_balance_cents / 100)}
        {account.opening_date && <div className="text-xs text-muted-foreground">em {dateBR(account.opening_date)}</div>}
      </TableCell>
      <TableCell className="text-right num" title="Lançamentos nesta conta">
        {account.usage}
      </TableCell>
      <TableCell>
        <ActiveBadge active={account.active} />
      </TableCell>
      {canEdit && (
        <TableCell>
          <CatalogRowActions name={account.name} groups={groups} onEdit={onEdit} />
        </TableCell>
      )}
    </RowContextMenu>
  );
}

function AccountForm({ account, onDone }: { account: AccountItem | null; onDone: () => void }) {
  const [state, action, pending] = useActionState(account ? updateAccount : createAccount, initial);
  const [kind, setKind] = useState<AccountKind>(account?.kind ?? "corrente");
  useActionToast(state);
  useEffect(() => {
    if (state.success) onDone();
  }, [state, onDone]);
  const field = (id: string) => `account-${account?.id ?? "new"}-${id}`;
  return (
    <ActionForm action={action} result={state} className="grid gap-3">
      <DialogHeader>
        <DialogTitle>{account ? `Editar ${account.name}` : "Nova conta"}</DialogTitle>
        <DialogDescription>
          Banco, agência e número ajudam a reconhecer o extrato. O saldo inicial é o saldo da conta na data de início.
        </DialogDescription>
      </DialogHeader>
      <RequiredNote />
      {account && <input type="hidden" name="id" value={account.id} />}
      <input type="hidden" name="kind" value={kind} />
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
        <div className="grid gap-1.5">
          <Label htmlFor={field("name")} required>
            Nome
          </Label>
          <Input
            id={field("name")}
            name="name"
            defaultValue={account?.name}
            maxLength={60}
            placeholder="Ex.: Conta corrente Sicredi"
            required
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={field("kind")}>Tipo</Label>
          <OptionSelect
            id={field("kind")}
            value={kind}
            onValueChange={(value) => setKind(value as AccountKind)}
            options={kindOptions}
          />
        </div>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_9rem]">
        <div className="grid gap-1.5">
          <Label htmlFor={field("bank")}>Banco</Label>
          <Input id={field("bank")} name="bank" defaultValue={account?.bank ?? ""} maxLength={60} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={field("branch")}>Agência</Label>
          <Input
            id={field("branch")}
            name="branch"
            defaultValue={account?.branch ?? ""}
            maxLength={20}
            className="num"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={field("number")}>Número</Label>
          <Input
            id={field("number")}
            name="number"
            defaultValue={account?.number ?? ""}
            maxLength={30}
            className="num"
          />
        </div>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor={field("opening-balance")}>Saldo inicial</Label>
          <MoneyInput
            id={field("opening-balance")}
            name="openingBalance"
            allowNegative
            defaultValue={account ? centsToInput(account.opening_balance_cents) : ""}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={field("opening-date")}>Data de início</Label>
          <Input id={field("opening-date")} name="openingDate" type="date" defaultValue={account?.opening_date ?? ""} />
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={field("ledger-code")}>Conta contábil</Label>
        <LedgerCodeInput id={field("ledger-code")} defaultValue={account?.ledger_code} className="w-44" />
        <p className="m-0 text-xs text-muted-foreground">
          Contrapartida na exportação para a contabilidade (ex.: a conta “Bancos” do plano de contas).
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : account ? "Salvar conta" : "Cadastrar conta"}
        </Button>
      </DialogFooter>
    </ActionForm>
  );
}
