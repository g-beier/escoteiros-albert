"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconFilterOff } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { FilterBar, FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { Toggle } from "@geas/ui/components/toggle";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { TASK_STATE_LABELS } from "@/lib/tasks/periods";
import { rememberView, type ViewCookie } from "@/lib/view-cookies";

const situations = Object.entries(TASK_STATE_LABELS).map(([value, label]) => ({ value, label }));

/**
 * Busca, situação e "Só as minhas" (filtros, que "Limpar filtros" desfaz), depois os avisos que filtram ou levam à
 * revisão (`specials`, `AttentionLink`) e, à direita, o agrupamento da lista (`groupings`, parâmetro `groupParam`,
 * padrão `ver`; o primeiro é o padrão e não vai na URL). Agrupar não é filtro: muda só a arrumação.
 */
export function TaskFilters({
  showSituation = false,
  groupings,
  groupParam = "ver",
  remembered,
  specials,
  kinds,
}: {
  showSituation?: boolean;
  /** Opções do filtro Tipo (`tipo`); sem elas o filtro não aparece. */
  kinds?: { value: string; label: string }[];
  groupings?: { value: string; label: string }[];
  groupParam?: string;
  /** Agrupamento lembrado em cookie: o que vale agora; a URL (de um link) sai quando a pessoa escolhe outro. */
  remembered?: { cookie: ViewCookie; value: string };
  /** Avisos (`AttentionLink`: a definir, a confirmar, para revisar), depois dos filtros e antes de "Limpar filtros". */
  specials?: ReactNode;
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
  const toDefine = params.get("definir") === "1";
  const kind = kinds?.find((option) => option.value === params.get("tipo"))?.value ?? "";
  const active = Boolean(text.trim() || query || mine || situation || toDefine || kind);
  const grouping =
    groupings?.find((g) => g.value === (remembered?.value ?? params.get(groupParam)))?.value ??
    groupings?.[0]?.value ??
    "";

  if (query !== currentQuery) {
    setCurrentQuery(query);
    if (query !== submittedQuery) setText(query);
  }

  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(changes: Record<string, string>, refresh = false) {
    clearTimeout(timer.current);
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() === params.toString()) {
      if (refresh) startTransition(() => router.refresh());
      return;
    }
    setSubmittedQuery(next.get("q") ?? "");
    startTransition(() => router.replace(next.size ? `${path}?${next}` : path, { scroll: false }));
  }

  function search(value: string) {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value.trim() }), 300);
  }

  return (
    <FilterBar
      aria-busy={pending}
      end={
        groupings &&
        groupings.length > 1 && (
          <FilterField label="Agrupar por" htmlFor="task-filter-grouping">
            <OptionSelect
              id="task-filter-grouping"
              value={grouping}
              options={groupings}
              className="w-36"
              onValueChange={(value) => {
                if (remembered) rememberView(remembered.cookie, value);
                const inUrl = !remembered && value !== groupings[0].value;
                apply({ q: text.trim(), [groupParam]: inUrl ? value : "" }, Boolean(remembered));
              }}
            />
          </FilterField>
        )
      }
    >
      <SearchField
        label="Buscar ação, evento ou responsável"
        placeholder="Buscar ação, evento ou responsável"
        value={text}
        onChange={(event) => search(event.target.value)}
      />
      {kinds && (
        <FilterField label="Tipo" htmlFor="task-filter-kind">
          <OptionSelect
            id="task-filter-kind"
            value={kind}
            options={kinds}
            emptyLabel="Todos"
            className="w-40"
            onValueChange={(value) => apply({ q: text.trim(), tipo: value })}
          />
        </FilterField>
      )}
      {showSituation && (
        <FilterField label="Situação" htmlFor="task-filter-situation">
          <OptionSelect
            id="task-filter-situation"
            value={situation}
            options={situations}
            emptyLabel="Todas"
            className="w-40"
            onValueChange={(value) => apply({ q: text.trim(), situacao: value })}
          />
        </FilterField>
      )}
      <Toggle
        variant="outline"
        pressed={mine}
        onPressedChange={(pressed) => apply({ q: text.trim(), minhas: pressed ? "1" : "" })}
      >
        Só as minhas
      </Toggle>
      {specials}
      {active && (
        <Button
          variant="ghost"
          onClick={() => {
            setText("");
            apply({
              q: "",
              minhas: "",
              definir: "",
              ...(kinds ? { tipo: "" } : {}),
              ...(showSituation ? { situacao: "" } : {}),
            });
          }}
        >
          <IconFilterOff data-icon="inline-start" /> Limpar filtros
        </Button>
      )}
    </FilterBar>
  );
}
