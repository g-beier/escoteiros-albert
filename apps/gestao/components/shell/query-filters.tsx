"use client";

import type { ComponentProps } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FilterToggle } from "@geas/ui/components/filter-bar";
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
