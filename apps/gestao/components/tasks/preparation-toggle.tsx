"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FilterToggle } from "@geas/ui/components/filter-bar";
import { CALENDAR_PREPARATION, rememberView } from "@/lib/view-cookies";

/** Oculta a preparação no Calendário: preferência de cada pessoa, lembrada no aparelho. */
export function PreparationToggle({ hidden, className }: { hidden: boolean; className?: string }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [pressed, setPressed] = useOptimistic(hidden);
  return (
    <FilterToggle
      className={className}
      pressed={pressed}
      onPressedChange={(on) => {
        rememberView(CALENDAR_PREPARATION, on ? "ocultar" : "");
        start(() => {
          setPressed(on);
          router.refresh();
        });
      }}
    >
      Ocultar preparação
    </FilterToggle>
  );
}
