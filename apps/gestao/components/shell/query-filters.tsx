"use client";

import type { ComponentProps } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FilterToggle } from "@geas/ui/components/filter-bar";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { FilterChips, type FilterChip } from "@geas/ui/components/filter-chips";

/** Troca parâmetros da URL da tela mantendo os outros (filtros vivem na query string). */
export function useQueryApply() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return {
    params,
    apply: (changes: Record<string, string | null>) => {
      const next = new URLSearchParams(params);
      for (const [key, value] of Object.entries(changes))
        if (value) next.set(key, value);
        else next.delete(key);
      const query = next.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
  };
}

/**
 * `FilterChips` ligado a um parâmetro da URL que lista os recortes escondidos, separados por vírgula (`ocultar=…`, o
 * formato que relatórios e links já usam); a tela mostra os que aparecem.
 */
export function QueryChips({ param, items, label }: { param: string; items: FilterChip[]; label: string }) {
  const { params, apply } = useQueryApply();
  const hidden = (params.get(param) ?? "").split(",").filter(Boolean);
  return (
    <FilterChips
      label={label}
      items={items}
      value={items.map((item) => item.value).filter((v) => !hidden.includes(v))}
      onValueChange={(shown) =>
        apply({
          [param]:
            items
              .map((item) => item.value)
              .filter((v) => !shown.includes(v))
              .join(",") || null,
        })
      }
    />
  );
}

/**
 * Recorte de escolha única ligado a um parâmetro da URL ("Ano", "1º semestre"…): muda o que aparece da mesma tela, por
 * isso não é uma aba (`SectionTabs`). A primeira opção é o padrão e não vai para a URL.
 */
export function QueryChoice({
  param,
  label,
  options,
}: {
  param: string;
  label: string;
  options: { value: string; label: string }[];
}) {
  const { params, apply } = useQueryApply();
  const fallback = options[0].value;
  const current = options.find(({ value }) => value === params.get(param))?.value ?? fallback;
  return (
    <ToggleGroup
      aria-label={label}
      variant="outline"
      spacing={0}
      value={[current]}
      onValueChange={(next) => {
        // clicar na escolhida não desmarca: sempre há um recorte
        const value = (next as string[])[0];
        if (value) apply({ [param]: value === fallback ? null : value });
      }}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} className="px-3 pointer-coarse:h-9">
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** `FilterToggle` que liga `param=value` na URL (e o tira ao desligar). */
export function QueryToggle({
  param,
  value = "1",
  ...props
}: Omit<ComponentProps<typeof FilterToggle>, "pressed" | "onPressedChange"> & { param: string; value?: string }) {
  const { params, apply } = useQueryApply();
  const pressed = params.get(param) === value;
  return <FilterToggle {...props} pressed={pressed} onPressedChange={(on) => apply({ [param]: on ? value : null })} />;
}
