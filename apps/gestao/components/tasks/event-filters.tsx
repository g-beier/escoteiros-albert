"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { Input } from "@geas/ui/components/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@geas/ui/components/select";
import { useFocusedEvent } from "@/components/tasks/focused-event";
import type { Organizer } from "@/lib/tasks/model";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CLEARABLE = ["q", "orgao", "de", "ate", "definir"] as const;

/**
 * Filtros de Eventos, aplicados na hora, como nas outras barras: busca (nome, tema, local), órgãos (vários), período
 * (De/Até, vale quando a data fica completa e em ordem) e, em `specials`, o selo "N a definir". O ano fica no cabeçalho.
 * "Limpar filtros" também tira o destaque do evento aberto por "Ver evento" (#evento-<id>).
 */
export function EventFilters({
  organizers,
  specials,
}: {
  organizers: Pick<Organizer, "id" | "name">[];
  specials?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { focusedId, clearFocus } = useFocusedEvent();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [period, setPeriod] = useState({ from: params.get("de") ?? "", to: params.get("ate") ?? "" });
  // estado local: vários cliques seguidos não esperam a URL de cada um
  const [organizerIds, setOrganizerIds] = useState(params.getAll("orgao"));
  // um temporizador por campo: a data não cancela a busca que ainda vai sair
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  // Os filtros desta barra moram aqui (ref, sempre o valor de agora) e cada mudança grava todos na URL: uma data
  // aplicada logo depois dos órgãos não depende da navegação anterior ter chegado.
  const current = useRef({ q: q.trim(), orgao: organizerIds, de: period.from, ate: period.to });
  const apply = (changes: Partial<{ q: string; orgao: string[]; de: string; ate: string }>) => {
    current.current = { ...current.current, ...changes };
    const next = new URLSearchParams(params);
    for (const key of ["q", "orgao", "de", "ate"] as const) {
      next.delete(key);
      const value = current.current[key];
      for (const item of Array.isArray(value) ? value : value ? [value] : []) next.append(key, item);
    }
    const query = next.toString();
    startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
  };
  const later = (key: string, changes: Parameters<typeof apply>[0], ms: number) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => apply(changes), ms);
  };
  const reversed = DATE.test(period.from) && DATE.test(period.to) && period.from > period.to;
  const setDate = (key: "from" | "to", value: string) => {
    const next = { ...period, [key]: value };
    setPeriod(next);
    // vazio tira o limite; incompleta ou fora de ordem espera
    const ok = (v: string) => v === "" || DATE.test(v);
    if (ok(next.from) && ok(next.to) && !(next.from && next.to && next.from > next.to))
      later("periodo", { de: next.from, ate: next.to }, 400);
  };
  const anyFilter = CLEARABLE.some((key) => params.get(key));

  return (
    <FilterBar aria-busy={pending}>
      <SearchField
        label="Buscar evento por nome, tema ou local"
        placeholder="Buscar evento, tema ou local"
        value={q}
        onChange={(event) => {
          setQ(event.target.value);
          later("q", { q: event.target.value.trim() }, 300);
        }}
      />
      <FilterField label="Órgãos" htmlFor="event-filter-organizer">
        <Select
          multiple
          value={organizerIds}
          onValueChange={(values: string[]) => {
            setOrganizerIds(values);
            apply({ orgao: values });
          }}
        >
          <SelectTrigger id="event-filter-organizer" className="w-44">
            <SelectValue>
              {(values: string[]) => (
                <span className="truncate">
                  {values.length > 1
                    ? `${values.length} órgãos`
                    : (organizers.find((organizer) => organizer.id === values[0])?.name ?? "Todos os órgãos")}
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent align="start" alignItemWithTrigger={false} className="w-max max-w-(--available-width)">
            <SelectGroup>
              {organizers.map((organizer) => (
                <SelectItem key={organizer.id} value={organizer.id} className="pr-8">
                  {organizer.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </FilterField>
      <FilterField label="De" htmlFor="event-filter-from">
        <Input
          id="event-filter-from"
          type="date"
          className="w-36 num"
          value={period.from}
          onChange={(event) => setDate("from", event.target.value)}
          aria-invalid={reversed}
        />
      </FilterField>
      <FilterField label="Até" htmlFor="event-filter-to">
        <Input
          id="event-filter-to"
          type="date"
          className="w-36 num"
          value={period.to}
          onChange={(event) => setDate("to", event.target.value)}
          aria-invalid={reversed}
        />
      </FilterField>
      {specials}
      {(anyFilter || focusedId) && (
        <Button
          variant="ghost"
          onClick={() => {
            Object.values(timers.current).forEach(clearTimeout);
            setQ("");
            setPeriod({ from: "", to: "" });
            setOrganizerIds([]);
            current.current = { q: "", orgao: [], de: "", ate: "" };
            clearFocus();
            if (!anyFilter) return;
            const next = new URLSearchParams(params);
            for (const key of CLEARABLE) next.delete(key);
            const query = next.toString();
            startTransition(() => router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false }));
          }}
        >
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
      {reversed && (
        <p role="alert" className="m-0 w-full text-xs text-destructive">
          A data inicial é depois da final.
        </p>
      )}
    </FilterBar>
  );
}
