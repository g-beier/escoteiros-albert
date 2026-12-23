"use client";

import { useEffect } from "react";

/**
 * Tira da URL os parâmetros de um aviso já mostrado (`?excluido=1`, `?feito=…`, `?sem-acesso=…`): recarregar ou
 * favoritar a tela não repete a mensagem. O aviso continua à vista até a próxima navegação.
 */
export function ClearParams({ names }: { names: string[] }) {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!names.some((name) => url.searchParams.has(name))) return;
    for (const name of names) url.searchParams.delete(name);
    // estado nulo: o Next completa com o dele e passa a usar o endereço novo
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  });
  return null;
}
