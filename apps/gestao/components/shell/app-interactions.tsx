"use client";

import { useEffect } from "react";

const NATIVE_MENU =
  "input, textarea, select, [contenteditable]:not([contenteditable='false']), a[href], [data-native-context-menu], [data-copy], .select-text, .select-all";

/**
 * O Gestão se comporta como um app: o texto não se seleciona e o clique direito não abre o menu do navegador, salvo em
 * campos, links e no que é marcado como copiável. `data-copy` num elemento (nome de associado, título de ação…) deixa
 * selecionar o texto e copiá-lo pelo menu do navegador ou Ctrl/⌘+C, sem abrir a tela de edição. Num link copiável,
 * arrastar seleciona (CSS em app/globals.css + `draggable={false}`) e o clique que termina essa seleção não navega.
 */
export function AppInteractions() {
  useEffect(() => {
    function suppressBrowserMenu(event: MouseEvent) {
      const target = event.target;
      if (event.defaultPrevented || (target instanceof Element && target.closest(NATIVE_MENU))) return;
      event.preventDefault();
    }

    function keepSelection(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest("a[href]");
      if (!link || !(link.matches("[data-copy]") || link.closest("[data-copy]"))) return;
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || !selection.rangeCount) return;
      if (!selection.getRangeAt(0).intersectsNode(link)) return;
      // Antes do React (que escuta na raiz) e do navegador: quem selecionou o nome quer copiá-lo, não abrir a tela.
      event.preventDefault();
      event.stopPropagation();
    }

    function noRangeSelection(event: MouseEvent) {
      // Shift+clique em caixas marca a faixa de linhas (Materiais, Movimentações): não deve selecionar os nomes
      // copiáveis entre elas. O clique continua marcando a caixa.
      const target = event.target;
      if (event.shiftKey && target instanceof Element && target.closest("input[type='checkbox'], [role='checkbox']")) {
        event.preventDefault();
      }
    }

    // Os menus de contexto do Gestão recebem o evento antes deste listener.
    document.addEventListener("contextmenu", suppressBrowserMenu);
    document.addEventListener("click", keepSelection, true);
    document.addEventListener("mousedown", noRangeSelection);
    return () => {
      document.removeEventListener("contextmenu", suppressBrowserMenu);
      document.removeEventListener("click", keepSelection, true);
      document.removeEventListener("mousedown", noRangeSelection);
    };
  }, []);

  return null;
}
