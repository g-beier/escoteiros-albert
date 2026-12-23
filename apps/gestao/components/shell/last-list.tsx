"use client";

import { useEffect, useSyncExternalStore, type ComponentProps } from "react";
import { Link } from "@geas/ui/components/link";
import { listHref } from "@/lib/finance/entries";
import { materialsBackHref } from "@/lib/inventory/material-list";
import { ASSOCIATES_LIST, associatesListHref, TASKS_LIST, tasksListHref } from "@/lib/last-list";

export type ListScope = "materiais" | "lancamentos" | "associados" | "acoes";

const SCOPES: Record<ListScope, { key: string; fallback: string; sanitize: (raw: string | undefined) => string }> = {
  materiais: {
    key: "geas:last-list:materiais",
    fallback: "/inventario/materiais",
    sanitize: materialsBackHref,
  },
  lancamentos: {
    key: "geas:last-list:lancamentos",
    fallback: "/financeiro/lancamentos/movimentacoes",
    sanitize: listHref,
  },
  associados: { key: "geas:last-list:associados", fallback: ASSOCIATES_LIST, sanitize: associatesListHref },
  acoes: { key: "geas:last-list:acoes", fallback: TASKS_LIST, sanitize: tasksListHref },
};

const noopSubscribe = () => () => {};

/** Lê a última URL salva da lista (validada pelo sanitizador do escopo); no SSR ou sem valor, devolve a lista padrão. */
export function readLastList(scope: ListScope): string {
  const { key, fallback, sanitize } = SCOPES[scope];
  if (typeof window === "undefined") return fallback;
  try {
    return sanitize(window.sessionStorage.getItem(key) ?? undefined);
  } catch {
    return fallback;
  }
}

/** Grava a URL atual da lista na aba (sobrevive a recarga e a fluxos detalhe → editar → salvar sem poluir links). */
export function writeLastList(scope: ListScope, href: string) {
  const { key, sanitize } = SCOPES[scope];
  try {
    window.sessionStorage.setItem(key, sanitize(href));
  } catch {
    // armazenamento indisponível (aba anônima restrita, cota): volta para a lista padrão
  }
}

/** Remove a última URL lembrada do escopo (ex.: abrir "Novo lançamento" pelo Resumo, fora de uma lista filtrada). */
export function clearLastList(scope: ListScope) {
  try {
    window.sessionStorage.removeItem(SCOPES[scope].key);
  } catch {
    // ignora erro de armazenamento
  }
}

/** Hook SSR-safe: no primeiro render usa a lista padrão (igual ao servidor); no cliente assume a URL lembrada. */
export function useLastList(scope: ListScope): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => readLastList(scope),
    () => SCOPES[scope].fallback,
  );
}

/** Componente sem UI que memoriza a URL atual da lista enquanto ela estiver montada. */
export function RememberList({ scope, href }: { scope: ListScope; href: string }) {
  useEffect(() => {
    writeLastList(scope, href);
  }, [scope, href]);
  return null;
}

/** Link para a última lista visitada (mantendo filtros, visão e ordem sem `?voltar=` na URL). */
export function LastListLink({ scope, ...props }: { scope: ListScope } & Omit<ComponentProps<typeof Link>, "href">) {
  const href = useLastList(scope);
  return <Link href={href} {...props} />;
}
