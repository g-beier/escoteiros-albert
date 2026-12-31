"use client";

import { MonthPicker } from "@geas/ui/components/month-picker";
import { monthSlug } from "@/lib/tasks/dates";

/** Mês do Acompanhamento: só os meses com ações abrem; a troca mantém os filtros (`query`). */
export function AcoesMonthPicker({ month, months, query }: { month: string; months: string[]; query: string }) {
  return (
    <MonthPicker
      month={monthSlug(month)}
      available={months.map(monthSlug)}
      href={(value) => `/acoes/mes/${value}${query}`}
      subject="Mês de acompanhamento"
      emptyLabel="sem ações"
    />
  );
}
