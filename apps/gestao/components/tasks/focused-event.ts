"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";

const FOCUS_HASH = "#evento-";

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

/**
 * Evento em destaque na lista de Eventos: "Ver evento" (linha do tempo, detalhe da ação) chega com #evento-<id>. A URL
 * é a única fonte: mudar um filtro tira o hash e o destaque; `clearFocus` ("Limpar filtros", Esc) faz o mesmo sem ir
 * ao servidor. `:target` sozinho não basta, porque a navegação do Next não o atualiza.
 */
export function useFocusedEvent() {
  // o Next troca a URL sem disparar hashchange: acompanhar os parâmetros faz o hash ser relido a cada filtro
  useSearchParams();
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash,
    () => "",
  );
  const clearFocus = useCallback(() => {
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, []);
  return { focusedId: hash.startsWith(FOCUS_HASH) ? hash.slice(FOCUS_HASH.length) : null, clearFocus };
}
