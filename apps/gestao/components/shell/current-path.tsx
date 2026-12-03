"use client";

import { usePathname } from "next/navigation";

/** Endereço aberto, para o cartão das telas de status (o servidor do `not-found` não recebe o caminho). */
export function CurrentPath() {
  const path = usePathname();
  return <span className="num break-all">{path}</span>;
}
