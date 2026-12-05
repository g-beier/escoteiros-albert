"use client";

import { useEffect } from "react";

const SUBMITS = 'button[type="submit"], input[type="submit"]';

/**
 * Ctrl+Enter (⌘+Enter no Mac) salva de qualquer campo, inclusive de uma área de texto, onde Enter quebra a linha:
 * - dentro de um formulário, aciona o botão principal (o primeiro botão de envio sem `name`, que é o mesmo que o Enter
 *   aciona num campo); desabilitado, não faz nada;
 * - fora de formulário (rascunhos que gravam em lote, janelas sem `<form>`), clica no botão marcado com
 *   `data-ctrl-enter` da janela aberta, ou da página.
 * Uma vez por página (no layout raiz).
 */
export function SubmitShortcut() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.isComposing || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      const form = target?.closest("form");
      if (form) {
        const buttons = [...form.querySelectorAll<HTMLButtonElement | HTMLInputElement>(SUBMITS)].filter(
          (b) => b.form === form,
        );
        const primary = buttons.find((b) => !b.name) ?? buttons[0];
        event.preventDefault();
        if (!primary) form.requestSubmit();
        else if (!primary.disabled) form.requestSubmit(primary);
        return;
      }
      const scope = target?.closest('[role="dialog"], [role="alertdialog"]') ?? document;
      const button = scope.querySelector<HTMLButtonElement>("[data-ctrl-enter]");
      if (!button) return;
      event.preventDefault();
      if (!button.disabled) button.click();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
