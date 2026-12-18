"use client";

import type { ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField } from "@geas/ui/components/filter-bar";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";

const CLEARABLE = ["tipo", "revisao"] as const;

/**
 * Filtros de Movimentações, na query string: tipo (um só; vazio = todos) e, em `specials`, o selo "N para revisar"
 * (`revisao=para_revisar`).
 */
export function MovementFilters({ kinds, specials }: { kinds: Option[]; specials?: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const apply = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const anyFilter = CLEARABLE.some((key) => params.get(key));

  return (
    <FilterBar>
      <FilterField label="Tipo" htmlFor="filter-kind">
        <OptionSelect
          id="filter-kind"
          value={params.get("tipo") ?? ""}
          emptyLabel="Todos"
          options={kinds}
          className="w-44"
          onValueChange={(value) => apply({ tipo: value || null })}
        />
      </FilterField>
      {specials}
      {anyFilter && (
        <Button variant="ghost" onClick={() => apply(Object.fromEntries(CLEARABLE.map((key) => [key, null])))}>
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
    </FilterBar>
  );
}
