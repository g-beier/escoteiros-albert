"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronRight, IconLoader2, IconSearch } from "@tabler/icons-react";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { findScreens, type ScreenLink } from "@/lib/navigation";
import type { SearchHit, SearchResponse } from "@/lib/search";

/** Pausa depois da última tecla antes de buscar. */
const DELAY = 250;
const GROUPS: { kind: SearchHit["kind"]; title: string }[] = [
  { kind: "associado", title: "Associados" },
  { kind: "evento", title: "Eventos" },
  { kind: "acao", title: "Ações" },
  { kind: "material", title: "Materiais" },
  { kind: "tela", title: "Telas" },
  { kind: "ajuda", title: "Central de Ajuda" },
];

/**
 * Busca geral: associados, eventos, ações, materiais, telas (`screens`, sem ir ao servidor) e artigos da Ajuda num menu suspenso preso ao campo (altura máxima, rola por dentro),
 * com resultados enquanto se digita (a partir de 2 letras). Teclado: ↑/↓ escolhem, Enter abre, Esc fecha. Cada
 * grupo que passou do limite termina num link que abre a lista do módulo já filtrada. `inline` (painel do cabeçalho):
 * começa em foco, os resultados ficam no fluxo e o Esc é do painel.
 */
export function GlobalSearch({
  className,
  screens,
  inline = false,
  onNavigate,
}: {
  className?: string;
  screens: ScreenLink[];
  inline?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(`/busca?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal });
        if (response.ok) {
          setResult((await response.json()) as SearchResponse);
          setActive(0);
        }
      } catch {
        // busca cancelada por uma tecla nova: o próximo pedido traz o resultado
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DELAY);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const shown = trimmed.length >= 2 && result?.query === trimmed ? result : null;
  const found: SearchHit[] = shown
    ? [
        ...shown.hits,
        ...findScreens(screens, trimmed).map(({ href, label, where }) => ({
          kind: "tela" as const,
          id: href,
          href,
          title: label,
          detail: where,
        })),
      ]
    : [];
  // na ordem dos grupos: é a mesma da lista e das setas
  const hits = GROUPS.flatMap(({ kind }) => found.filter((hit) => hit.kind === kind));
  const visible = open && trimmed.length >= 2;
  const optionId = (index: number) => `${listId}-${index}`;

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    setOpen(false);
    onNavigate?.();
    router.push(hit.href);
  };

  return (
    <div ref={boxRef} className={cn("relative", className)} role="search">
      <IconSearch
        className={cn(
          "pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground",
          inline && "top-5.5",
        )}
        aria-hidden
      />
      <Input
        type="search"
        role="combobox"
        aria-label="Buscar"
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={visible && hits.length ? optionId(active) : undefined}
        autoFocus={inline}
        placeholder={inline ? "Pessoa, evento, material ou tela" : "Buscar…"}
        autoComplete="off"
        enterKeyHint="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            // Com o menu aberto, Esc só fecha (o campo de busca apagaria o texto); fechado, apaga como sempre.
            if (inline) return;
            if (visible) event.preventDefault();
            setOpen(false);
            return;
          }
          if (!hits.length) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => (index + (event.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
          } else if (event.key === "Enter" && visible) {
            event.preventDefault();
            go(hits[active]);
          }
        }}
        className={cn(
          "h-8 pr-8 pl-9 md:text-sm [&::-webkit-search-cancel-button]:appearance-none",
          inline && "h-11 text-base md:text-base",
        )}
      />
      {loading && (
        <IconLoader2
          className={cn(
            "pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground motion-reduce:animate-none",
            inline && "top-3.5",
          )}
          aria-hidden
        />
      )}
      {visible && (
        <div
          className={cn(
            "mt-1.5 text-popover-foreground",
            !inline &&
              "absolute top-full right-0 left-0 z-50 max-h-[min(26rem,60vh)] overflow-y-auto overscroll-contain rounded-xl border bg-popover shadow-[0_10px_28px_rgb(42_42_45/0.14)]",
          )}
          aria-live="polite"
        >
          {!shown ? (
            <p className="m-0 px-4 py-3 text-xs text-muted-foreground">Buscando…</p>
          ) : hits.length === 0 ? (
            <p className="m-0 px-4 py-3 text-xs text-muted-foreground">Nada encontrado para “{trimmed}”.</p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Resultados" className="m-0 list-none p-1">
              {GROUPS.map((group) => {
                const more = shown.more[group.kind];
                const items = hits.map((hit, index) => ({ hit, index })).filter(({ hit }) => hit.kind === group.kind);
                if (!items.length) return null;
                return (
                  <li key={group.kind} role="presentation">
                    <p className="sticky top-0 m-0 bg-popover px-3 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground">
                      {group.title}
                    </p>
                    <ul role="group" aria-label={group.title} className="m-0 list-none p-0">
                      {items.map(({ hit, index }) => (
                        <li
                          key={hit.id}
                          id={optionId(index)}
                          role="option"
                          aria-selected={index === active}
                          className={cn(
                            "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2",
                            index === active && "bg-muted",
                          )}
                          onPointerEnter={() => setActive(index)}
                          onClick={() => go(hit)}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm">{hit.title}</span>
                            <span
                              className={cn(
                                "block truncate num text-xs text-muted-foreground",
                                hit.warn && "text-destructive",
                              )}
                            >
                              {hit.detail}
                            </span>
                          </span>
                          <IconChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                        </li>
                      ))}
                      {more && (
                        <li role="presentation" className="px-3 py-1.5">
                          <Link
                            href={more.href}
                            className="text-xs font-semibold text-primary hover:underline"
                            onClick={() => {
                              setOpen(false);
                              onNavigate?.();
                            }}
                          >
                            {more.label}
                          </Link>
                        </li>
                      )}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
