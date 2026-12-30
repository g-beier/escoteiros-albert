"use client";

import { useSearchParams } from "next/navigation";

/** Filtros da tela no endereço, sem ir ao servidor: a lista inteira já está aqui. */
export function useUrlFilters() {
  const params = useSearchParams();
  const set = (changes: Record<string, string | null>) => {
    // o endereço de agora, não o do render: duas mudanças seguidas não se perdem
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
  };
  return [params, set] as const;
}
