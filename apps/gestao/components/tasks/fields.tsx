"use client";

import { useState, type ReactNode } from "react";
import { useFieldError } from "@geas/ui/components/action-form";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@geas/ui/components/combobox";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { cn } from "@geas/ui/lib/utils";
import type { Adult, Area } from "@/lib/tasks/model";

/** Campo com rótulo visível, dica opcional e o erro da ação (ActionForm, `data-field`). */
export function Field({
  id,
  label,
  name,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  name?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const { error } = useFieldError(name);
  return (
    <div className={cn("grid gap-1.5", className)} data-field={name} data-field-managed={name ? "" : undefined}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && <p className="m-0 text-xs text-muted-foreground">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="m-0 text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

type PickOption = { value: string; label: string; detail?: string };

/** Opções de responsável: áreas (pela sigla) e adultos ativos (pelo apelido), como `r:<id>` e `a:<id>`. */
export function responsibleOptions(areas: Area[], adults: Adult[]): PickOption[] {
  return [
    ...areas.map((a) => ({ value: `r:${a.id}`, label: a.short, detail: a.short === a.name ? undefined : a.name })),
    ...adults
      .filter((a) => a.active)
      .map((a) => ({ value: `a:${a.id}`, label: a.nickname ?? a.name, detail: a.nickname ? a.name : undefined })),
  ];
}

/**
 * Vários responsáveis num campo só (chips com busca): áreas e adultos misturados, na ordem escolhida. Cada escolha vai
 * no formulário como `name` repetido.
 */
export function MultiPicker({
  id,
  name,
  options,
  defaultValue = [],
  placeholder = "Buscar…",
  onChange,
}: {
  id: string;
  name: string;
  options: PickOption[];
  defaultValue?: string[];
  placeholder?: string;
  onChange?: (values: string[]) => void;
}) {
  const anchor = useComboboxAnchor();
  const { clear } = useFieldError(name);
  const [selected, setSelected] = useState<PickOption[]>(() =>
    defaultValue.flatMap((v) => options.filter((o) => o.value === v)),
  );
  return (
    <>
      {selected.map((o) => (
        <input key={o.value} type="hidden" name={name} value={o.value} />
      ))}
      <Combobox
        multiple
        items={options}
        value={selected}
        onValueChange={(items) => {
          const next = (items as PickOption[]) ?? [];
          setSelected(next);
          clear();
          onChange?.(next.map((o) => o.value));
        }}
        itemToStringLabel={(item: PickOption) => item.label}
        isItemEqualToValue={(a: PickOption, b: PickOption) => a.value === b.value}
      >
        <ComboboxChips ref={anchor}>
          <ComboboxValue>
            {(values: PickOption[]) =>
              values.map((o) => (
                <ComboboxChip key={o.value} aria-label={o.detail ? `${o.label} (${o.detail})` : o.label}>
                  {o.label}
                </ComboboxChip>
              ))
            }
          </ComboboxValue>
          <ComboboxChipsInput id={id} placeholder={selected.length ? "" : placeholder} />
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>Nada encontrado.</ComboboxEmpty>
          <ComboboxList>
            {(item: PickOption) => (
              <ComboboxItem key={item.value} value={item}>
                {item.label}
                {item.detail && <span className="ml-auto pl-3 text-muted-foreground">{item.detail}</span>}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </>
  );
}

/** Caixas de marcar em linha (meses, seções), cada uma com o próprio rótulo. */
export function CheckList({
  name,
  legend,
  options,
  defaultValue = [],
  className,
}: {
  name: string;
  legend: string;
  options: { value: string; label: string }[];
  defaultValue?: string[];
  className?: string;
}) {
  const { error } = useFieldError(name);
  return (
    <fieldset className={cn("m-0 grid gap-1.5 border-0 p-0", className)} data-field={name} data-field-managed="">
      <legend className="mb-1.5 text-xs font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {options.map((o) => (
          <div key={o.value} className="flex items-center gap-1.5">
            <Checkbox
              id={`${name}-${o.value}`}
              name={name}
              value={o.value}
              defaultChecked={defaultValue.includes(o.value)}
            />
            <Label htmlFor={`${name}-${o.value}`} className="font-normal">
              {o.label}
            </Label>
          </div>
        ))}
      </div>
      {error && <p className="m-0 text-xs font-medium text-destructive">{error}</p>}
    </fieldset>
  );
}
