"use client";

import { useId, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconSelector } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { selectTriggerClassName } from "@geas/ui/components/select";
import { cn } from "@geas/ui/lib/utils";
import { dateBR } from "@/lib/format";
import { monthName, monthRange, monthTitle } from "@/lib/tasks/dates";

/** Período livre (De/Até) oferecido abaixo dos meses; `onApply` recebe datas completas e em ordem. */
export type FreePeriod = { from: string; to: string; onApply: (from: string, to: string) => void };

/**
 * Seletor de mês do cabeçalho (o primeiro das ações, como o de ano): parece um select ("Mês [Março de 2027 ⇅]") e
 * abre o ano com ‹ › e os doze meses. `available` limita os meses que levam a algum lugar (os outros ficam apagados);
 * sem ele, todos valem e o ano anda livre. Com `period`, embaixo vem "Outro período" com De e Até; um período que não
 * é um mês inteiro chega como `month = null` e o botão mostra as datas. `max` (`AAAA-MM-DD`, em geral hoje) apaga os
 * meses e as datas depois dele.
 */
export function MonthPicker({
  month,
  available,
  max,
  href,
  period,
  subject = "Mês",
  emptyLabel = "sem dados",
}: {
  /** `AAAA-MM-01`, ou null quando o período escolhido não é um mês inteiro. */
  month: string | null;
  available?: string[];
  /** Último dia que se pode escolher. */
  max?: string;
  href: (month: string) => string;
  period?: FreePeriod;
  /** O que o mês escolhe, para o leitor de tela ("Mês de acompanhamento"). */
  subject?: string;
  /** Por que um mês fora de `available` não abre ("sem ações"). */
  emptyLabel?: string;
}) {
  const id = useId();
  const selectedMonth = useRef<HTMLAnchorElement>(null);
  const anchor = month ?? `${(period?.from ?? "").slice(0, 7)}-01`;
  const currentYear = anchor.slice(0, 4);
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(currentYear);
  const enabled = available ? new Set([...available, ...(month ? [month] : [])]) : null;
  const years = enabled ? [...new Set(Array.from(enabled, (value) => value.slice(0, 4)))].sort() : null;
  const step = (delta: number) => {
    if (!years) {
      const target = String(Number(year) + delta);
      return delta > 0 && max && target > max.slice(0, 4) ? undefined : target;
    }
    return years[years.indexOf(year) + delta];
  };
  const future = (value: string) => Boolean(max && value > max && value !== month);
  const previous = step(-1);
  const next = step(1);
  const text = month ? monthTitle(month) : period ? `${dateBR(period.from)} – ${dateBR(period.to)}` : "";

  return (
    <div className="flex items-center gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {month ? "Mês" : "Período"}
      </Label>
      <Popover
        open={open}
        onOpenChange={(value) => {
          if (value) setYear(currentYear);
          setOpen(value);
        }}
      >
        <PopoverTrigger
          id={id}
          data-size="default"
          className={cn(selectTriggerClassName, "min-w-36 hover:bg-muted")}
          aria-label={`${subject}: ${text}`}
        >
          <span className="flex-1 text-left num">{text}</span>
          <IconSelector className="text-muted-foreground" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 gap-2" initialFocus={month ? selectedMonth : undefined}>
          <PopoverTitle className="sr-only">Escolher {subject.toLowerCase()}</PopoverTitle>
          <div className="grid grid-cols-[auto_1fr_auto] items-center">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Ano anterior"
              disabled={!previous}
              onClick={() => previous && setYear(previous)}
            >
              <IconChevronLeft aria-hidden />
            </Button>
            <span className="text-center num text-sm font-medium" aria-live="polite">
              {year}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Próximo ano"
              disabled={!next}
              onClick={() => next && setYear(next)}
            >
              <IconChevronRight aria-hidden />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {monthRange(`${year}-01-01`, `${year}-12-01`).map((value) => {
              const label = monthName(value).slice(0, 3);
              return (!enabled || enabled.has(value)) && !future(value) ? (
                <Link
                  key={value}
                  ref={value === month ? selectedMonth : undefined}
                  href={href(value)}
                  scroll={false}
                  aria-label={monthTitle(value)}
                  aria-current={value === month ? "date" : undefined}
                  className={buttonVariants({ variant: value === month ? "default" : "ghost", size: "lg" })}
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              ) : (
                <Button
                  key={value}
                  variant="ghost"
                  size="lg"
                  className="text-muted-foreground disabled:opacity-60"
                  aria-label={`${monthTitle(value)}, ${future(value) ? "ainda não chegou" : emptyLabel}`}
                  disabled
                >
                  {label}
                </Button>
              );
            })}
          </div>
          {period && <FreePeriodForm period={period} max={max} onDone={() => setOpen(false)} />}
        </PopoverContent>
      </Popover>
    </div>
  );
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "Outro período": De e Até, aplicados com o botão ou Enter. */
function FreePeriodForm({ period, max, onDone }: { period: FreePeriod; max?: string; onDone: () => void }) {
  const [from, setFrom] = useState(period.from);
  const [to, setTo] = useState(max && period.to > max && period.from <= max ? max : period.to);
  const complete = DATE.test(from) && DATE.test(to);
  const problem = !complete
    ? null
    : from > to
      ? "A data inicial é depois da final."
      : max && to > max
        ? `Escolha datas até ${dateBR(max)}.`
        : null;
  return (
    <form
      className="grid gap-2 border-t pt-2.5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!complete || problem) return;
        period.onApply(from, to);
        onDone();
      }}
    >
      <p className="m-0 text-xs font-semibold text-muted-foreground">Outro período</p>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1.5">
        <Label htmlFor="free-period-from" className="text-xs">
          De
        </Label>
        <Input
          id="free-period-from"
          type="date"
          className="num"
          value={from}
          max={max}
          onChange={(event) => setFrom(event.target.value)}
          required
        />
        <Label htmlFor="free-period-to" className="text-xs">
          Até
        </Label>
        <Input
          id="free-period-to"
          type="date"
          className="num"
          value={to}
          max={max}
          onChange={(event) => setTo(event.target.value)}
          required
        />
      </div>
      {problem && (
        <p role="alert" className="m-0 text-xs text-destructive">
          {problem}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={!complete || Boolean(problem)}>
        Ver este período
      </Button>
    </form>
  );
}
