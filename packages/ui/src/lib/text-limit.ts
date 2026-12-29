"use client";

import { createContext, useContext } from "react";

/** Dentro de um formulário com validação ao digitar (ActionForm). */
export const LiveFormContext = createContext(false);

/**
 * `maxLength` do navegador trava a digitação e corta o texto colado sem avisar. Num formulário com validação ao digitar,
 * o limite vira `data-limit`: o texto entra inteiro e o campo mostra quanto passou. Fora dele, segue o do navegador.
 */
export function useTextLimit(maxLength: number | undefined) {
  const live = useContext(LiveFormContext);
  return live && maxLength ? { "data-limit": maxLength } : { maxLength };
}
