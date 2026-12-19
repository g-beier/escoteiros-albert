"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { STATUS_FILTERS, STATUS_LABELS, statusFilter } from "@/lib/associates/model";

const statusOptions = STATUS_FILTERS.map((value) => ({ value, label: STATUS_LABELS[value] }));

/** Filtros que "Limpar filtros" tira (a ordem da lista fica). */
const CLEARABLE = ["q", "ramo", "situacao", "registro", "revisao", "ver"] as const;

/**
 * Filtros da lista, na query string: q (nome e apelido), ramo (um só; vazio = todos), situacao (ativos, padrão;
 * desligados; todos) e, em `specials`, os avisos que filtram (registro provisório, para revisar, estrelas a
 * entregar…), um por vez. `result` (à direita) é a contagem de resultados da tela.
 */
export function AssociateFilters({
  branches,
  specials,
  result,
}: {
  /** Opções do filtro de ramo; sem elas (Vida escoteira) o filtro não aparece. */
  branches?: { value: string; label: string }[];
  /** Avisos que filtram (`AttentionLink`), depois dos filtros e antes de "Limpar filtros". */
  specials?: ReactNode;
  result?: ReactNode;
}) {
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
        label={branches ? "Buscar por nome, seção, equipe ou função" : "Buscar associado pelo nome"}
        placeholder={branches ? "Nome, seção ou equipe" : "Buscar associado"}
        value={q}
        onChange={(event) => onSearch(event.target.value)}
      />
      {branches && (
        <FilterField label="Ramo" htmlFor="filter-branch">
          <OptionSelect
            id="filter-branch"
            value={params.get("ramo") ?? ""}
            emptyLabel="Todos"
            options={branches.filter((b) => b.value).map((b) => ({ value: b.value, label: b.label }))}
            className="w-36"
            onValueChange={(value) => apply({ ramo: value || null })}
          />
        </FilterField>
      )}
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
