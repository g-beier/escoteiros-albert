"use client";

import { useSearchParams } from "next/navigation";
import { parseLineView, type LineView } from "@/lib/finance/reconciliation";

/** Filtro da lista (`mostrar` na URL). Troca só a URL, sem ir ao servidor: as linhas do período já estão na tela. */
export function useLineView(): [LineView, (view: LineView) => void] {
  const params = useSearchParams();
  return [
    parseLineView(params.get("mostrar")),
    (view) => {
      const next = new URLSearchParams(params);
      if (view === "pendentes") next.delete("mostrar");
      else next.set("mostrar", view);
      window.history.replaceState(null, "", `?${next}`);
    },
  ];
}
