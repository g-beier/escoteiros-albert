"use client";

import { useRouter } from "next/navigation";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";
import { FilterBar, FilterField } from "@geas/ui/components/filter-bar";
import { MonthPicker } from "@geas/ui/components/month-picker";
import { useToday } from "@/components/shell/use-today";
import { useLineView } from "./use-line-view";
import { isWholeMonth, reconciliationHref, shiftMonth } from "@/lib/finance/reconciliation";

/**
 * Período da conciliação no cabeçalho (`de`, `ate` na URL), o mesmo seletor de mês das outras telas: o ritual é
 * mensal, então escolhe-se um mês; "Outro período" (De/Até) fica embaixo, no mesmo popover. Não há extrato do futuro:
 * o seletor vai até hoje.
 */
export function ReconciliationPeriod({
  accountId,
  from,
  to,
  today: serverToday,
}: {
  accountId: string;
  from: string;
  to: string;
  today: string;
}) {
  const today = useToday(serverToday);
  const router = useRouter();
  const [mostrar] = useLineView();
  const whole = isWholeMonth({ from, to });
  return (
    <MonthPicker
      month={whole ? from.slice(0, 7) : null}
      max={today}
      href={(month) => {
        const period = shiftMonth({ from: `${month}-01` }, 0);
        return reconciliationHref({ conta: accountId, de: period.from, ate: period.to, mostrar });
      }}
      period={{
        from,
        to,
        onApply: (de, ate) => router.push(reconciliationHref({ conta: accountId, de, ate, mostrar })),
      }}
      subject="Período da conciliação"
    />
  );
}

/** Conta conciliada (`conta` na URL), na barra de filtros; o período continua o mesmo. */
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
  const [mostrar] = useLineView();
  return (
    <FilterBar>
      <FilterField label="Conta" htmlFor="rec-account">
        <OptionSelect
          id="rec-account"
          value={accountId}
          options={accounts}
          className="w-52"
          onValueChange={(conta) => conta && router.push(reconciliationHref({ conta, de: from, ate: to, mostrar }))}
        />
      </FilterField>
    </FilterBar>
  );
}
