"use client";

import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { loadMaterialSheet } from "@/app/(inventario)/inventario/materiais/actions";
import { MaterialSheet, type SheetData } from "./material-sheet";

type Target = {
  materialId: string;
  locationId: string;
  trigger: HTMLElement;
};

/** A lista carrega a ficha só quando alguém abre uma linha. */
export function StockEditor({ back, children }: { back: string; children: ReactNode }) {
  const [sheet, setSheet] = useState<{ target: Target; data: SheetData } | null>(null);
  const active = useRef<Target | null>(null);
  const request = useRef(0);

  async function load(target: Target) {
    const sequence = ++request.current;
    try {
      const result = await loadMaterialSheet(target.materialId);
      if (active.current !== target || sequence !== request.current) return false;
      if ("error" in result) toast.error(result.error);
      else {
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

  async function onClick(event: MouseEvent<HTMLDivElement>) {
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
    if (!trigger || !row?.dataset.m) return;
    event.preventDefault();
    if (active.current) return;

    const target = { materialId: row.dataset.m, locationId: row.dataset.location ?? "", trigger };
    active.current = target;
    trigger.setAttribute("aria-busy", "true");
    try {
      if (!(await load(target))) active.current = null;
    } finally {
      trigger.removeAttribute("aria-busy");
    }
  }

  return (
    <>
      <div onClickCapture={onClick} className="contents">
        {children}
      </div>
      {sheet && (
        <MaterialSheet
          data={sheet.data}
          initialLocation={sheet.target.locationId}
          back={back}
          onClose={() => close(sheet.target)}
          onChanged={() => load(sheet.target)}
        />
      )}
    </>
  );
}
