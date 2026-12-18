"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FilterBar, FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { STATUS_FILTERS, STATUS_LABELS, statusFilter } from "@/lib/associates/model";

const statusOptions = STATUS_FILTERS.map((value) => ({ value, label: STATUS_LABELS[value] }));

/** Filtros da lista, na query string: q (nome) e situacao (ativos, padrão; desligados; todos). O ramo vem das abas. */
export function AssociateFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const onSearch = (value: string) => {
    setQ(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value.trim() || null }), 300);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <FilterBar>
      <SearchField
        label="Buscar associado pelo nome"
        placeholder="Buscar associado"
        value={q}
        onChange={(event) => onSearch(event.target.value)}
      />
      <FilterField label="Situação" htmlFor="filter-status">
        <OptionSelect
          id="filter-status"
          value={statusFilter(params.get("situacao") ?? undefined)}
          options={statusOptions}
          className="w-40"
          onValueChange={(value) => apply({ situacao: value === "ativos" ? null : value })}
        />
      </FilterField>
    </FilterBar>
  );
}
