"use client";

import * as React from "react";
import { IconSelector } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { MonthGrid } from "@geas/ui/components/month-picker";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { selectTriggerClassName } from "@geas/ui/components/select";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { pickRangeDay, todayInBrazil } from "@geas/ui/lib/iso-date";
import { monthName, monthRangeTitle, monthShort, monthsOfYear, monthTitle, type MonthRange } from "@geas/ui/lib/month";
import { useFormReset } from "@geas/ui/lib/use-form-reset";
import { cn } from "@geas/ui/lib/utils";

type FieldProps = {
  id?: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
};

/** Botão com cara de select e, no popover, a grade de meses. */
function MonthField({
  id,
  text,
  placeholder,
  title,
  open,
  onOpenChange,
  disabled,
  className,
  hidden,
  footer,
  root,
  children,
  ...aria
}: Omit<FieldProps, "min" | "max"> & {
  text: string;
  placeholder: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hidden: React.ReactNode;
  footer?: React.ReactNode;
  root: React.Ref<HTMLDivElement>;
  children: (selected: React.Ref<HTMLElement>) => React.ReactNode;
}) {
  const selected = React.useRef<HTMLElement>(null);
  return (
    <div ref={root} className={cn("w-full", className)}>
      {hidden}
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger
          {...aria}
          id={id}
          data-size="default"
          data-placeholder={text ? undefined : ""}
          disabled={disabled}
          className={cn(selectTriggerClassName, "w-full")}
        >
          <span className="flex-1 truncate text-left num">{text || placeholder}</span>
          <IconSelector className="text-muted-foreground" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 gap-2" initialFocus={text ? selected : undefined}>
          <PopoverTitle className="sr-only">{title}</PopoverTitle>
          {children(selected)}
          {footer}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** Ano que a grade abre: o do valor, senão o de hoje dentro dos limites. */
function openingYear(value: string, min?: string, max?: string) {
  const today = todayInBrazil().slice(0, 7);
  return Number((value || (min && today < min ? min : max && today > max ? max : today)).slice(0, 4));
}

/**
 * Mês num formulário, no lugar de `<input type="month">` (que o Firefox e o Safari de mesa não abrem) e de listas de
 * meses. Envia "AAAA-MM" em `name`. O valor vai num campo oculto: obrigatório é regra de `validate` no `ActionForm`.
 */
function MonthInput({
  value,
  defaultValue = "",
  onValueChange,
  name,
  emptyLabel,
  placeholder = "Escolha o mês",
  min,
  max,
  available,
  ...props
}: FieldProps & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (month: string) => void;
  name?: string;
  /** Texto do vazio ("Sem mês", "Automático (março)"), que passa a ser uma escolha. Sem ele, não se limpa. */
  emptyLabel?: string;
  placeholder?: string;
  available?: string[];
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const [own, setOwn] = React.useState(defaultValue);
  const [open, setOpen] = React.useState(false);
  useFormReset(root, () => setOwn(defaultValue));
  const month = value ?? own;
  const pick = (next: string) => {
    setOwn(next);
    onValueChange?.(next);
    setOpen(false);
  };
  return (
    <MonthField
      {...props}
      root={root}
      open={open}
      onOpenChange={setOpen}
      text={month ? monthTitle(month) : ""}
      placeholder={emptyLabel ?? placeholder}
      title="Escolher mês"
      hidden={name && <input type="hidden" name={name} value={month} disabled={props.disabled} />}
      footer={
        emptyLabel && (
          <Button variant={month ? "outline" : "secondary"} aria-pressed={!month} onClick={() => pick("")}>
            {emptyLabel}
          </Button>
        )
      }
    >
      {(selected) => (
        <MonthGrid
          initialYear={openingYear(month, min, max)}
          selected={month || null}
          min={min}
          max={max}
          available={available}
          onSelect={pick}
          selectedRef={selected}
        />
      )}
    </MonthField>
  );
}

/**
 * De um mês a outro, na mesma grade: o primeiro clique vale como período de um mês só, o segundo o estende (em
 * qualquer ordem). Nunca fica pela metade.
 */
function MonthRangeInput({
  value,
  defaultValue = { from: "", to: "" },
  onValueChange,
  fromName,
  toName,
  placeholder = "Escolha os meses",
  min,
  max,
  ...props
}: FieldProps & {
  value?: MonthRange;
  defaultValue?: MonthRange;
  onValueChange?: (range: MonthRange) => void;
  fromName?: string;
  toName?: string;
  placeholder?: string;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const [own, setOwn] = React.useState(defaultValue);
  const [open, setOpen] = React.useState(false);
  const [start, setStart] = React.useState<string | null>(null);
  useFormReset(root, () => setOwn(defaultValue));
  const range = value ?? own;
  const change = (next: boolean) => {
    setStart(null);
    setOpen(next);
  };
  const pick = (month: string) => {
    const next = pickRangeDay(start, month);
    const picked = { from: next.range.from, to: next.range.to || month };
    setOwn(picked);
    onValueChange?.(picked);
    setStart(next.start);
    if (!next.start) setOpen(false);
  };
  return (
    <MonthField
      {...props}
      root={root}
      open={open}
      onOpenChange={change}
      text={monthRangeTitle(range)}
      placeholder={placeholder}
      title="Escolher meses"
      hidden={
        <>
          {fromName && <input type="hidden" name={fromName} value={range.from} disabled={props.disabled} />}
          {toName && <input type="hidden" name={toName} value={range.to} disabled={props.disabled} />}
        </>
      }
      footer={
        <p aria-live="polite" className="m-0 text-xs text-muted-foreground">
          {start
            ? "Agora escolha o último mês, ou feche para ficar só com este."
            : "Escolha o primeiro mês e o último."}
        </p>
      }
    >
      {(selected) => (
        <MonthGrid
          initialYear={openingYear(range.from, min, max)}
          selected={range.from ? range : null}
          min={min}
          max={max}
          onSelect={pick}
          selectedRef={selected}
        />
      )}
    </MonthField>
  );
}

const ALL_MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1));

/**
 * Meses do ano que se repetem (1 a 12, sem ano), um botão cada. Envia um `name` por mês ligado, como uma lista de
 * checkboxes. `months` limita os oferecidos.
 */
function MonthsToggle({
  value,
  defaultValue = [],
  onValueChange,
  name,
  months = ALL_MONTHS,
  className,
  ...aria
}: {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (months: string[]) => void;
  name?: string;
  months?: string[];
  className?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
}) {
  const root = React.useRef<HTMLDivElement>(null);
  const [own, setOwn] = React.useState(defaultValue);
  useFormReset(root, () => setOwn(defaultValue));
  const chosen = months.filter((month) => (value ?? own).includes(month));
  const commit = (next: string[]) => {
    const ordered = months.filter((month) => next.includes(month));
    setOwn(ordered);
    onValueChange?.(ordered);
  };
  const all = chosen.length === months.length;
  const names = monthsOfYear(2000);
  return (
    <div ref={root} className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {name && chosen.map((month) => <input key={month} type="hidden" name={name} value={month} />)}
      <ToggleGroup
        {...aria}
        multiple
        variant="outline"
        spacing={1}
        value={chosen}
        onValueChange={commit}
        className="contents"
      >
        {months.map((month) => (
          <ToggleGroupItem
            key={month}
            value={month}
            aria-label={monthName(names[Number(month) - 1])}
            className="min-w-11 pointer-coarse:h-9"
          >
            {monthShort(names[Number(month) - 1])}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Button variant="ghost" onClick={() => commit(all ? [] : months)}>
        {all ? "Nenhum" : "Todos"}
      </Button>
    </div>
  );
}

export { MonthInput, MonthRangeInput, MonthsToggle };
