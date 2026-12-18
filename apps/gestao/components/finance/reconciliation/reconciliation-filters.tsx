"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Toggle } from "@geas/ui/components/toggle";
import { isWholeMonth, monthLabel, reconciliationHref, shiftMonth } from "@/lib/finance/reconciliation";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Conta e período da conciliação, guardados na URL (`conta`, `de`, `ate`). O ritual é mensal: o período é um mês, com
 * ‹ › para o anterior e o seguinte; "Outro período" abre as datas livres, que valem quando ficam completas e em ordem
 * (com uma pausa curta, para não recarregar a cada dígito digitado).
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
  const [custom, setCustom] = useState(!isWholeMonth({ from, to }));
  const go = (conta: string, de: string, ate: string) => router.push(reconciliationHref({ conta, de, ate }));
  const goMonth = (delta: number) => {
    const month = shiftMonth({ from }, delta);
    go(accountId, month.from, month.to);
  };

  useEffect(() => {
    if (!custom) return;
    if (period.from === from && period.to === to) return;
    if (!DATE.test(period.from) || !DATE.test(period.to) || period.from > period.to) return;
    const timer = setTimeout(
      () => router.replace(reconciliationHref({ conta: accountId, de: period.from, ate: period.to })),
      500,
    );
    return () => clearTimeout(timer);
  }, [custom, period, from, to, accountId, router]);
  const reversed = DATE.test(period.from) && DATE.test(period.to) && period.from > period.to;
  const previous = shiftMonth({ from }, -1);
  const next = shiftMonth({ from }, 1);

  return (
    <form
      className="grid w-full gap-2 sm:ml-auto sm:flex sm:w-auto sm:flex-wrap sm:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        go(accountId, period.from, period.to);
      }}
    >
      <div className="grid gap-1 sm:min-w-44">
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
      <div className="flex flex-wrap items-end gap-2">
        {custom ? (
          <div className="flex flex-wrap items-end gap-2">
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
          </div>
        ) : (
          <div className="grid gap-1">
            <span id="rec-month-label" className="text-xs font-medium">
              Mês
            </span>
            <div role="group" aria-labelledby="rec-month-label" className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Mês anterior (${monthLabel(previous)})`}
                onClick={() => goMonth(-1)}
              >
                <IconChevronLeft aria-hidden />
              </Button>
              <span className="min-w-24 text-center num text-sm font-semibold" aria-live="polite">
                {monthLabel({ from })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={`Mês seguinte (${monthLabel(next)})`}
                onClick={() => goMonth(1)}
              >
                <IconChevronRight aria-hidden />
              </Button>
            </div>
          </div>
        )}
        <Toggle
          variant="outline"
          pressed={custom}
          onPressedChange={(value) => {
            setCustom(value);
            // voltar ao mês: o mês do início do período escolhido
            if (!value && !isWholeMonth({ from, to })) {
              const month = shiftMonth({ from }, 0);
              go(accountId, month.from, month.to);
            }
          }}
        >
          Outro período
        </Toggle>
      </div>
      {custom && reversed && (
        <p role="alert" className="m-0 basis-full text-xs text-destructive">
          A data inicial é depois da final.
        </p>
      )}
    </form>
  );
}
