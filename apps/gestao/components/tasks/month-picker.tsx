"use client";

import { MonthPicker } from "@/components/shell/month-picker";
import { monthSlug } from "@/lib/tasks/dates";

/** Mês do Acompanhamento: só os meses com ações abrem; a troca mantém os filtros (`query`). */
export function AcoesMonthPicker({ month, months, query }: { month: string; months: string[]; query: string }) {
  return (
    <MonthPicker
      month={month}
      available={months}
      href={(value) => `/acoes/mes/${monthSlug(value)}${query}`}
      subject="Mês de acompanhamento"
      emptyLabel="sem ações"
    />
  );
}
