"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff, IconSearch } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { cn } from "@geas/ui/lib/utils";
import { TASK_STATE_LABELS } from "@/lib/tasks/periods";

const situations = Object.entries(TASK_STATE_LABELS).map(([value, label]) => ({ value, label }));

/**
 * Busca, situação e "Só as minhas" (filtros, que "Limpar filtros" desfaz) e, à direita, o agrupamento da lista
 * (`groupings`, parâmetro `ver`; o primeiro é o padrão e não vai na URL). Agrupar não é filtro: muda só a arrumação.
 */
export function TaskFilters({
  showSituation = false,
  groupings,
}: {
  showSituation?: boolean;
  groupings?: { value: string; label: string }[];
}) {
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const router = useRouter();
  const path = usePathname();
  const [text, setText] = useState(query);
  const [currentQuery, setCurrentQuery] = useState(query);
  const [submittedQuery, setSubmittedQuery] = useState(query);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mine = params.get("minhas") === "1";
  const situation = showSituation
    ? (situations.find((option) => option.value === params.get("situacao"))?.value ?? "")
    : "";
  const active = Boolean(text.trim() || query || mine || situation);
  const grouping = groupings?.find((g) => g.value === params.get("ver"))?.value ?? groupings?.[0]?.value ?? "";

  if (query !== currentQuery) {
    setCurrentQuery(query);
    if (query !== submittedQuery) setText(query);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(changes: Record<string, string>) {
    clearTimeout(timer.current);
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() === params.toString()) return;
    setSubmittedQuery(next.get("q") ?? "");
    startTransition(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
  }

  function search(value: string) {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value.trim() }), 300);
  }

  return (
    <section aria-label="Filtros" aria-busy={pending} className="flex flex-wrap items-end gap-3">
      <div className="relative min-w-48 flex-1 lg:max-w-sm">
        <IconSearch
          className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          aria-label="Buscar ação, evento ou responsável"
          placeholder="Buscar ação, evento ou responsável"
          className={cn("pl-7", text.trim() && "border-primary")}
          value={text}
          onChange={(event) => search(event.target.value)}
        />
      </div>
      {showSituation && (
        <div className="grid gap-1.5">
          <Label htmlFor="task-filter-situation">Situação</Label>
          <OptionSelect
            id="task-filter-situation"
            value={situation}
            options={situations}
            emptyLabel="Todas"
            className="w-40"
            onValueChange={(value) => apply({ q: text.trim(), situacao: value })}
          />
        </div>
      )}
      <div className="flex items-center gap-2 pb-1.5">
        <Checkbox
          id="task-filter-mine"
          checked={mine}
          onCheckedChange={(checked) => apply({ q: text.trim(), minhas: checked === true ? "1" : "" })}
        />
        <Label htmlFor="task-filter-mine">Só as minhas</Label>
      </div>
      {active && (
        <Button
          variant="ghost"
          onClick={() => {
            setText("");
            apply({ q: "", minhas: "", ...(showSituation ? { situacao: "" } : {}) });
          }}
        >
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
      {groupings && groupings.length > 1 && (
        <div className="grid gap-1.5 sm:ml-auto">
          <Label htmlFor="task-filter-grouping">Agrupar por</Label>
          <OptionSelect
            id="task-filter-grouping"
            value={grouping}
            options={groupings}
            className="w-40"
            onValueChange={(value) => apply({ q: text.trim(), ver: value === groupings[0].value ? "" : value })}
          />
        </div>
      )}
    </section>
  );
}
