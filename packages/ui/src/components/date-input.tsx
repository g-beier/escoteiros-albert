"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { IconCalendar } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Calendar } from "@geas/ui/components/calendar";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@geas/ui/components/input-group";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@geas/ui/components/popover";
import { parseISODate, pickRangeDay, todayInBrazil, toISODate, type ISORange } from "@geas/ui/lib/iso-date";
import { useFormReset } from "@geas/ui/lib/use-form-reset";
import { cn } from "@geas/ui/lib/utils";

/** No toque fica o seletor do sistema; com mouse, some o ícone do navegador e entra o nosso botão. */
const NATIVE_PICKER = "num pointer-fine:[&::-webkit-calendar-picker-indicator]:hidden";
const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

/** Teclas que abririam o calendário do navegador. */
const opensPicker = (event: React.KeyboardEvent) =>
  event.key === " " || event.key === "F4" || (event.altKey && event.key === "ArrowDown");

/** Meses que o calendário alcança: `min`/`max`, ou cem anos atrás e dez à frente. */
function calendarLimits(min: string | undefined, max: string | undefined, today: Date) {
  const first = parseISODate(min);
  const last = parseISODate(max);
  return {
    startMonth: first ?? new Date(today.getFullYear() - 100, 0),
    endMonth: last ?? new Date(today.getFullYear() + 10, 11),
    disabled: [...(first ? [{ before: first }] : []), ...(last ? [{ after: last }] : [])],
  };
}

const within = (day: string, min?: string, max?: string) => (!min || day >= min) && (!max || day <= max);

function CalendarButton({ label }: { label: string }) {
  return (
    <InputGroupAddon align="inline-end" className="pointer-coarse:hidden">
      <PopoverTrigger render={<InputGroupButton size="icon-xs" aria-label={label} title={label} />}>
        <IconCalendar />
      </PopoverTrigger>
    </InputGroupAddon>
  );
}

type DateInputProps = Omit<React.ComponentProps<"input">, "type" | "min" | "max"> & {
  min?: string;
  max?: string;
  /** Classe do contorno (largura do campo). */
  groupClassName?: string;
};

/**
 * Campo de data: digita-se no `<input type="date">` do navegador (mesmo valor "AAAA-MM-DD", `min`/`max`, `required` e
 * `onChange` do `Input`), e o calendário é o nosso. Escolher um dia dispara os eventos do próprio campo, então serve
 * controlado, não controlado e no `ActionForm`.
 */
function DateInput({ groupClassName, className, onKeyDown, ref, min, max, ...props }: DateInputProps) {
  const input = React.useRef<HTMLInputElement>(null);
  const group = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<Date | null>(null);
  React.useImperativeHandle(ref, () => input.current!);
  const editable = !props.readOnly && !props.disabled;

  const change = (next: boolean) => {
    if (next) setSelected(parseISODate(input.current?.value));
    setOpen(next);
  };
  const pick = (value: string) => {
    const node = input.current!;
    // o setter do protótipo passa por cima do que o React guarda, para o onChange valer como numa digitação
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value);
    node.dispatchEvent(new Event("input", { bubbles: true }));
    node.dispatchEvent(new Event("change", { bubbles: true }));
    setOpen(false);
  };

  const todayISO = todayInBrazil();
  const today = parseISODate(todayISO)!;
  return (
    <Popover open={open} onOpenChange={change}>
      <InputGroup ref={group} className={groupClassName} data-disabled={props.disabled || undefined}>
        <InputGroupInput
          {...props}
          ref={input}
          type="date"
          min={min}
          max={max}
          className={cn(NATIVE_PICKER, className)}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented || !editable || !opensPicker(event) || isTouch()) return;
            event.preventDefault();
            change(true);
          }}
        />
        {editable && <CalendarButton label="Abrir calendário" />}
      </InputGroup>
      <PopoverContent anchor={group} align="start" className="w-auto gap-0 p-0">
        <PopoverTitle className="sr-only">Escolher data</PopoverTitle>
        <Calendar
          mode="single"
          required
          autoFocus
          captionLayout="dropdown"
          today={today}
          selected={selected ?? undefined}
          defaultMonth={selected ?? undefined}
          onSelect={(day) => pick(toISODate(day))}
          {...calendarLimits(min, max, today)}
        />
        <div className="flex justify-between border-t p-1.5">
          <Button type="button" variant="ghost" disabled={props.required} onClick={() => pick("")}>
            Limpar
          </Button>
          <Button type="button" variant="ghost" disabled={!within(todayISO, min, max)} onClick={() => pick(todayISO)}>
            Hoje
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

type RangeSide = Omit<
  React.ComponentProps<"input">,
  "type" | "value" | "defaultValue" | "onChange" | "min" | "max" | "readOnly" | "disabled"
>;

type DateRangeInputProps = {
  /** Controlado. Lado vazio = "": só De é "desde", só Até é "até". */
  value?: ISORange;
  /** Não controlado (formulário com `name`); `form.reset()` volta para ele. */
  defaultValue?: ISORange;
  onValueChange?: (range: ISORange) => void;
  /** Atributos de cada campo (`id`, `name`, `required`…). Sem rótulo ligado ao `id`, o nome é "De" e "Até". */
  from?: RangeSide;
  to?: RangeSide;
  min?: string;
  max?: string;
  readOnly?: boolean;
  disabled?: boolean;
  className?: string;
};

const EMPTY: ISORange = { from: "", to: "" };

/**
 * Período: De e Até digitáveis num campo só, com um calendário em que o primeiro clique é o início e o segundo, o fim.
 * Não corrige De depois de Até ao digitar: marca os campos, e quem usa decide (regra em `validate`, filtro que espera).
 */
function DateRangeInput({
  value,
  defaultValue = EMPTY,
  onValueChange,
  from,
  to,
  min,
  max,
  readOnly,
  disabled,
  className,
}: DateRangeInputProps) {
  const group = React.useRef<HTMLDivElement>(null);
  const [own, setOwn] = React.useState(defaultValue);
  const [open, setOpen] = React.useState(false);
  const [start, setStart] = React.useState<string | null>(null);
  const range = value ?? own;
  const editable = !readOnly && !disabled;
  const reversed = Boolean(range.from && range.to && range.from > range.to);

  useFormReset(group, () => setOwn(defaultValue));

  const commit = (next: ISORange) => {
    setOwn(next);
    onValueChange?.(next);
  };
  const change = (next: boolean) => {
    setStart(null);
    setOpen(next);
  };
  const pick = (next: ISORange) => {
    flushSync(() => commit(next));
    // a validação ao digitar do ActionForm ouve os eventos do campo, que o React não dispara ao mudar o valor
    group.current
      ?.querySelectorAll("input")
      .forEach((node) => node.dispatchEvent(new Event("input", { bubbles: true })));
  };

  const today = parseISODate(todayInBrazil())!;
  const first = parseISODate(range.from);
  const last = parseISODate(range.to);
  const side = (key: keyof ISORange, label: string, { className: own, onKeyDown, ...props }: RangeSide = {}) => (
    <InputGroupInput
      aria-label={props.id ? undefined : label}
      {...props}
      type="date"
      min={min}
      max={max}
      readOnly={readOnly}
      disabled={disabled}
      value={range[key]}
      aria-invalid={reversed || props["aria-invalid"] || undefined}
      className={cn(NATIVE_PICKER, own)}
      onChange={(event) => commit({ ...range, [key]: event.target.value })}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || !editable || !opensPicker(event) || isTouch()) return;
        event.preventDefault();
        change(true);
      }}
    />
  );

  return (
    <Popover open={open} onOpenChange={change}>
      <InputGroup ref={group} className={className} data-disabled={disabled || undefined}>
        {side("from", "De", from)}
        <span aria-hidden className="text-xs text-muted-foreground">
          –
        </span>
        {side("to", "Até", to)}
        {editable && <CalendarButton label="Abrir calendário do período" />}
      </InputGroup>
      <PopoverContent anchor={group} align="start" className="w-auto gap-0 p-0">
        <PopoverTitle className="sr-only">Escolher período</PopoverTitle>
        <Calendar
          mode="range"
          autoFocus
          numberOfMonths={2}
          // os dias vizinhos apareceriam duas vezes, com a faixa repetida
          showOutsideDays={false}
          captionLayout="dropdown"
          today={today}
          selected={first && !reversed ? { from: first, to: last ?? undefined } : undefined}
          defaultMonth={first ?? last ?? undefined}
          // sem fim (ou um dia só) não há faixa a pintar
          classNames={last && range.from !== range.to ? undefined : { range_start: "", range_end: "" }}
          onSelect={(_range, day) => {
            const next = pickRangeDay(start, toISODate(day));
            pick(next.range);
            setStart(next.start);
            if (!next.start) setOpen(false);
          }}
          {...calendarLimits(min, max, today)}
        />
        <div className="flex items-center justify-between gap-3 border-t p-1.5">
          <Button
            type="button"
            variant="ghost"
            disabled={from?.required || to?.required}
            onClick={() => {
              pick(EMPTY);
              setOpen(false);
            }}
          >
            Limpar
          </Button>
          <p aria-live="polite" className="m-0 pr-1.5 text-xs text-muted-foreground">
            {start ? "Agora escolha o fim." : "Escolha o início e depois o fim."}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export { DateInput, DateRangeInput };
export type { DateInputProps, DateRangeInputProps };
