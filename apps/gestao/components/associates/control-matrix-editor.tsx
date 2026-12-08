"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  matrixCell,
  personKey,
  statusKey,
  statusMap,
  type ControlItem,
  type ControlStatusRow,
} from "@/lib/associates/controls";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@geas/ui/components/context-menu";
import { ControlStatusDialog, type StatusTarget } from "./control-status-dialog";
import { ControlStandardizeDialog, type StandardizeTarget } from "./control-standardize-dialog";
import type { MatrixRow } from "./control-matrix";

/**
 * Edição da matriz do Controle com um só ouvinte de clique (delegado): as células (`button[data-cell]`, renderizadas
 * no servidor) não levam dados; a pessoa vem do `<tr>` (`data-person-*`) e o item, da coluna (`cellIndex`: a 1ª
 * célula é o nome). Este componente abre o diálogo da situação. Com milhares de células,
 * hidratar um botão com handler por célula era o que sobrava de custo na carga e na rolagem da tela.
 */
export function ControlMatrixEditor({
  items,
  people,
  rows,
  today,
  canStandardize,
  children,
}: {
  items: ControlItem[];
  people: MatrixRow[];
  rows: ControlStatusRow[];
  today: string;
  canStandardize: boolean;
  children: ReactNode;
}) {
  const [target, setTarget] = useState<StatusTarget | null>(null);
  const [standardizeTarget, setStandardizeTarget] = useState<StandardizeTarget | null>(null);
  const [contextItemId, setContextItemId] = useState<string | null>(null);
  const map = useMemo(() => statusMap(rows), [rows]);

  function standardizationFor(itemId: string): StandardizeTarget | null {
    if (!canStandardize) return null;
    const item = items.find((candidate) => candidate.id === itemId);
    if (!item) return null;
    const affected = people.flatMap(({ person }) => {
      const cell = matrixCell(person, item, map);
      return cell.applies || cell.row ? [{ id: person.id, relative: person.relative ?? false }] : [];
    });
    return affected.length ? { item, people: affected } : null;
  }

  function onClick(event: React.MouseEvent<HTMLDivElement>) {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-cell]");
    const cell = button?.closest("td");
    const row = cell?.closest("tr");
    if (!cell || !row) return;
    const { personId, personName, relative, context } = row.dataset;
    const item = items[cell.cellIndex - 1];
    if (!personId || !personName || !item) return;
    const isRelative = relative !== undefined;
    setTarget({
      person: { id: personId, name: personName, relative: isRelative, context: context || undefined },
      item,
      row: map.get(statusKey(personKey({ id: personId, relative: isRelative }), item.id)),
    });
  }

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger
          render={<div onClick={onClick} className="contents" />}
          onContextMenu={(event) => {
            const header = (event.target as Element).closest<HTMLElement>("[data-control-item-id]");
            const itemId = header?.dataset.controlItemId;
            if (!itemId || !standardizationFor(itemId)) {
              event.preventBaseUIHandler();
              return;
            }
            setContextItemId(itemId);
          }}
        >
          {children}
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem
            onClick={() => {
              if (contextItemId) {
                const next = standardizationFor(contextItemId);
                if (next) setStandardizeTarget(next);
              }
            }}
          >
            Padronizar coluna…
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <ControlStatusDialog target={target} today={today} onClose={() => setTarget(null)} />
      <ControlStandardizeDialog target={standardizeTarget} today={today} onClose={() => setStandardizeTarget(null)} />
    </>
  );
}
