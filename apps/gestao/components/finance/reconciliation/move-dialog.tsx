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
import { Label } from "@geas/ui/components/label";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";
import type { OpenEntry } from "@/lib/finance/reconciliation";
import { brl } from "./parts";

export function MoveDialog({
  entry,
  accounts,
  pending,
  onClose,
  onConfirm,
}: {
  entry: OpenEntry | null;
  accounts: Option[];
  pending: boolean;
  onClose: () => void;
  onConfirm: (entry: OpenEntry, accountId: string) => void;
}) {
  const [accountId, setAccountId] = useState("");
  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
          setAccountId("");
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Trocar a conta do lançamento</DialogTitle>
          <DialogDescription>
            {entry && (
              <>
                “{entry.name}” (<span className="num">{brl(entry.totalCents)}</span>) sai desta conciliação e passa para
                a conta escolhida.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          id="move-form"
          className="grid gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (entry && accountId) onConfirm(entry, accountId);
          }}
        >
          <Label htmlFor="move-account">Nova conta</Label>
          <OptionSelect
            id="move-account"
            value={accountId}
            onValueChange={setAccountId}
            options={accounts}
            placeholder="Escolha a conta…"
          />
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="move-form" disabled={pending || !accountId}>
            {pending ? "Salvando…" : "Trocar conta"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
