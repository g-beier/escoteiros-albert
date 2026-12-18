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
        // o que vem abaixo da caixa, até o fim do conteúdo da página (o último filho do <main> e o respiro dele).
        // Não o scrollHeight do documento: ele nunca é menor que a janela, e com a página curta contava a faixa vazia
        // como "conteúdo abaixo", repetindo a altura antiga em vez de crescer.
        const main = el.closest("main") ?? document.body;
        const last = main.lastElementChild ?? el;
        const contentBottom =
          last.getBoundingClientRect().bottom + parseFloat(getComputedStyle(main).paddingBottom || "0");
        const below = Math.max(0, contentBottom - rect.bottom);
        const available = Math.floor(window.innerHeight - (rect.top + window.scrollY) - below);
        const value = available >= min ? `${available}px` : "none";
        if (el.style.maxHeight !== value) el.style.maxHeight = value;
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(document.body);
    // Quando a página cabe na janela (a caixa já tem a altura que sobra), o body não muda de altura: trocar de aba no
    // cliente (Controle de dados: Jovens tem o cartão de registro provisório acima, Adultos não) só desloca a caixa e
    // deixava uma faixa vazia embaixo. Blocos que entram ou saem do <main> refazem a conta (não o que muda dentro da
    // grade, a cada marca).
    const mutations = new MutationObserver(fit);
    mutations.observe(el.closest("main") ?? document.body, { childList: true });
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [ref, min]);
}
