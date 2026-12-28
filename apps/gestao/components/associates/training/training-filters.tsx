"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { rememberView, type ViewCookie } from "@/lib/view-cookies";

type Choice = { value: string; label: string };

/** Filtros das telas de Formação, na query string: busca (`q`), selects, avisos que filtram e "Agrupar por". */
export function TrainingFilters({
  searchLabel = "Buscar por adulto ou APF",
  selects,
  specials,
  result,
  grouping,
  clearable,
}: {
  searchLabel?: string;
  selects: { param: string; label: string; emptyLabel: string; options: Choice[] }[];
  specials?: ReactNode;
  result?: ReactNode;
  /** Lembrado em cookie: `value` é o que vale agora; a URL (de um link) sai quando a pessoa escolhe outro. */
  grouping?: { param: string; value: string; cookie: ViewCookie; options: Choice[] };
  /** Parâmetros que "Limpar filtros" tira. */
  clearable: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  return (
    <FilterBar
      end={
        <>
          {grouping && (
            <FilterField label="Agrupar por" htmlFor="training-grouping">
              <OptionSelect
                id="training-grouping"
                value={grouping.value}
                options={grouping.options}
                className="w-32"
                onValueChange={(value) => {
                  rememberView(grouping.cookie, value);
                  if (params.get(grouping.param)) apply({ [grouping.param]: null });
                  else router.refresh();
                }}
              />
            </FilterField>
          )}
          {result && (
            <p className="m-0 text-xs whitespace-nowrap text-muted-foreground" aria-live="polite">
              {result}
            </p>
          )}
        </>
      }
    >
      <SearchField
        label={searchLabel}
        placeholder={searchLabel}
        value={q}
        onChange={(event) => {
          const { value } = event.target;
          setQ(value);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => apply({ q: value.trim() || null }), 300);
        }}
      />
      {selects.map((select) => (
        <FilterField key={select.param} label={select.label} htmlFor={`training-${select.param}`}>
          <OptionSelect
            id={`training-${select.param}`}
            value={params.get(select.param) ?? ""}
            emptyLabel={select.emptyLabel}
            options={select.options}
            className="w-auto"
            onValueChange={(value) => apply({ [select.param]: value || null })}
          />
        </FilterField>
      ))}
      {specials}
      {clearable.some((key) => params.get(key)) && (
        <Button
          variant="ghost"
          onClick={() => {
            setQ("");
            clearTimeout(timer.current);
            apply(Object.fromEntries(clearable.map((key) => [key, null])));
          }}
        >
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
    </FilterBar>
  );
}
