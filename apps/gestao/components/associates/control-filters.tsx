"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconEye, IconEyeOff } from "@tabler/icons-react";
import { FilterBar, FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { Toggle } from "@geas/ui/components/toggle";
import { ToggleGroup, ToggleGroupItem } from "@geas/ui/components/toggle-group";
import { cn } from "@geas/ui/lib/utils";
import { directorateLabels, DIRECTORATES, hiddenParam, type Directorate } from "@/lib/associates/controls";

/**
 * Filtros da matriz, na query string: q, pendencias=1, desligados=1 e ocultar (slugs das diretorias escondidas).
 * O público (publico=jovens|adultos) fica nas abas do cabeçalho. Toda mudança mantém os outros filtros.
 */
export function ControlFilters({ hidden }: { hidden: Directorate[] }) {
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
    <div className="grid gap-2">
      <FilterBar>
        <SearchField
          label="Buscar associado pelo nome"
          placeholder="Buscar associado"
          value={q}
          onChange={(event) => onSearch(event.target.value)}
        />
        <Toggle
          variant="outline"
          pressed={params.get("pendencias") === "1"}
          onPressedChange={(pressed) => apply({ pendencias: pressed ? "1" : null })}
        >
          Só pendências
        </Toggle>
        <Toggle
          variant="outline"
          pressed={params.get("desligados") === "1"}
          onPressedChange={(pressed) => apply({ desligados: pressed ? "1" : null })}
        >
          Incluir desligados
        </Toggle>
      </FilterBar>
      <FilterField label="Ocultar diretoria" id="filter-hide-label" className="flex-wrap">
        <ToggleGroup
          multiple
          variant="outline"
          aria-labelledby="filter-hide-label"
          value={hidden}
          onValueChange={(next) => apply({ ocultar: hiddenParam(next as Directorate[]) || null })}
          className="flex-wrap"
        >
          {DIRECTORATES.map((directorate) => {
            const off = hidden.includes(directorate);
            return (
              <ToggleGroupItem
                key={directorate}
                value={directorate}
                className={cn(off && "text-muted-foreground line-through")}
              >
                {off ? (
                  <IconEyeOff data-icon="inline-start" aria-hidden />
                ) : (
                  <IconEye data-icon="inline-start" aria-hidden />
                )}
                {directorateLabels[directorate]}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </FilterField>
    </div>
  );
}
