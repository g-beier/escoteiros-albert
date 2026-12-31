"use client";

import { useEffect, useRef } from "react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { cn } from "@geas/ui/lib/utils";
import { RangeCheckbox } from "@/components/shell/range-checkbox";
import { lineSuggestion, lineText, matchText, type OpenEntry, type Suggestions } from "@/lib/finance/reconciliation";
import { dateBR, timeBR } from "@/lib/format";
import { Amount, plural } from "./parts";
import type { BoardLine, LinkSet } from "./reconciliation-board";

/** A situação da linha, em texto: o lançamento ligado ou sugerido, ou o que falta. */
function LineState({
  line,
  link,
  suggestions,
  entryById,
}: {
  line: BoardLine;
  link: LinkSet | undefined;
  suggestions: Suggestions;
  entryById: Map<string, OpenEntry>;
}) {
  if (line.status === "ignorada") return <>Ignorada: {line.reason}</>;
  if (line.status === "conciliada")
    return <span className="text-success">Conciliada: {link?.entries.map((e) => e.name).join(" + ")}</span>;
  const { entryIds, pair } = lineSuggestion(line.id, suggestions);
  const entry = pair && entryById.get(entryIds[0]);
  if (entry)
    return (
      <span className="text-primary">
        Sugestão: {entry.name}
        {entry.date !== line.date && ` (${matchText(line, entry).replace("mesmo valor, ", "")})`}
      </span>
    );
  if (entryIds.length)
    return <span className="text-primary">{plural(entryIds.length, "candidato", "candidatos")}</span>;
  return <span className="text-warning">Sem lançamento</span>;
}

/**
 * Linhas do extrato, na ordem do banco: o clique abre a linha no painel; a caixa marca várias abertas; com Shift, um ou
 * outro marca a faixa desde a última linha clicada.
 */
export function LineList({
  lines,
  currentId,
  checked,
  onOpen,
  onExtend,
  onCheck,
  links,
  suggestions,
  entryById,
  empty,
}: {
  lines: BoardLine[];
  currentId: string | null;
  checked: Set<string>;
  onOpen: (id: string) => void;
  onExtend: (id: string) => void;
  onCheck: (id: string, range: boolean) => void;
  links: Map<string, LinkSet>;
  suggestions: Suggestions;
  entryById: Map<string, OpenEntry>;
  empty: { title: string; description?: string };
}) {
  const list = useRef<HTMLUListElement>(null);
  // a próxima linha pode estar fora da parte visível: rola só a lista, nunca a página
  useEffect(() => {
    const box = list.current;
    const row = box?.querySelector<HTMLElement>("[aria-pressed=true]")?.closest("li");
    if (!box || !row) return;
    const top = row.offsetTop - box.offsetTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = top + row.offsetHeight - box.clientHeight;
  }, [currentId]);

  if (!lines.length) return <EmptyState {...empty} />;
  return (
    <ul ref={list} className="m-0 list-none divide-y p-0 md:max-h-[70vh] md:overflow-y-auto">
      {lines.map((line) => {
        const open = line.status === "aberta";
        const current = line.id === currentId;
        return (
          <li
            key={line.id}
            className={cn(
              "flex items-center [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto] hover:bg-muted",
              (current || checked.has(line.id)) && "bg-brand-purple-soft hover:bg-brand-purple-soft",
            )}
          >
            <span className="flex w-10 shrink-0 justify-center">
              {open && (
                <RangeCheckbox
                  checked={checked.has(line.id)}
                  onCheck={(_on, range) => onCheck(line.id, range)}
                  aria-label={`Selecionar linha do extrato ${lineText(line)}`}
                />
              )}
            </span>
            <button
              type="button"
              aria-pressed={current}
              onClick={(event) => (event.shiftKey ? onExtend(line.id) : onOpen(line.id))}
              className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 pr-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span className="w-10 shrink-0 num text-xs text-muted-foreground md:w-18">
                {dateBR(line.date).slice(0, 5)}
                {/* no celular o ano, que já está no período, dá lugar ao nome */}
                <span className="max-md:hidden">{dateBR(line.date).slice(5)}</span>
                {line.time && <span className="block">{timeBR(line.time)}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-semibold break-words" title={line.description}>
                  {line.counterparty || line.description}
                </span>
                <span className="line-clamp-2 text-xs text-muted-foreground">
                  <LineState line={line} link={links.get(line.id)} suggestions={suggestions} entryById={entryById} />
                </span>
              </span>
              <Amount cents={line.amountCents} className="text-sm" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
