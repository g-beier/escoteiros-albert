"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { reconciliationHref } from "@/lib/finance/reconciliation";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Conta e período da conciliação, guardados na URL (`conta`, `de`, `ate`). Valem na hora: a conta ao escolher, as
 * datas quando ficam completas e em ordem (com uma pausa curta, para não recarregar a cada dígito digitado).
 */
export function ReconciliationFilters({
  accounts,
  accountId,
  from,
  to,
}: {
  accounts: Option[];
  accountId: string;
  from: string;
  to: string;
}) {
  const router = useRouter();
  const [period, setPeriod] = useState({ from, to });
  const go = (conta: string, de: string, ate: string) => router.push(reconciliationHref({ conta, de, ate }));

  useEffect(() => {
    if (period.from === from && period.to === to) return;
    if (!DATE.test(period.from) || !DATE.test(period.to) || period.from > period.to) return;
    const timer = setTimeout(
      () => router.replace(reconciliationHref({ conta: accountId, de: period.from, ate: period.to })),
      500,
    );
    return () => clearTimeout(timer);
  }, [period, from, to, accountId, router]);
  const reversed = DATE.test(period.from) && DATE.test(period.to) && period.from > period.to;

  return (
    <form
      className="flex flex-wrap items-end gap-2 sm:ml-auto"
      onSubmit={(event) => {
        event.preventDefault();
        go(accountId, period.from, period.to);
      }}
    >
      <div className="grid min-w-44 gap-1">
        <Label htmlFor="rec-account" className="text-xs">
          Conta
        </Label>
        <OptionSelect
          id="rec-account"
          value={accountId}
          options={accounts}
          onValueChange={(conta) => conta && go(conta, from, to)}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="rec-from" className="text-xs">
          De
        </Label>
        <Input
          id="rec-from"
          type="date"
          value={period.from}
          onChange={(e) => setPeriod({ ...period, from: e.target.value })}
          className="w-38 num"
          required
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="rec-to" className="text-xs">
          Até
        </Label>
        <Input
          id="rec-to"
          type="date"
          value={period.to}
          onChange={(e) => setPeriod({ ...period, to: e.target.value })}
          className="w-38 num"
          required
        />
      </div>
      {reversed && (
        <p role="alert" className="m-0 basis-full text-xs text-destructive">
          A data inicial é depois da final.
        </p>
      )}
    </form>
  );
}
