import type { KeyboardEvent } from "react";

const FIELD = 'input:not([type="hidden"]), select, textarea, [role="combobox"]';

/**
 * Enter num campo de uma tabela editável (rascunho que grava em lote, como Rubricas e Plano do ano) desce para o campo da
 * mesma coluna na linha seguinte, como numa planilha; Shift+Enter sobe. Gravar o rascunho é Ctrl/⌘+Enter
 * (`SubmitShortcut`, botão com `data-ctrl-enter`). Use como `onKeyDown` do campo.
 */
export function moveInColumnOnEnter(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "Enter" || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
  const cell = event.currentTarget.closest("td, th");
  const row = cell?.parentElement;
  if (!cell || !row) return;
  event.preventDefault();
  const column = [...row.children].indexOf(cell);
  const step = (r: Element | null) => (event.shiftKey ? r?.previousElementSibling : r?.nextElementSibling) ?? null;
  for (let next = step(row); next; next = step(next)) {
    const field = next.children[column]?.querySelector<HTMLElement>(FIELD);
    if (!field || (field as HTMLInputElement).disabled) continue;
    field.focus();
    if (field instanceof HTMLInputElement) field.select();
    return;
  }
}
