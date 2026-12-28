"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { IconArrowsVertical, IconFold } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { CALENDAR_FOLDED, rememberView } from "@/lib/view-cookies";

const FoldContext = createContext<{ folded: ReadonlySet<string>; change: (ids: string[], fold: boolean) => void }>({
  folded: new Set(),
  change: () => {},
});

/** Órgãos recolhidos no Calendário (ids, e `NOTES_ROW`): na hora, sem ir ao servidor, e lembrados no aparelho. */
export function TimelineFold({ initial, children }: { initial: string[]; children: ReactNode }) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set(initial));
  const change = (ids: string[], fold: boolean) => {
    const next = new Set(folded);
    for (const id of ids)
      if (fold) next.add(id);
      else next.delete(id);
    setFolded(next);
    rememberView(CALENDAR_FOLDED, [...next]);
  };
  return <FoldContext value={{ folded, change }}>{children}</FoldContext>;
}

export const useTimelineFold = () => useContext(FoldContext);

/** Recolhe todas as linhas da tela ou, com todas recolhidas, mostra todas. */
export function FoldAllButton({ ids }: { ids: string[] }) {
  const { folded, change } = useTimelineFold();
  const all = ids.every((id) => folded.has(id));
  const Icon = all ? IconArrowsVertical : IconFold;
  return (
    <Button variant="outline" onClick={() => change(ids, !all)}>
      <Icon data-icon="inline-start" aria-hidden />
      {all ? "Mostrar todos os órgãos" : "Recolher todos os órgãos"}
    </Button>
  );
}
