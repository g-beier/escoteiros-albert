"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { axisTicks, type MonthTotals } from "@/lib/finance/dashboard";
import { MONTHS } from "@/lib/finance/export/period";
import { formatCents } from "@/lib/format";

const COMPACT = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const pad = (value: number) => String(value).padStart(2, "0");
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/**
 * Receitas e despesas de cada mês do ano, lado a lado. Cada mês leva aos lançamentos dele e mostra os valores ao passar
 * o mouse ou focar; no toque, o primeiro mostra os valores e o segundo abre. A legenda são os totais do ano, ao lado do gráfico (`ChartSwatch`).
 */
export function YearChart({
  months,
  year,
  currentMonth,
}: {
  months: MonthTotals[];
  year: number;
  currentMonth: number;
}) {
  const ref = useRef<HTMLElement>(null);
  const touching = useRef(false);
  const [touched, setTouched] = useState<number | null>(null);
  useEffect(() => {
    if (touched === null) return;
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setTouched(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [touched]);
  // estorno pode deixar o mês negativo: sem barra, com o valor na dica
  const ticks = axisTicks(Math.max(0, ...months.flatMap((month) => [month.income, month.expense])));
  const top = ticks[ticks.length - 1] || 1;
  const height = (cents: number) => `${Math.max(0, cents / top) * 100}%`;
  return (
    <figure
      ref={ref}
      className="m-0 flex min-h-52 min-w-0 @2xl:min-h-72"
      aria-label={`Receitas e despesas por mês em ${year}`}
    >
      <div className="flex flex-1 gap-2">
        <div aria-hidden className="relative mb-6 w-11 shrink-0 num text-xs text-muted-foreground">
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 whitespace-nowrap"
              style={{ bottom: height(tick) }}
            >
              {COMPACT.format(tick / 100)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden className="absolute inset-x-0 top-0 bottom-6">
            {ticks.map((tick) => (
              <span
                key={tick}
                // a linha do zero é a base das barras; as outras só guiam o olho
                className={cn("absolute inset-x-0 border-t", tick === 0 ? "border-input" : "border-border/70")}
                style={{ bottom: height(tick) }}
              />
            ))}
          </div>
          <ol className="absolute inset-0 m-0 grid list-none grid-cols-12 p-0">
            {months.map((month, index) => {
              const number = index + 1;
              const range = `de=${year}-${pad(number)}-01&ate=${year}-${pad(number)}-${lastDay(year, number)}`;
              return (
                <li key={number} className="relative">
                  <Link
                    href={`/financeiro/lancamentos/movimentacoes?${range}`}
                    aria-label={`${MONTHS[index]}: receitas ${formatCents(month.income)}, despesas ${formatCents(month.expense)}`}
                    onPointerDown={(event) => {
                      touching.current = event.pointerType === "touch";
                    }}
                    onClick={(event) => {
                      if (!touching.current || touched === number) return;
                      event.preventDefault();
                      setTouched(number);
                    }}
                    className="peer flex h-full flex-col rounded-md hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <span className="flex min-h-0 flex-1 items-end justify-center gap-0.5">
                      <span
                        className="w-2/5 max-w-4 rounded-t-sm bg-income-fill"
                        style={{ height: height(month.income) }}
                      />
                      <span
                        className="w-2/5 max-w-4 rounded-t-sm bg-expense-fill"
                        style={{ height: height(month.expense) }}
                      />
                    </span>
                    <span
                      className={cn(
                        "flex h-6 shrink-0 items-end justify-center text-xs text-muted-foreground",
                        number === currentMonth && "font-semibold text-foreground",
                      )}
                    >
                      <span className="sm:hidden">{MONTHS[index][0]}</span>
                      <span className="max-sm:hidden">{MONTHS[index].slice(0, 3).toLowerCase()}</span>
                    </span>
                  </Link>
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none invisible absolute top-0 z-10 grid gap-0.5 rounded-lg bg-popover px-2.5 py-2 text-xs whitespace-nowrap text-popover-foreground shadow-md ring-1 ring-foreground/10 peer-hover:visible peer-focus-visible:visible",
                      index < 6 ? "left-full" : "right-full",
                      touched === number && "visible",
                    )}
                  >
                    <span className="font-semibold">{MONTHS[index]}</span>
                    <span className="flex items-center gap-1.5 num">
                      <ChartSwatch series="income" /> {formatCents(month.income)}
                    </span>
                    <span className="flex items-center gap-1.5 num">
                      <ChartSwatch series="expense" /> {formatCents(month.expense)}
                    </span>
                    {touched === number && <span className="text-muted-foreground">Toque de novo para abrir</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </figure>
  );
}

/** Amostra da cor da série, ao lado do rótulo ou do valor dela. */
export function ChartSwatch({ series }: { series: "income" | "expense" }) {
  return (
    <span
      aria-hidden
      className={cn("size-2.5 shrink-0 rounded-[3px]", series === "income" ? "bg-income-fill" : "bg-expense-fill")}
    />
  );
}
