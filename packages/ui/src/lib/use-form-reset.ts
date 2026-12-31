import { useEffect, useRef, type RefObject } from "react";

/** Chama `onReset` quando o formulário em volta de `inside` é limpo: o estado do React não volta sozinho. */
export function useFormReset(inside: RefObject<HTMLElement | null>, onReset: () => void) {
  const latest = useRef(onReset);
  useEffect(() => {
    latest.current = onReset;
  });
  useEffect(() => {
    const form = inside.current?.closest("form");
    const reset = () => latest.current();
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [inside]);
}
