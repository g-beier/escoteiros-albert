"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { IconPencil } from "@tabler/icons-react";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@geas/ui/components/dialog";
import { Link } from "@geas/ui/components/link";
import { ActionForm } from "@geas/ui/components/action-form";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { cn } from "@geas/ui/lib/utils";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { convertMaterialToUnits, type loadMaterialSheet } from "@/app/(inventario)/inventario/materiais/actions";
import { formatCents } from "@/lib/format";
import { withBack } from "@/lib/inventory/material-list";
import { TRACKING_LABELS } from "@/lib/inventory/vocabulary";
import { MaterialForm } from "./material-form";
import { MaterialStock } from "./material-stock";
import { ReviewNotice } from "./review-notice";

export type SheetData = Exclude<Awaited<ReturnType<typeof loadMaterialSheet>>, { error: string }>;

export function MaterialSheet({
  data,
  initialLocation,
  back,
  onClose,
  onChanged,
}: {
  data: SheetData;
  initialLocation: string;
  back: string;
  onClose: () => void;
  onChanged: () => Promise<boolean>;
}) {
  const [view, setView] = useState<"stock" | "edit" | "convert">("stock");
  const [location, setLocation] = useState(initialLocation);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (view === "convert") title.current?.focus();
  }, [view]);
  const { material, edit, canWrite, canReview, nextTag, locations } = data;
  const { lots, units } = data;
  const divisionOptions = new Map(locations.map(({ value, label }) => [value, label]));
  for (const row of [...lots, ...units]) divisionOptions.set(row.location_id, row.path);
  const selected = divisionOptions.has(location) ? location : "";
  const shownLots = selected ? lots.filter((row) => row.location_id === selected) : lots;
  const shownUnits = selected ? units.filter((row) => row.location_id === selected) : units;
  const locationChoices = [
    { value: "todas", label: "Todas as divisões" },
    ...Array.from(divisionOptions, ([value, label]) => ({ value, label })),
  ];

  async function changed(message: string) {
    toast.success(message);
    if (await onChanged()) setView("stock");
  }

  return (
    <Dialog
      key={view === "stock" ? "stock" : "edit"}
      open
      confirmDiscard={view !== "stock"}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className={cn(
          "[&>[data-slot=dialog-body]]:grid-cols-1",
          view === "stock"
            ? "h-dvh max-h-dvh w-full max-w-full rounded-none sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] sm:max-w-6xl sm:rounded-xl lg:max-w-6xl"
            : "w-[min(38rem,calc(100%-2rem))]",
        )}
      >
        <DialogHeader>
          <DialogTitle ref={title} tabIndex={-1} className="text-base font-semibold">
            {view === "edit"
              ? `Editar ${material.name}`
              : view === "convert"
                ? "Converter para controle por peça"
                : material.name}
          </DialogTitle>
          <DialogDescription>
            {view === "convert" ? material.name : TRACKING_LABELS[material.tracking]}
          </DialogDescription>
        </DialogHeader>
        {canWrite && !canReview && <ReviewNotice />}
        {view === "stock" && (
          <>
            {material.description && <p className="m-0 text-sm">{material.description}</p>}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span>
                {material.quantity} {material.tracking === "lot" ? "un." : material.quantity === 1 ? "peça" : "peças"}{" "}
                no total
              </span>
              <span className="num">{formatCents(Number(material.estimated_value_cents))}</span>
              {material.family_name && <span>{material.family_name}</span>}
              {material.minimum_quantity != null && <span>Mínimo: {material.minimum_quantity}</span>}
              {!material.active && <span>Inativo</span>}
            </div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div className="grid gap-1">
                <label htmlFor="material-sheet-location" className="text-xs font-medium">
                  Divisão
                </label>
                <OptionSelect
                  id="material-sheet-location"
                  options={locationChoices}
                  value={selected || "todas"}
                  onValueChange={(value) => setLocation(value === "todas" ? "" : value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {edit && (
                  <Button variant="outline" onClick={() => setView("edit")}>
                    <IconPencil data-icon="inline-start" /> Editar cadastro
                  </Button>
                )}
                <Link
                  href={`${withBack(`/inventario/materiais/${material.id}`, back)}#historico`}
                  className={buttonVariants({ variant: "ghost" })}
                >
                  Ver histórico
                </Link>
              </div>
            </div>
            <MaterialStock
              material={material}
              lots={shownLots}
              units={shownUnits}
              locations={locations}
              nextTag={nextTag}
              locationId={locations.some((option) => option.value === selected) ? selected : undefined}
              canWrite={canWrite}
              canReview={canReview}
              onChanged={() => {
                void onChanged();
              }}
            />
          </>
        )}
        {view !== "stock" && edit && (
          <div hidden={view !== "edit"}>
            <MaterialForm
              {...edit}
              onCancel={() => setView("stock")}
              onSaved={changed}
              onConvert={material.tracking === "lot" && edit.hasStock ? () => setView("convert") : undefined}
            />
          </div>
        )}
        {view === "convert" && (
          <ConversionForm data={data} onBack={() => setView("edit")} onDone={changed} onRefresh={onChanged} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ConversionForm({
  data,
  onBack,
  onDone,
  onRefresh,
}: {
  data: SheetData;
  onBack: () => void;
  onDone: (message: string) => Promise<void>;
  onRefresh: () => Promise<boolean>;
}) {
  const [state, action, pending] = useActionState(async (previous: ActionResult, form: FormData) => {
    const result = await convertMaterialToUnits(previous, form);
    if (result.success) {
      await onDone(result.success);
      return {};
    }
    await onRefresh();
    return result;
  }, {});
  const totals = new Map<string, { path: string; qty: number }>();
  let count = 0;
  for (const row of data.lots) {
    totals.set(row.location_id, { path: row.path, qty: (totals.get(row.location_id)?.qty ?? 0) + row.quantity });
    count += row.quantity;
  }

  return (
    <ActionForm action={action} result={state} className="grid gap-4 text-sm">
      <input type="hidden" name="materialId" value={data.material.id} />
      {data.lots.map((row) => (
        <input key={row.id} type="hidden" name="lot" value={`${row.id}|${row.location_id}|${row.quantity}`} />
      ))}
      <p className="m-0">
        {count === 0
          ? "O saldo está zerado. As próximas entradas serão registradas por peça."
          : `${count} ${count === 1 ? "peça sem etiqueta será criada" : "peças sem etiqueta serão criadas"} com a divisão, a condição e o valor de cada lote.`}
      </p>
      {count > 0 && (
        <ul className="m-0 list-none divide-y rounded-lg border p-0">
          {Array.from(totals, ([id, row]) => (
            <li key={id} className="flex justify-between gap-2 px-3 py-2">
              <span>{row.path}</span>
              <span className="num">{row.qty}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="m-0 text-muted-foreground">
        O histórico dos lotes será preservado.
        {data.material.consumable && " O material deixará de ser consumível."}
        {data.lots.some((row) => row.for_sale) && " O saldo também sairá da Lojinha."}
        {data.lots.some((row) => row.expires_on) && " As validades ficarão nos registros dos lotes."}
      </p>
      {state.error && (
        <p role="alert" className="m-0 text-destructive">
          {state.error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending || data.material.tracking !== "lot"}>
          {pending ? "Convertendo…" : "Confirmar conversão"}
        </Button>
      </div>
    </ActionForm>
  );
}
