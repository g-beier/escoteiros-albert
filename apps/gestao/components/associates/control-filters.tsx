"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { STATUS_FILTERS, STATUS_LABELS, statusFilter } from "@/lib/associates/model";

const statusOptions = STATUS_FILTERS.map((value) => ({ value, label: STATUS_LABELS[value] }));
/** Filtros que "Limpar filtros" tira; o público (abas) e as diretorias recolhidas (accordion da matriz) ficam. */
const CLEARABLE = ["q", "pendencias", "situacao"] as const;

/**
 * Filtros da matriz, na query string, no mesmo molde da lista de associados: busca (q: nome, apelido, ramo, seção,
 * equipe e função), Situação (situacao=ativos|desligados|todos; desligados só os com registro) e, em `specials`, os
 * avisos que filtram ("N pendências", pendencias=1). O público fica nas abas ao lado do título; as diretorias abrem e
 * recolhem na própria faixa da matriz (`ocultar`).
 */
export function ControlFilters({ specials, result }: { specials?: ReactNode; result?: ReactNode }) {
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

  const anyFilter = CLEARABLE.some((key) => params.get(key));
  return (
    <FilterBar
      end={
        result && (
          <p className="m-0 text-xs whitespace-nowrap text-muted-foreground" aria-live="polite">
            {result}
          </p>
        )
      }
    >
      <SearchField
        label="Buscar por nome, seção, equipe ou função"
        placeholder="Nome, seção ou equipe"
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
      {specials}
      {anyFilter && (
        <Button
          variant="ghost"
          onClick={() => {
            setQ("");
            apply(Object.fromEntries(CLEARABLE.map((key) => [key, null])));
          }}
        >
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
    </FilterBar>
  );
}
