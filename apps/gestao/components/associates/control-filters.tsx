"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconEye, IconEyeOff, IconSearch } from "@tabler/icons-react";
import { Input } from "@geas/ui/components/input";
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
    <div className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="relative min-w-48 flex-1">
          <IconSearch
            className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Buscar associado pelo nome"
            placeholder="Buscar associado"
            className={cn("pl-7", q.trim() && "border-primary")}
            value={q}
            onChange={(event) => onSearch(event.target.value)}
          />
        </div>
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
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span id="filter-hide-label" className="mr-1 text-xs font-medium text-muted-foreground">
          Ocultar diretoria
        </span>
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
      </div>
    </div>
  );
}
