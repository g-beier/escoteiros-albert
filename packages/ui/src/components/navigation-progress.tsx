"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@geas/ui/lib/utils";

/** Sem barra nas navegações rápidas (evita piscar). */
const SHOW_AFTER = 150;
/** A partir daqui, além da barra, um aviso escrito. */
const SLOW_AFTER = 4_000;
/** Navegação que nunca terminou (cancelada, link tratado por outro código): some sozinha. */
const GIVE_UP_AFTER = 45_000;

type Phase = "waiting" | "loading" | "slow";

/**
 * Carregamento entre telas: as páginas são dinâmicas e sem `loading.tsx` (cada uma espera o servidor), e o app
 * instalado não tem a barra do navegador. Um clique num link interno ou o envio de um formulário GET acende uma barra
 * no topo (depois de 150 ms) e, passados 4 s, o aviso "Carregando…" no pé da tela. Apaga quando a URL muda (navegação
 * do Next) ou com a página nova (carga completa, como trocar de módulo). Não faz pedido nenhum.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = `${pathname}?${search}`;
  /** URL de onde a navegação saiu: enquanto for a atual, está carregando. */
  const [from, setFrom] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("waiting");
  const timers = useRef<number[]>([]);
  const hereRef = useRef(here);
  useEffect(() => {
    hereRef.current = here;
  }, [here]);
  // a URL mudou: a navegação terminou (ajuste no render, sem efeito; voltar depois à mesma URL não reacende a barra)
  if (from !== null && from !== here) setFrom(null);

  useEffect(() => {
    const clear = () => {
      for (const timer of timers.current) window.clearTimeout(timer);
      timers.current = [];
    };
    const start = () => {
      clear();
      setFrom(hereRef.current);
      setPhase("waiting");
      timers.current = [
        window.setTimeout(() => setPhase("loading"), SHOW_AFTER),
        window.setTimeout(() => setPhase("slow"), SLOW_AFTER),
        window.setTimeout(() => setFrom(null), GIVE_UP_AFTER),
      ];
    };
    const sameDocument = (url: URL) =>
      url.origin === location.origin && url.pathname === location.pathname && url.search === location.search;

    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement)) return;
      if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      // link que abre um diálogo na própria tela (ex.: nome do material → ficha) não troca de página; sem isso a barra
      // ficaria esperando uma URL nova que nunca vem e, aos 4 s, diria "conexão lenta"
      if (link.hasAttribute("aria-haspopup")) return;
      const url = new URL(link.href, location.href);
      if (url.origin !== location.origin || sameDocument(url)) return;
      // downloads e PDFs abertos pelo navegador não trocam de tela
      if (/\/(relatorios|exportar)\//.test(url.pathname) || url.searchParams.has("baixar")) return;
      start();
    }
    function onSubmit(event: SubmitEvent) {
      const form = event.target as HTMLFormElement | null;
      if (event.defaultPrevented || !form || (form.method || "get").toLowerCase() !== "get") return;
      start();
    }
    // voltar para uma página guardada pelo navegador (bfcache) não pode trazer a barra acesa
    const onPageShow = () => {
      clear();
      setFrom(null);
    };

    window.addEventListener("click", onClick);
    window.addEventListener("submit", onSubmit);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      clear();
      window.removeEventListener("click", onClick);
      window.removeEventListener("submit", onSubmit);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  const active = from === here && phase !== "waiting";
  return (
    <>
      {/* Filho direto do <body> e hidratado por último (Suspense de useSearchParams): se um diálogo ou menu modal da
          Base UI abre antes, ele marca este elemento com `data-base-ui-inert`, que o servidor não mandou. O atributo é
          posto de propósito e deve ficar; o aviso de hidratação desse caso não aponta erro. */}
      <div
        aria-hidden
        suppressHydrationWarning
        className={cn(
          "pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden transition-opacity duration-200",
          active ? "opacity-100" : "opacity-0",
        )}
      >
        {active && <div className="geas-progress h-full w-1/3 bg-primary" />}
      </div>
      {active && phase === "slow" && (
        <p
          role="status"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-[100] m-0 -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-md"
        >
          Carregando… a conexão está lenta.
        </p>
      )}
    </>
  );
}
