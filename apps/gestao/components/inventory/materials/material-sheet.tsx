"use client";

import { useActionState, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { IconPencil } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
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

export type SheetView = "stock" | "edit" | "convert";

/**
 * Um só quadro para as três vistas, para nada pular ao trocar.
 * - Celular: folha que sobe de baixo, com a altura do conteúdo até 92% da tela (um material com um lote ocupa meia
 *   tela e as ações ficam perto do polegar); o X ganha alvo de 44px no toque.
 * - A partir de `sm`: largura fixa por vista (ficha 64rem, o bastante para a tabela de lotes com as ações sem rolar
 *   de lado; edição e conversão 44rem, a medida do formulário, sem faixa vazia ao lado) e topo
 *   ancorado (não centralizado), então crescer ou encolher (trocar de vista, de divisão, dar baixa) mexe só na borda
 *   de baixo. A altura vai de um mínimo (na ficha: um lote não vira tira) até o fim da janela, onde o corpo rola.
 * - O cabeçalho das colunas das tabelas fica preso logo abaixo do título ao rolar (`--sheet-head`, medido).
 */
/** Troca de vista: largura, altura e entrada do conteúdo no mesmo ritmo (desacelera no fim, sem quicar). */
const MORPH_MS = 320;
const MORPH_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

const motionQuery = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(motionQuery);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(motionQuery).matches,
    () => false,
  );
}

const SHEET_FRAME = cn(
  "top-auto bottom-0 left-0 max-h-[92dvh] w-full max-w-full min-w-0 translate-x-0 translate-y-0 rounded-t-2xl rounded-b-none pb-[env(safe-area-inset-bottom)]",
  "max-sm:data-open:zoom-in-100 max-sm:data-open:slide-in-from-bottom-8 max-sm:data-closed:zoom-out-100 max-sm:data-closed:slide-out-to-bottom-8",
  // Topo em max(1rem, 8dvh); a altura máxima desconta o topo e 1rem de respiro embaixo.
  "sm:top-[max(1rem,8dvh)] sm:bottom-auto sm:left-1/2 sm:-translate-x-1/2 sm:rounded-xl sm:pb-0",
  "sm:max-h-[calc(100dvh-max(1rem,8dvh)-1rem)]",
  "sm:max-w-none lg:max-w-none",
  "[&>[data-slot=dialog-close]]:pointer-coarse:size-11",
  "[&>[data-slot=dialog-body]]:flex-1 [&>[data-slot=dialog-body]]:grid-cols-1 [&>[data-slot=dialog-body]]:content-start",
  "[&_[data-slot=table-header]]:sticky [&_[data-slot=table-header]]:top-[calc(var(--sheet-head,1rem)-1rem)] [&_[data-slot=table-header]]:z-[5]",
);

/**
 * Ficha do material aberta da lista: lotes ou peças (filtráveis por divisão), edição do cadastro e conversão para
 * controle por peça, num só diálogo. Trocar de vista muda só o conteúdo e a largura; o foco vai para o título (ou para
 * o primeiro campo, na edição).
 */
export function MaterialSheet({
  data,
  initialLocation,
  initialView = "stock",
  back,
  onClose,
  onChanged,
}: {
  data: SheetData;
  initialLocation: string;
  initialView?: SheetView;
  back: string;
  onClose: () => void;
  onChanged: () => Promise<boolean>;
}) {
  const [view, setView] = useState<SheetView>(initialView);
  const [location, setLocation] = useState(initialLocation);
  const title = useRef<HTMLHeadingElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const shown = useRef(view);
  const [headHeight, setHeadHeight] = useState(0);
  useEffect(() => {
    const header = title.current?.closest<HTMLElement>("[data-slot=dialog-header]");
    if (!header) return;
    const observer = new ResizeObserver(() => setHeadHeight(header.offsetHeight));
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  // Troca de tamanho animada: a altura "auto" não transiciona, então a moldura recebe a altura medida do conteúdo
  // (mais o respiro do corpo) e anima largura e altura juntas; a primeira medida entra sem animação.
  const content = useRef<HTMLDivElement>(null);
  const [boxHeight, setBoxHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = content.current;
    const body = element?.parentElement;
    if (!element || !body) return;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(body);
      setBoxHeight(element.offsetHeight + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const reduced = useReducedMotion();
  useEffect(() => {
    // Na abertura o Dialog escolhe o foco; aqui só as trocas de vista.
    if (shown.current === view) return;
    shown.current = view;
    const field = view === "edit" ? editor.current?.querySelector<HTMLElement>("[data-autofocus]") : null;
    (field ?? title.current)?.focus({ preventScroll: true });
    if (reduced) return;
    // O conteúdo novo aparece enquanto a moldura muda de tamanho; a rolagem do corpo fica desligada nesse meio tempo
    // (sem barra piscando), direto no DOM para não renderizar de novo.
    const body = content.current?.parentElement;
    body?.style.setProperty("overflow-y", "hidden");
    const done = window.setTimeout(() => body?.style.removeProperty("overflow-y"), MORPH_MS + 40);
    content.current?.animate(
      [
        { opacity: 0, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: MORPH_MS, delay: 60, easing: MORPH_EASE, fill: "backwards" },
    );
    return () => {
      window.clearTimeout(done);
      body?.style.removeProperty("overflow-y");
    };
  }, [view, reduced]);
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
      open
      confirmDiscard={view !== "stock"}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className={cn(
          SHEET_FRAME,
          // a altura mínima é da ficha (um lote não vira tira); edição e conversão têm a altura do conteúdo
          view === "stock"
            ? "sm:min-h-[min(20rem,calc(100dvh-max(1rem,8dvh)-1rem))] sm:w-[min(64rem,calc(100%-2rem))]"
            : "sm:w-[min(44rem,calc(100%-2rem))]",
        )}
        style={
          {
            ...(headHeight && { "--sheet-head": `${headHeight}px` }),
            ...(boxHeight != null && { height: boxHeight }),
            ...(!reduced && { transition: `width ${MORPH_MS}ms ${MORPH_EASE}, height ${MORPH_MS}ms ${MORPH_EASE}` }),
          } as React.CSSProperties
        }
      >
        <div ref={content} className="grid min-w-0 content-start gap-4">
          <DialogHeader>
            <DialogTitle
              ref={title}
              tabIndex={-1}
              data-autofocus={view === "stock" ? "" : undefined}
              className="text-lg font-semibold outline-none"
            >
              {view === "edit"
                ? `Editar ${material.name}`
                : view === "convert"
                  ? "Converter para controle por peça"
                  : material.name}
            </DialogTitle>
            {view !== "stock" && (
              <DialogDescription>
                {view === "convert" ? material.name : TRACKING_LABELS[material.tracking]}
              </DialogDescription>
            )}
          </DialogHeader>
          {canWrite && !canReview && view !== "convert" && <ReviewNotice />}
          {view === "stock" && (
            <>
              {material.description && <p className="m-0 text-sm">{material.description}</p>}
              <dl className="m-0 flex flex-wrap gap-x-8 gap-y-2 text-sm">
                <Fact label="Total">
                  <span className="num font-semibold">
                    {material.quantity}{" "}
                    {material.tracking === "lot" ? "un." : material.quantity === 1 ? "peça" : "peças"}
                  </span>
                </Fact>
                <Fact label="Valor estimado">
                  {Number(material.estimated_value_cents) > 0 ? (
                    <span className="num font-semibold">{formatCents(Number(material.estimated_value_cents))}</span>
                  ) : (
                    <span className="text-muted-foreground">sem valor</span>
                  )}
                </Fact>
                <Fact label="Controle">{TRACKING_LABELS[material.tracking]}</Fact>
                {material.family_name && <Fact label="Família">{material.family_name}</Fact>}
                {material.minimum_quantity != null && (
                  <Fact label="Mínimo">
                    <span className="num">{material.minimum_quantity}</span>
                  </Fact>
                )}
                {!material.active && (
                  <Fact label="Situação">
                    <Badge variant="outline">Inativo</Badge>
                  </Fact>
                )}
              </dl>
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
                filtered={Boolean(selected)}
                canWrite={canWrite}
                canReview={canReview}
                onChanged={() => {
                  void onChanged();
                }}
              />
            </>
          )}
          {view !== "stock" && edit && (
            <div ref={editor} hidden={view !== "edit"} className="w-full">
              <MaterialForm
                {...edit}
                onCancel={() => setView("stock")}
                onSaved={changed}
                onConvert={material.tracking === "lot" && edit.hasStock ? () => setView("convert") : undefined}
              />
            </div>
          )}
          {view === "convert" && (
            <ConversionForm
              className="w-full"
              data={data}
              onBack={() => setView("edit")}
              onDone={changed}
              onRefresh={onChanged}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Um fato do resumo: rótulo pequeno em cima, valor embaixo. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="m-0">{children}</dd>
    </div>
  );
}

function ConversionForm({
  className,
  data,
  onBack,
  onDone,
  onRefresh,
}: {
  className?: string;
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
    <ActionForm action={action} result={state} className={cn("grid gap-4 text-sm", className)}>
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
