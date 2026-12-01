"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronRight, IconLoader2, IconSearch } from "@tabler/icons-react";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import type { SearchHit, SearchResponse } from "@/lib/search";

/** Pausa depois da última tecla antes de buscar. */
const DELAY = 250;
const GROUPS: { kind: SearchHit["kind"]; title: string; more: (q: string) => string }[] = [
  { kind: "associado", title: "Associados", more: (q) => `/associados?q=${encodeURIComponent(q)}` },
  { kind: "material", title: "Materiais", more: (q) => `/inventario/materiais?q=${encodeURIComponent(q)}` },
];

/**
 * Busca geral do Início: associados e materiais num menu suspenso preso ao campo (altura máxima, rola por dentro),
 * com resultados enquanto se digita (a partir de 2 letras). Teclado: ↑/↓ escolhem, Enter abre, Esc fecha. Cada
 * grupo que passou do limite termina em "Ver todos", que abre a lista do módulo já filtrada.
 */
export function GlobalSearch({ label, className }: { label: string; className?: string }) {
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
  const hits = shown?.hits ?? [];
  const visible = open && trimmed.length >= 2;
  const optionId = (index: number) => `${listId}-${index}`;

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    setOpen(false);
    router.push(hit.href);
  };

  return (
    <div ref={boxRef} className={cn("relative", className)} role="search">
      <IconSearch
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        role="combobox"
        aria-label={label}
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={visible && hits.length ? optionId(active) : undefined}
        placeholder={`${label}…`}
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
        className="h-8 pr-8 pl-9 md:text-sm [&::-webkit-search-cancel-button]:appearance-none"
      />
      {loading && (
        <IconLoader2
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground motion-reduce:animate-none"
          aria-hidden
        />
      )}
      {visible && (
        <div
          className="absolute top-full right-0 left-0 z-50 mt-1.5 max-h-[min(26rem,60vh)] overflow-y-auto overscroll-contain rounded-xl border bg-popover text-popover-foreground shadow-[0_10px_28px_rgb(42_42_45/0.14)]"
          aria-live="polite"
        >
          {!shown ? (
            <p className="m-0 px-4 py-3 text-xs text-muted-foreground">Buscando…</p>
          ) : hits.length === 0 ? (
            <p className="m-0 px-4 py-3 text-xs text-muted-foreground">Nada encontrado para “{trimmed}”.</p>
          ) : (
            <ul id={listId} role="listbox" aria-label={label} className="m-0 list-none p-1">
              {GROUPS.map((group) => {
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
                      {shown.more[group.kind] && (
                        <li role="presentation" className="px-3 py-1.5">
                          <Link
                            href={group.more(trimmed)}
                            className="text-xs font-semibold text-primary hover:underline"
                            onClick={() => setOpen(false)}
                          >
                            Ver todos os {group.title.toLowerCase()} com “{trimmed}”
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
