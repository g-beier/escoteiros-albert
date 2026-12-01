"use client";

import { useEffect } from "react";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "0";

/**
 * Registra o service worker (public/sw.js) em produção, com a versão do build (`?v=`): versão nova = caches novos.
 * Em `next dev` fica desligado; `NEXT_PUBLIC_PWA=on` liga também em dev (`?modo=dev`: os arquivos do Next vêm primeiro
 * da rede). Sem service worker, sem rede, o Chrome mostra a própria página "Você está off-line" em vez da nossa.
 * Com rede, pede ao worker para pré-carregar as telas do registro rápido (ele mesmo limita a uma vez a cada 15 min),
 * para abrirem sem sinal. Testar sem sinal: `npm run pwa --workspace=@geas/gestao` (build de produção).
 */
export function ServiceWorker() {
  useEffect(() => {
    const production = process.env.NODE_ENV === "production";
    if (!(production || process.env.NEXT_PUBLIC_PWA === "on") || !("serviceWorker" in navigator)) return;
    const url = `/sw.js?v=${encodeURIComponent(BUILD)}${production ? "" : "&modo=dev"}`;
    navigator.serviceWorker
      .register(url, { scope: "/" })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        if (navigator.onLine && location.pathname !== "/login") registration.active?.postMessage({ type: "aquecer" });
      })
      .catch(() => {
        // sem service worker o app funciona igual, só não abre sem sinal
      });
  }, []);
  return null;
}
