"use client";

import { upperCaseName } from "@geas/ui/lib/text";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";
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
import { DragHandle, DROP_CLASS, useTreeDrag } from "@geas/ui/components/tree-drag";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Label } from "@geas/ui/components/label";
import { cn } from "@geas/ui/lib/utils";
import {
  SERVICE_LABEL,
  SERVICE_REF,
  type Adult,
  type Area,
  type PendingField,
  personShortName,
} from "@/lib/tasks/model";

/**
 * Campo com rótulo visível, dica opcional e o erro da ação (ActionForm, `data-field`). `inline`: a partir de `sm`, o
 * rótulo fica numa coluna à esquerda e o campo, a dica e o erro à direita (formulários de configuração). `aside`: algo
 * pequeno à direita do rótulo (a marca "a definir").
 */
export function Field({
  id,
  label,
  name,
  hint,
  inline,
  aside,
  required,
  className,
  children,
}: {
  id: string;
  label: string;
  name?: string;
  hint?: ReactNode;
  inline?: boolean;
  aside?: ReactNode;
  /** Asterisco no rótulo (o controle leva `required` quando é um campo do navegador). */
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { error } = useFieldError(name);
  const below = inline && "sm:col-start-2";
  return (
    <div
      className={cn(
        "group/field grid gap-1.5",
        inline &&
          "sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-start sm:gap-x-4 sm:gap-y-1 sm:[&>[data-issue]]:col-start-2",
        className,
      )}
      data-field={name}
      data-field-managed={name ? "" : undefined}
    >
      {/* linha do rótulo com altura fixa (a do "a definir"): campos lado a lado ficam alinhados com ou sem `aside` */}
      {aside ? (
        <div className={cn("flex min-h-5 items-center justify-between gap-2", inline && "sm:min-h-7")}>
          <Label htmlFor={id} required={required} className="min-w-0 flex-1">
            {label}
          </Label>
          <span className="shrink-0" data-field-aside="">
            {aside}
          </span>
        </div>
      ) : (
        <Label htmlFor={id} required={required} className={cn("min-h-5", inline && "sm:min-h-7")}>
          {label}
        </Label>
      )}
      {children}
      {hint && !error && (
        <p className={cn("m-0 text-xs text-muted-foreground group-data-has-issue/field:hidden", below)}>{hint}</p>
      )}
      {error && (
        <p id={`${id}-error`} className={cn("m-0 text-xs font-medium text-destructive", below)}>
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Marca "a definir" de um campo (como o vermelho do Doc 04): marcada, só esse campo fica em vermelho nas telas e nos
 * PDFs, até alguém desmarcar. Vai no formulário como `name` repetido com o valor do campo.
 */
export function PendingToggle({
  id,
  name = "pending",
  field,
  label,
  defaultChecked = false,
  forced = false,
  checked: controlled,
  onCheckedChange,
}: {
  id: string;
  name?: string;
  field: PendingField;
  /** Nome do campo para o leitor de tela ("Data a definir"). */
  label: string;
  defaultChecked?: boolean;
  /** Fixa a marca (ex.: a data com alternativas está sempre a definir); o valor vai num campo oculto. */
  forced?: boolean;
  /** Controlada por fora (ex.: "Ficar com esta" desmarca a data). */
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  const [own, setOwn] = useState(defaultChecked);
  const checked = forced || (controlled ?? own);
  function change(value: boolean) {
    setOwn(value);
    onCheckedChange?.(value);
  }
  return (
    <span className="flex items-center gap-1 whitespace-nowrap">
      {forced && <input type="hidden" name={name} value={field} />}
      <Checkbox
        id={id}
        name={forced ? undefined : name}
        value={field}
        checked={checked}
        disabled={forced}
        onCheckedChange={(v) => change(v === true)}
        aria-label={`${label} a definir`}
      />
      <Label
        htmlFor={id}
        aria-hidden
        // peso fixo: marcar só muda a cor, o rótulo não muda de largura
        className={cn("text-xs font-medium", checked ? "text-destructive" : "text-muted-foreground")}
      >
        a definir
      </Label>
    </span>
  );
}

type PickOption = {
  value: string;
  label: string;
  /** Ao lado do rótulo, na lista (nome da área). */
  detail?: string;
  /** No chip, quando outro que o rótulo (o apelido do adulto). */
  chip?: string;
  /** Depois do nome no chip, nunca cortado (as datas do curso; só com `stacked`). */
  chipDetail?: string;
  /** "Criar…", oferecido pelo que foi digitado (`create`): passa sempre pelo filtro. */
  create?: boolean;
  /** Também acha por isto, sem mostrar (o apelido do adulto). */
  keywords?: string;
};

/**
 * Adulto numa lista de escolha: o nome completo na lista, o apelido (ou o primeiro nome) no chip; a busca acha pelos
 * dois.
 */
export function adultOption(a: { id: string; name: string; nickname?: string | null }, prefix = ""): PickOption {
  return {
    value: `${prefix}${a.id}`,
    label: upperCaseName(a.name),
    chip: personShortName(a.name, a.nickname),
    keywords: a.nickname ?? undefined,
  };
}

export const searchKey = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Opções de responsável: a seção de serviço (do mês, pelo plano), áreas (pela sigla) e adultos ativos (pelo apelido),
 * como `s:servico`, `r:<id>` e `a:<id>`.
 */
export function responsibleOptions(
  areas: Pick<Area, "id" | "short" | "name">[],
  adults: Pick<Adult, "id" | "name" | "nickname" | "active">[],
): PickOption[] {
  return [
    { value: SERVICE_REF, label: SERVICE_LABEL, detail: "A seção de serviço de cada mês (Plano do ano)" },
    ...areas.map((a) => ({ value: `r:${a.id}`, label: a.short, detail: a.short === a.name ? undefined : a.name })),
    ...adults.filter((a) => a.active).map((a) => adultOption(a, "a:")),
  ];
}

/**
 * Ordem dos membros automáticos de uma área (escotistas da seção, dirigentes, escotistas), arrastando pela alça
 * (mouse, toque ou setas no teclado). Mostra o nome completo, como as opções da busca: dois adultos podem ter o mesmo
 * apelido. Áreas com lista escolhida (as diretorias) não têm esta ordem.
 */
export function PickerOrder({ items, onChange }: { items: PickOption[]; onChange: (items: PickOption[]) => void }) {
  const labelOf = (id: string) => items.find((option) => option.value === id)?.label ?? "";
  const drag = useTreeDrag({
    flat: true,
    touch: true,
    order: items.map((item) => item.value),
    labelOf,
    dropError: (id, target, place) => (id === target || place === "inside" ? "" : null),
    onDrop: (id, target, place) => {
      const moving = items.find((item) => item.value === id);
      if (!moving) return;
      const next = items.filter((item) => item.value !== id);
      const index = next.findIndex((item) => item.value === target) + (place === "after" ? 1 : 0);
      next.splice(index, 0, moving);
      if (next[index] !== items[index]) onChange(next);
    },
  });

  if (items.length === 0) return null;
  // mesmo desenho das linhas das tabelas de Configurações (Áreas, Órgãos): a linha inteira acende no hover, a alça é
  // a mesma, e o arrasto marca a borda de cima/baixo da linha alvo
  return (
    <ol aria-label="Ordem dos membros" className="m-0 list-none overflow-hidden rounded-md border p-0">
      {items.map((item) => {
        const drop = drag.dropFor(item.value);
        return (
          <li
            key={item.value}
            {...drag.rowProps(item.value)}
            className={cn(
              "flex min-h-9 items-center gap-2 border-b px-3 py-1.5 text-sm transition-colors last:border-b-0 hover:bg-muted/50",
              drop && DROP_CLASS[drop],
              drag.dragKey === item.value && "opacity-50",
            )}
          >
            <DragHandle
              id={item.value}
              {...drag.handleProps(item.value)}
              disabled={items.length < 2}
              className="pointer-coarse:p-2.5"
            />
            <span className="min-w-0 break-words">{labelOf(item.value)}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Vários responsáveis num campo só (chips com busca): áreas e adultos misturados, na ordem escolhida. Cada escolha vai
 * no formulário como `name` repetido. `stacked`: textos longos (cursos), a busca em cima e um escolhido por linha
 * embaixo; marcar mantém a lista aberta com o que foi buscado, para marcar vários.
 */
export function MultiPicker({
  id,
  name,
  options,
  defaultValue = [],
  placeholder = "Buscar…",
  stacked = false,
  required = false,
  twoLines = stacked,
  create,
  onChange,
}: {
  id: string;
  name: string;
  options: PickOption[];
  defaultValue?: string[];
  placeholder?: string;
  stacked?: boolean;
  required?: boolean;
  /** Na lista, o detalhe embaixo do rótulo (textos longos), em vez de ao lado. */
  twoLines?: boolean;
  /** Opção nova a partir do que foi digitado, no fim da lista; nulo = nada a criar. */
  create?: (query: string) => PickOption | null;
  onChange?: (values: string[]) => void;
}) {
  const anchor = useComboboxAnchor();
  const input = useRef<HTMLInputElement>(null);
  // a lista fica presa à linha da busca, na largura do campo: cada curso marcado cresce o campo sem mexer nela
  const searchLine = useCallback(() => {
    const field = anchor.current;
    if (!field) return null;
    return {
      contextElement: field,
      getBoundingClientRect: () => {
        const box = field.getBoundingClientRect();
        const line = input.current?.getBoundingClientRect() ?? box;
        return new DOMRect(box.x, box.y, box.width, line.bottom - box.y);
      },
    };
  }, [anchor]);
  const { clear } = useFieldError(name);
  const [selected, setSelected] = useState<PickOption[]>(() =>
    defaultValue.flatMap((v) => options.filter((o) => o.value === v)),
  );
  const [query, setQuery] = useState("");
  const created = create?.(query.trim().replace(/\s+/g, " "));
  const items =
    created && !selected.some((o) => searchKey(o.value) === searchKey(created.value))
      ? [...options, { ...created, create: true }]
      : options;
  const search = (
    <ComboboxChipsInput
      ref={input}
      id={id}
      aria-required={required || undefined}
      placeholder={selected.length && !stacked ? "" : placeholder}
      className={cn(stacked && "min-h-5.5 basis-full", stacked && selected.length > 0 && "px-1")}
    />
  );
  return (
    <>
      {selected.map((o) => (
        <input key={o.value} type="hidden" name={name} value={o.value} />
      ))}
      <Combobox
        multiple
        items={items}
        onInputValueChange={create ? (value) => setQuery(value) : undefined}
        value={selected}
        // sem isto, marcar um item com a busca preenchida fecha a lista e apaga a busca
        onOpenChange={(open, details) => {
          if (stacked && !open && details.reason === "item-press") details.cancel();
        }}
        onValueChange={(items) => {
          const next = (items as PickOption[]) ?? [];
          setSelected(next);
          clear();
          onChange?.(next.map((o) => o.value));
        }}
        itemToStringLabel={(item: PickOption) => item.label}
        // acha pelo rótulo, pelo detalhe (nome da área) e pelas palavras ocultas (apelido)
        filter={(item: PickOption, query: string) =>
          item.create ||
          searchKey(`${item.label} ${item.detail ?? ""} ${item.keywords ?? ""}`).includes(searchKey(query.trim()))
        }
        isItemEqualToValue={(a: PickOption, b: PickOption) => a.value === b.value}
      >
        <ComboboxChips ref={anchor}>
          {stacked && search}
          <ComboboxValue>
            {(values: PickOption[]) =>
              values.map((o) => (
                <ComboboxChip
                  key={o.value}
                  className={cn("max-w-full min-w-0", stacked && "w-full justify-start")}
                  title={o.label}
                  aria-label={o.detail ? `${o.label} (${o.detail})` : o.label}
                >
                  <span className="truncate">{o.chip ?? o.label}</span>
                  {stacked && o.chipDetail && (
                    <span className="mr-auto shrink-0 num text-[11px] font-normal text-muted-foreground">
                      {o.chipDetail}
                    </span>
                  )}
                </ComboboxChip>
              ))
            }
          </ComboboxValue>
          {!stacked && search}
        </ComboboxChips>
        <ComboboxContent anchor={stacked ? searchLine : anchor}>
          <ComboboxEmpty>Nada encontrado.</ComboboxEmpty>
          <ComboboxList>
            {(item: PickOption) => (
              <ComboboxItem key={item.value} value={item}>
                {twoLines ? (
                  <span className="grid min-w-0 gap-0.5 py-0.5 leading-tight">
                    <span>{item.label}</span>
                    {item.detail && <span className="text-[11px] text-muted-foreground">{item.detail}</span>}
                  </span>
                ) : (
                  <>
                    {item.label}
                    {item.detail && <span className="ml-auto pl-3 text-muted-foreground">{item.detail}</span>}
                  </>
                )}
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
  hint,
  options,
  defaultValue = [],
  className,
}: {
  name: string;
  legend: string;
  hint?: string;
  options: { value: string; label: string }[];
  defaultValue?: string[];
  className?: string;
}) {
  const { error } = useFieldError(name);
  const hintId = useId();
  return (
    <fieldset
      className={cn("m-0 grid gap-1.5 border-0 p-0", className)}
      aria-describedby={hint ? hintId : undefined}
      data-field={name}
      data-field-managed=""
    >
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
      {hint && (
        <p id={hintId} className="m-0 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && <p className="m-0 text-xs font-medium text-destructive">{error}</p>}
    </fieldset>
  );
}

/** No rodapé do formulário do que está para revisar, para quem revisa: já ligada, salvar aceita. */
export const ReviewedToggle = () => (
  <span className="flex items-center gap-1.5">
    <Checkbox id="reviewed" name="reviewed" defaultChecked />
    <Label htmlFor="reviewed" className="font-normal">
      Marcar como revisado
    </Label>
  </span>
);
