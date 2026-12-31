"use client";

import * as React from "react";
import { IconChevronLeft, IconChevronRight, IconSelector } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { DateRangeInput } from "@geas/ui/components/date-input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { selectTriggerClassName } from "@geas/ui/components/select";
import { parseISODate, type ISORange } from "@geas/ui/lib/iso-date";
import { monthShort, monthsOfYear, monthTitle, type MonthRange } from "@geas/ui/lib/month";
import { cn } from "@geas/ui/lib/utils";

type MonthGridProps = {
  /** Ano à mostra ao abrir. */
  initialYear: number;
  /** Mês escolhido ("AAAA-MM"), ou as pontas de um período. */
  selected?: string | MonthRange | null;
  min?: string;
  max?: string;
  /** Só estes meses se escolhem; os outros ficam apagados, e o ano só anda entre os que têm algum. */
  available?: string[];
  /** Por que um mês fora de `available` não se escolhe ("sem ações"). */
  emptyLabel?: string;
  /** Por que um mês depois de `max` não se escolhe. */
  afterMaxLabel?: string;
  /** Cada mês é um link (navegação)… */
  href?: (month: string) => string;
  /** …ou um botão (campo). Com `href`, avisa do clique. */
  onSelect?: (month: string) => void;
  /** Recebe o foco ao abrir: o mês escolhido. */
  selectedRef?: React.Ref<HTMLElement>;
};

/** Um ano com ‹ › e os doze meses: a grade de `MonthPicker`, `MonthInput` e `MonthRangeInput`. */
function MonthGrid({
  initialYear,
  selected,
  min,
  max,
  available,
  emptyLabel = "sem dados",
  afterMaxLabel = "fora do período",
  href,
  onSelect,
  selectedRef,
}: MonthGridProps) {
  const [year, setYear] = React.useState(initialYear);
  const range = typeof selected === "string" ? { from: selected, to: selected } : selected;
  const enabled = available && new Set([...available, ...(range ? [range.from, range.to] : [])]);
  const years = enabled && [...new Set([...enabled].filter(Boolean).map((month) => Number(month.slice(0, 4))))].sort();
  const step = (delta: 1 | -1) => {
    const next = years ? years[years.indexOf(year) + delta] : year + delta;
    if (next === undefined) return undefined;
    if (delta < 0 ? min && next < Number(min.slice(0, 4)) : max && next > Number(max.slice(0, 4))) return undefined;
    return next;
  };
  const previous = step(-1);
  const next = step(1);

  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-[auto_1fr_auto] items-center">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Ano anterior"
          disabled={previous === undefined}
          onClick={() => previous !== undefined && setYear(previous)}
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
          disabled={next === undefined}
          onClick={() => next !== undefined && setYear(next)}
        >
          <IconChevronRight aria-hidden />
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-y-1">
        {monthsOfYear(year).map((month) => {
          const edge = Boolean(range) && (month === range!.from || month === range!.to);
          const inside = Boolean(range && range.to) && month >= range!.from && month <= range!.to;
          const outOfLimits = Boolean((min && month < min) || (max && month > max));
          const reason = outOfLimits
            ? max && month > max
              ? afterMaxLabel
              : "fora do período"
            : enabled && !enabled.has(month)
              ? emptyLabel
              : null;
          const shared = {
            "aria-label": reason ? `${monthTitle(month)}, ${reason}` : monthTitle(month),
            className: cn(
              buttonVariants({ variant: edge ? "default" : "ghost", size: "lg" }),
              "w-full",
              inside && !edge && "hover:bg-primary/15",
              reason && "text-muted-foreground disabled:opacity-60",
            ),
          };
          const ref = range && month === range.from ? selectedRef : undefined;
          return (
            <div
              key={month}
              className={cn(
                "px-0.5",
                inside && range!.from !== range!.to && "bg-primary/20",
                inside && month === range!.from && "rounded-l-full",
                inside && month === range!.to && "rounded-r-full",
              )}
            >
              {href && !reason ? (
                <Link
                  {...shared}
                  ref={ref as React.Ref<HTMLAnchorElement>}
                  href={href(month)}
                  scroll={false}
                  aria-current={edge ? "date" : undefined}
                  onClick={() => onSelect?.(month)}
                >
                  {monthShort(month)}
                </Link>
              ) : (
                <button
                  {...shared}
                  ref={ref as React.Ref<HTMLButtonElement>}
                  type="button"
                  disabled={Boolean(reason)}
                  aria-pressed={href ? undefined : inside || edge}
                  onClick={() => onSelect?.(month)}
                >
                  {monthShort(month)}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Período livre (De/Até) oferecido abaixo dos meses; `onApply` recebe datas completas e em ordem. */
type FreePeriod = { from: string; to: string; onApply: (from: string, to: string) => void };

const dateBR = (iso: string) => iso.split("-").reverse().join("/");

/**
 * Seletor de mês do cabeçalho: parece um select ("Mês [Março de 2027 ⇅]") e cada mês leva a um link. `available` limita
 * os meses que levam a algum lugar; sem ele, todos valem e o ano anda livre. Com `period`, embaixo vem "Outro período";
 * um período que não é um mês inteiro chega como `month = null` e o botão mostra as datas. `max` (`AAAA-MM-DD`, em
 * geral hoje) apaga os meses e as datas depois dele. Num formulário, use `MonthInput`.
 */
function MonthPicker({
  month,
  available,
  max,
  href,
  period,
  subject = "Mês",
  emptyLabel,
}: {
  /** "AAAA-MM", ou null quando o período escolhido não é um mês inteiro. */
  month: string | null;
  available?: string[];
  /** Último dia que se pode escolher. */
  max?: string;
  href: (month: string) => string;
  period?: FreePeriod;
  /** O que o mês escolhe, para o leitor de tela ("Mês de acompanhamento"). */
  subject?: string;
  emptyLabel?: string;
}) {
  const id = React.useId();
  const selected = React.useRef<HTMLElement>(null);
  const [open, setOpen] = React.useState(false);
  const text = month ? monthTitle(month) : period ? `${dateBR(period.from)} – ${dateBR(period.to)}` : "";
  return (
    <div className="flex items-center gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {month ? "Mês" : "Período"}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          id={id}
          data-size="default"
          className={cn(selectTriggerClassName, "min-w-36 hover:bg-muted")}
          aria-label={`${subject}: ${text}`}
        >
          <span className="flex-1 text-left num">{text}</span>
          <IconSelector className="text-muted-foreground" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 gap-2" initialFocus={month ? selected : undefined}>
          <PopoverTitle className="sr-only">Escolher {subject.toLowerCase()}</PopoverTitle>
          <MonthGrid
            initialYear={Number((month ?? period?.from ?? "").slice(0, 4))}
            selected={month}
            available={available}
            max={max?.slice(0, 7)}
            emptyLabel={emptyLabel}
            afterMaxLabel="ainda não chegou"
            href={href}
            onSelect={() => setOpen(false)}
            selectedRef={selected}
          />
          {period && <FreePeriodForm period={period} max={max} onDone={() => setOpen(false)} />}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** "Outro período": De e Até, aplicados com o botão ou Enter. */
function FreePeriodForm({ period, max, onDone }: { period: FreePeriod; max?: string; onDone: () => void }) {
  const [range, setRange] = React.useState<ISORange>({
    from: period.from,
    to: max && period.to > max && period.from <= max ? max : period.to,
  });
  const complete = Boolean(parseISODate(range.from) && parseISODate(range.to));
  const problem = !complete
    ? null
    : range.from > range.to
      ? "A data inicial é depois da final."
      : max && range.to > max
        ? `Escolha datas até ${dateBR(max)}.`
        : null;
  return (
    <form
      className="grid gap-2 border-t pt-2.5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!complete || problem) return;
        period.onApply(range.from, range.to);
        onDone();
      }}
    >
      <p className="m-0 text-xs font-semibold text-muted-foreground">Outro período</p>
      <DateRangeInput
        value={range}
        onValueChange={setRange}
        max={max}
        from={{ required: true }}
        to={{ required: true }}
      />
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

export { MonthGrid, MonthPicker };
export type { FreePeriod, MonthGridProps };
