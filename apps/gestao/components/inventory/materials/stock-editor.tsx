"use client";

import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { loadMaterialSheet } from "@/app/(inventario)/inventario/materiais/actions";
import { DelegatedContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { withBack } from "@/lib/inventory/material-list";
import { MaterialSheet, type SheetData, type SheetView } from "./material-sheet";
import { AddLotDialog, WithdrawDialog, withdrawLabel } from "./withdraw";

/** O que a linha abre: a ficha (numa vista) ou, direto do menu de contexto, a baixa ou a entrada de um lote. */
type Intent = SheetView | "withdraw" | "addLot";

type Target = {
  materialId: string;
  locationId: string;
  trigger: HTMLElement;
  intent: Intent;
};

/**
 * Linhas da lista de Materiais com um só ouvinte (delegado). O nome do material (`[data-material-sheet]`) abre a ficha;
 * Ctrl/⌘/Shift ou o botão do meio seguem o link para a página do material. O clique direito na linha abre o menu com
 * as mesmas saídas (ficha, página, editar) e, para quem escreve, a baixa e a entrada de lote naquela divisão. O `<tr>`
 * leva os dados em `data-*`: `data-m` material, `data-location` divisão, `data-lot` por quantidade, `data-cons`
 * consumível, `data-off` inativo. A ficha é buscada no servidor só ao abrir.
 */
export function StockEditor({ back, canEdit, children }: { back: string; canEdit: boolean; children: ReactNode }) {
  const [sheet, setSheet] = useState<{ target: Target; data: SheetData } | null>(null);
  const active = useRef<Target | null>(null);
  const request = useRef(0);
  const menuRow = useRef<HTMLTableRowElement | null>(null);

  async function load(target: Target) {
    const sequence = ++request.current;
    try {
      const result = await loadMaterialSheet(target.materialId);
      if (active.current !== target || sequence !== request.current) return false;
      if ("error" in result) toast.error(result.error);
      else if (target.intent === "withdraw" && !result.lots.some((lot) => lot.location_id === target.locationId)) {
        // Outra pessoa deu baixa em tudo entre a lista e o clique.
        toast.error("Não há mais estoque deste material nesta divisão.");
      } else {
        setSheet({ target, data: result });
        return true;
      }
    } catch {
      if (active.current === target) toast.error("Não foi possível carregar a ficha. Tente de novo.");
    }
    return false;
  }

  function close(target: Target) {
    active.current = null;
    setSheet(null);
    requestAnimationFrame(() => target.trigger.focus({ preventScroll: true }));
  }

  async function open(row: HTMLTableRowElement, intent: Intent) {
    const trigger = row.querySelector<HTMLElement>("[data-material-sheet]");
    if (!trigger || !row.dataset.m || active.current) return;
    const target = { materialId: row.dataset.m, locationId: row.dataset.location ?? "", trigger, intent };
    active.current = target;
    trigger.setAttribute("aria-busy", "true");
    try {
      if (!(await load(target))) active.current = null;
    } finally {
      trigger.removeAttribute("aria-busy");
    }
  }

  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const trigger = (event.target as Element).closest<HTMLElement>("[data-material-sheet]");
    const row = trigger?.closest("tr");
    if (!row) return;
    event.preventDefault();
    void open(row, "stock");
  }

  function groupsFor(materialId: string): RowActionGroups {
    const row = menuRow.current;
    if (!row || row.dataset.m !== materialId) return [];
    const writable = canEdit && row.dataset.off === undefined;
    const lot = writable && row.dataset.lot !== undefined;
    return [
      [
        { label: "Abrir ficha", onSelect: () => void open(row, "stock") },
        { label: "Abrir página do material", href: withBack(`/inventario/materiais/${materialId}`, back) },
      ],
      [
        lot &&
          row.dataset.location && {
            label: `${withdrawLabel(row.dataset.cons !== undefined)}…`,
            onSelect: () => void open(row, "withdraw"),
          },
        lot && { label: "Adicionar lote nesta divisão…", onSelect: () => void open(row, "addLot") },
        canEdit && { label: "Editar cadastro…", onSelect: () => void open(row, "edit") },
      ],
    ];
  }

  const target = sheet?.target;
  const data = sheet?.data;
  const divisionLots = target && data ? data.lots.filter((lot) => lot.location_id === target.locationId) : [];

  return (
    <>
      <DelegatedContextMenu
        attr="data-m"
        groupsFor={groupsFor}
        render={
          <div
            className="contents"
            onClickCapture={onClick}
            onContextMenuCapture={(event) => {
              menuRow.current = (event.target as Element).closest<HTMLTableRowElement>("tr[data-m]");
            }}
          />
        }
      >
        {children}
      </DelegatedContextMenu>
      {target && data && target.intent === "withdraw" && (
        <WithdrawDialog
          materialId={data.material.id}
          materialName={data.material.name}
          consumable={data.material.consumable}
          lots={divisionLots}
          onOpenChange={(next) => !next && close(target)}
        />
      )}
      {target && data && target.intent === "addLot" && (
        <AddLotDialog
          materialId={data.material.id}
          locations={data.locations}
          canSell={data.canReview}
          locationId={target.locationId || undefined}
          onOpenChange={(next) => !next && close(target)}
        />
      )}
      {target && data && target.intent !== "withdraw" && target.intent !== "addLot" && (
        <MaterialSheet
          data={data}
          initialLocation={target.locationId}
          initialView={target.intent}
          back={back}
          onClose={() => close(target)}
          onChanged={() => load(target)}
        />
      )}
    </>
  );
}
