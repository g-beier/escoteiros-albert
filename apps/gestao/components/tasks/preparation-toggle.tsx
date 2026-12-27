"use client";

import { FilterToggle } from "@geas/ui/components/filter-bar";
import { useQueryApply } from "@/components/shell/query-filters";
import { PREPARATION_COOKIE } from "@/lib/tasks/timeline";

const YEAR_SECONDS = 365 * 24 * 60 * 60;

/** Oculta a preparação no Calendário; a escolha fica na URL e volta na próxima visita (cookie). */
export function PreparationToggle({ hidden, className }: { hidden: boolean; className?: string }) {
  const { apply } = useQueryApply();
  return (
    <FilterToggle
      className={className}
      pressed={hidden}
      onPressedChange={(on) => {
        const value = on ? "ocultar" : "mostrar";
        document.cookie = `${PREPARATION_COOKIE}=${value}; Path=/acoes/calendario; Max-Age=${YEAR_SECONDS}; SameSite=Lax`;
        apply({ preparacao: value });
      }}
    >
      Ocultar preparação
    </FilterToggle>
  );
}
