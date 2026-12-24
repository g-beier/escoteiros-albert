"use client";

import { useState } from "react";
import { IconPlus } from "@tabler/icons-react";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@geas/ui/components/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@geas/ui/components/select";
import { cn } from "@geas/ui/lib/utils";

/**
 * `detail`: informação secundária (ex.: código, apelido), à direita do rótulo e mais discreta na lista de opções; a
 * busca dos comboboxes também acha por ela.
 */
export type Option = { value: string; label: string; detail?: string };

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
/** Todas as palavras digitadas no rótulo ou no detalhe, sem diferença de acentos e maiúsculas. */
const optionMatches = (option: Option, query: string) => {
  const text = fold(`${option.label} ${option.detail ?? ""}`);
  return fold(query)
    .split(/\s+/)
    .every((word) => text.includes(word));
};
const OptionDetail = ({ children }: { children?: string }) =>
  children ? <span className="ml-auto pl-3 text-right text-muted-foreground">{children}</span> : null;

type SelectProps = {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  /** Rótulo da opção vazia (ex.: "Todas"); omitido quando a escolha é obrigatória. */
  emptyLabel?: string;
  className?: string;
  invalid?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-describedby"?: string;
};

/** Select acessível (Base UI) que trabalha com strings; "" representa nenhuma opção. */
export function OptionSelect({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Selecione…",
  emptyLabel,
  className,
  invalid,
  disabled,
  ...aria
}: SelectProps) {
  const items = emptyLabel ? [{ value: "", label: emptyLabel }, ...options] : options;
  // largura mínima para o rótulo mais longo caber (até 24 caracteres; acima disso, corta com "…")
  const longest = Math.min(
    24,
    Math.max(
      placeholder.length,
      ...items.map((item: Option) => item.label.length + (item.detail ? item.detail.length + 2 : 0)),
    ),
  );
  return (
    <Select
      disabled={disabled}
      items={items}
      value={value || (emptyLabel ? "" : null)}
      onValueChange={(next) => onValueChange((next as string | null) ?? "")}
    >
      <SelectTrigger
        id={id}
        style={{ minWidth: `calc(${longest}ch + 2.75rem)` }}
        className={cn("w-full", className)}
        aria-invalid={invalid || undefined}
        aria-label={aria["aria-label"]}
        aria-describedby={aria["aria-describedby"]}
      >
        <SelectValue className="block min-w-0 truncate" placeholder={emptyLabel ?? placeholder} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="start" className="w-auto min-w-(--anchor-width)">
        {items.map((item: Option) => (
          <SelectItem key={item.value || "__empty"} value={item.value} className={cn(item.detail && "pr-7")}>
            {item.label}
            {item.detail && (
              <>
                {" "}
                <span className="ml-auto pl-3 num text-muted-foreground">{item.detail}</span>
              </>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type ComboboxProps = {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  emptyText?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
};

/** Combobox com busca, para listas longas (associados). */
export function OptionCombobox({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Buscar…",
  emptyText = "Nada encontrado.",
  className,
  disabled,
  ...aria
}: ComboboxProps) {
  const selected = options.find((option) => option.value === value) ?? null;
  return (
    <Combobox
      disabled={disabled}
      items={options}
      value={selected}
      onValueChange={(item) => onValueChange((item as Option | null)?.value ?? "")}
      itemToStringLabel={(item: Option) => item.label}
      isItemEqualToValue={(a: Option, b: Option) => a.value === b.value}
      filter={optionMatches}
    >
      <ComboboxInput
        id={id}
        placeholder={placeholder}
        showClear={!disabled}
        disabled={disabled}
        className={cn("w-full", className)}
        aria-label={aria["aria-label"]}
      />
      <ComboboxContent>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        <ComboboxList>
          {(item: Option) => (
            <ComboboxItem key={item.value} value={item}>
              {item.label}
              <OptionDetail>{item.detail}</OptionDetail>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

const CREATE = "\u0000novo";
type CreatableItem = Option & { create?: boolean };
const sameText = (a: string, b: string) => a.trim().localeCompare(b.trim(), "pt-BR", { sensitivity: "base" }) === 0;

/**
 * Combobox que escolhe da lista ou aceita um nome novo: digitar mostra as opções que batem e, no fim, "Cadastrar
 * novo: «texto»"; sair do campo com um texto que não é de nenhuma opção também fica como novo (o mesmo nome de uma
 * opção, sem diferença de maiúsculas e acentos, escolhe a opção). `value` = opção escolhida, `text` = nome novo; um
 * zera o outro; os dois chegam juntos em `onChange` (uma só atualização de estado).
 */
export function CreatableCombobox({
  id,
  value,
  text,
  onChange,
  options,
  createLabel = "Cadastrar novo",
  placeholder = "Buscar ou digitar um nome novo…",
  className,
  inputClassName,
  disabled,
  ...aria
}: {
  id?: string;
  value: string;
  text: string;
  onChange: (next: { value: string; text: string }) => void;
  options: Option[];
  createLabel?: string;
  placeholder?: string;
  className?: string;
  /** Ex.: "uppercase" para nomes de pessoas. */
  inputClassName?: string;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-describedby"?: string;
}) {
  const selected = options.find((option) => option.value === value) ?? null;
  const [query, setQuery] = useState(selected?.label ?? text);
  const typed = query.trim();
  const exact = typed ? options.find((option) => sameText(option.label, typed)) : undefined;
  const createItem: CreatableItem | null = typed && !exact ? { value: CREATE, label: typed, create: true } : null;
  const items: CreatableItem[] = createItem ? [...options, createItem] : options;
  const current: CreatableItem | null = selected ?? (text ? { value: CREATE, label: text, create: true } : null);

  const choose = (item: CreatableItem | null) => {
    if (!item) {
      onChange({ value: "", text: "" });
      setQuery("");
    } else if (item.create) {
      onChange({ value: "", text: item.label });
      setQuery(item.label);
    } else {
      onChange({ value: item.value, text: "" });
      setQuery(item.label);
    }
  };

  return (
    <Combobox
      disabled={disabled}
      items={items}
      value={current}
      inputValue={query}
      onInputValueChange={(next) => setQuery(next)}
      onValueChange={(item) => choose(item as CreatableItem | null)}
      itemToStringLabel={(item: CreatableItem) => item.label}
      isItemEqualToValue={(a: CreatableItem, b: CreatableItem) => a.value === b.value}
      filter={(item: CreatableItem, input: string) => item.create || optionMatches(item, input)}
    >
      <ComboboxInput
        id={id}
        placeholder={placeholder}
        showClear={!disabled && Boolean(current)}
        disabled={disabled}
        className={cn("w-full", inputClassName, className)}
        aria-label={aria["aria-label"]}
        aria-describedby={aria["aria-describedby"]}
        onBlur={() => {
          // texto digitado e não escolhido: vale como nome novo (ou como a opção de mesmo nome)
          if (!typed) {
            if (current) choose(null);
          } else if (exact) {
            if (exact.value !== value) choose(exact);
          } else if (!(current?.create && current.label === typed))
            choose({ value: CREATE, label: typed, create: true });
        }}
      />
      <ComboboxContent>
        <ComboboxList>
          {(item: CreatableItem) => (
            <ComboboxItem key={item.value} value={item}>
              {item.create ? (
                <span className="flex items-center gap-1.5">
                  <IconPlus className="size-4 text-muted-foreground" aria-hidden />
                  {createLabel}: <strong className={cn("font-semibold", inputClassName)}>{item.label}</strong>
                </span>
              ) : (
                <>
                  {item.label}
                  <OptionDetail>{item.detail}</OptionDetail>
                </>
              )}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
