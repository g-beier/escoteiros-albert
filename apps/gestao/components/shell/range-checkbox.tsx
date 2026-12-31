"use client";

import { useRef, type ComponentProps } from "react";
import { Checkbox } from "@geas/ui/components/checkbox";

/**
 * Caixa de uma linha em lista com seleção múltipla: avisa se o clique veio com Shift, para marcar a faixa
 * (`idRange`, lib/id-range.ts) desde a última clicada.
 */
export function RangeCheckbox({
  onCheck,
  ...props
}: Omit<ComponentProps<typeof Checkbox>, "onCheckedChange"> & { onCheck: (on: boolean, range: boolean) => void }) {
  // a mudança da caixa não diz se o Shift estava apertado; o clique que a causou diz
  const shift = useRef(false);
  return (
    <span
      className="contents"
      onClickCapture={(event) => {
        // o Base UI repassa o clique ao input por código: só o da pessoa conta
        if (event.nativeEvent.isTrusted) shift.current = event.shiftKey;
      }}
    >
      <Checkbox {...props} onCheckedChange={(on) => onCheck(on, shift.current)} />
    </span>
  );
}
