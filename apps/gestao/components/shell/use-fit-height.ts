"use client";

import { useLayoutEffect, type RefObject } from "react";

/**
 * Uma rolagem só: dá ao elemento (que rola por dentro) a altura que sobra na janela, contando o que vem acima e
 * abaixo dele, para a página não rolar. Se não sobra nem `min` px, tira a altura máxima: a página rola e o elemento
 * mostra tudo (nunca as duas rolagens).
 */
export function useFitHeight(ref: RefObject<HTMLElement | null>, min = 240) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const fit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = el.getBoundingClientRect();
        const top = rect.top + window.scrollY;
        const below = document.documentElement.scrollHeight - (top + rect.height);
        const available = Math.floor(window.innerHeight - top - below);
        const value = available >= min ? `${available}px` : "none";
        if (el.style.maxHeight !== value) el.style.maxHeight = value;
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(document.body);
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [ref, min]);
}
