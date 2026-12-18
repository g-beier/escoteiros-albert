"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { FilterBar, FilterField } from "@geas/ui/components/filter-bar";
import { OptionSelect, type Option } from "@geas/ui/components/option-controls";

/**
 * Filtros do histórico de alterações (067): tipo de registro, quem e período, aplicados na hora pela URL. Mudar um
 * filtro volta para a primeira página (`antes` sai); "Limpar filtros" tira todos, inclusive o registro escolhido.
 */
export function AuditFilters({ types, actors }: { types: Option[]; actors: Option[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [pending, startTransition] = useTransition();
  const active = ["tipo", "quem", "de", "ate", "registro"].some((key) => params.get(key));

  function apply(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    next.delete("antes");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    startTransition(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
  }

  return (
    <FilterBar aria-busy={pending}>
      <FilterField label="Registro" htmlFor="audit-type">
        <OptionSelect
          id="audit-type"
          value={params.get("tipo") ?? ""}
          options={types}
          emptyLabel="Todos"
          className="w-48"
          onValueChange={(value) => apply({ tipo: value, registro: "" })}
        />
      </FilterField>
      <FilterField label="Quem" htmlFor="audit-actor">
        <OptionSelect
          id="audit-actor"
          value={params.get("quem") ?? ""}
          options={actors}
          emptyLabel="Todos"
          className="w-48"
          onValueChange={(value) => apply({ quem: value })}
        />
      </FilterField>
      <FilterField label="De" htmlFor="audit-from">
        <Input
          id="audit-from"
          type="date"
          className="w-36 num"
          defaultValue={params.get("de") ?? ""}
          onChange={(event) => apply({ de: event.target.value })}
        />
      </FilterField>
      <FilterField label="Até" htmlFor="audit-to">
        <Input
          id="audit-to"
          type="date"
          className="w-36 num"
          defaultValue={params.get("ate") ?? ""}
          onChange={(event) => apply({ ate: event.target.value })}
        />
      </FilterField>
      {active && (
        <Button
          variant="ghost"
          onClick={() => startTransition(() => router.replace(path, { scroll: false }))}
          disabled={pending}
        >
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
    </FilterBar>
  );
}
