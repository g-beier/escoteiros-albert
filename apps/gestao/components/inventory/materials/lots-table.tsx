"use client";

import { EmptyState } from "@geas/ui/components/empty-state";
import { useState } from "react";
import { IconMinus, IconPencil, IconPlus, IconShoppingBag } from "@tabler/icons-react";
import { ConditionPill } from "@/components/inventory/condition-pill";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import type { Option } from "@geas/ui/components/option-controls";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { cn } from "@geas/ui/lib/utils";
import {
  adjustLot,
  setLotCondition,
  setLotSale,
  transferLot,
  updateLot,
} from "@/app/(inventario)/inventario/materiais/actions";
import { CONDITION_LABELS, EXPIRY_WARNING_DAYS, ORIGIN_LABELS, dateBR, daysUntil } from "@/lib/inventory/vocabulary";
import { formatCents } from "@/lib/format";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import {
  ConditionField,
  EntryFields,
  Field,
  LocationField,
  NotesField,
  QuantityField,
  SaleFields,
  VariantField,
} from "./fields";
import { AddLotDialog, WithdrawDialog, withdrawLabel } from "./withdraw";

import type { LotRow } from "@/lib/inventory/model";

export type { LotRow };

type Mode = "transfer" | "condition" | "adjust" | "writeOff" | "edit" | "sale";

/** Validade com destaque: vencida (vermelho) ou perto de vencer (amarelo). */
export function Expiry({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">—</span>;
  const days = daysUntil(date);
  const tone =
    days < 0 ? "text-destructive font-semibold" : days <= EXPIRY_WARNING_DAYS ? "text-caution font-semibold" : "";
  return (
    <span className={cn("num", tone)} title={days < 0 ? "Vencido" : `Vence em ${days} dias`}>
      {dateBR(date)}
      {days < 0 && " (vencido)"}
    </span>
  );
}

export function AddLotButton({
  materialId,
  locations,
  canSell = false,
  locationId,
}: {
  materialId: string;
  locations: Option[];
  canSell?: boolean;
  locationId?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <IconPlus data-icon="inline-start" /> Adicionar lote
      </Button>
      {open && (
        <AddLotDialog
          materialId={materialId}
          locations={locations}
          canSell={canSell}
          locationId={locationId}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}

/**
 * Lotes do material. A ação principal de cada lote é a saída (Consumir / Dar baixa); o resto fica no menu, com
 * "Corrigir contagem" por último: só para registro errado. Se a contagem corrigida for menor, o diálogo sugere a baixa.
 */
export function LotsTable({
  materialId,
  materialName,
  consumable,
  lots,
  locations,
  canEdit,
  canSell = false,
  showLocation = true,
}: {
  materialId: string;
  materialName: string;
  consumable: boolean;
  lots: LotRow[];
  locations: Option[];
  canEdit: boolean;
  /** Põe lotes à venda na Lojinha (021); vale também para quem não movimenta. */
  canSell?: boolean;
  /**
   * Sem o caminho da divisão quando a lista já é de uma divisão só (ficha filtrada): a 1ª coluna vira "Variação" (com a
   * marca da Lojinha) e some se nenhum lote tem variação nem está à venda.
   */
  showLocation?: boolean;
}) {
  const [active, setActive] = useState<{ mode: Mode; lot: LotRow; quantity?: number } | null>(null);
  const firstColumn = showLocation || lots.some((row) => row.variant || row.for_sale);
  const close = (open: boolean) => {
    if (!open) setActive(null);
  };
  const lot = active?.lot;
  const hasActions = canEdit || canSell;
  const hidden: Record<string, string> = lot ? { materialId, lotId: lot.id } : {};
  /** Ações do lote: no ⋯ e no clique direito da linha (a principal, Consumir/Dar baixa, fica à vista). */
  const lotActions = (row: LotRow): RowActionGroups =>
    hasActions
      ? [
          [
            canEdit && { label: "Transferir", onSelect: () => setActive({ mode: "transfer", lot: row }) },
            canEdit && { label: "Mudar condição", onSelect: () => setActive({ mode: "condition", lot: row }) },
            canEdit && { label: "Editar dados de entrada", onSelect: () => setActive({ mode: "edit", lot: row }) },
            canSell && {
              label: row.for_sale ? "Lojinha: preço ou tirar da venda…" : "Pôr à venda na Lojinha…",
              onSelect: () => setActive({ mode: "sale", lot: row }),
            },
            canEdit &&
              consumable && {
                label: "Dar baixa (perda, descarte…)",
                onSelect: () => setActive({ mode: "writeOff", lot: row }),
              },
          ],
          [canEdit && { label: "Corrigir contagem…", onSelect: () => setActive({ mode: "adjust", lot: row }) }],
        ]
      : [];

  if (lots.length === 0) return <EmptyState title="Nenhum lote com unidades." />;
  // Colunas vazias em todos os lotes saem: o espaço vai para o que tem dado e nada quebra à toa.
  const notesOf = (row: LotRow) =>
    [row.notes, row.supplier, row.invoice && `NF ${row.invoice}`].filter(Boolean).join(" · ");
  const show = {
    value: lots.some((row) => row.unit_value_cents != null),
    expiry: lots.some((row) => row.expires_on),
    origin: lots.some((row) => row.origin !== "nao_informada" || row.acquired_on),
    notes: lots.some((row) => notesOf(row)),
  };
  // Sem coluna de texto (só números e condição), uma coluna vazia fica com a sobra: senão a tabela espalha as colunas
  // pela largura toda e a quantidade vai parar longe da condição.
  const filler = !firstColumn && !show.notes;
  const lotName = (row: LotRow) => `${row.path}${row.variant ? ` (${row.variant})` : ""}`;
  const saleMark = (row: LotRow) =>
    row.for_sale && (
      <span className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-primary">
        <IconShoppingBag className="size-3.5" aria-hidden /> À venda ·{" "}
        {row.sale_price_cents != null ? <span className="num">{formatCents(row.sale_price_cents)}</span> : "sem preço"}
      </span>
    );
  const withdrawButton = (row: LotRow) => (
    <Button
      size="sm"
      variant="outline"
      onClick={() => setActive({ mode: "writeOff", lot: row })}
      aria-label={`${withdrawLabel(consumable)} do lote em ${lotName(row)}`}
    >
      <IconMinus data-icon="inline-start" /> {withdrawLabel(consumable)}
    </Button>
  );
  return (
    <>
      {/* Celular: lista empilhada, com a ação à vista; a tabela só a partir de `sm`. */}
      <ul className="m-0 list-none divide-y p-0 sm:hidden" aria-label="Lotes do material">
        {lots.map((row) => (
          <li key={row.id} className="flex items-start gap-3 px-4 py-3">
            <div className="grid min-w-0 flex-1 gap-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {row.variant && <span className="text-sm font-medium">{row.variant}</span>}
                <span className="num text-sm font-semibold">{row.quantity} un.</span>
                <ConditionPill condition={row.condition} />
              </div>
              <p className="m-0 text-xs text-muted-foreground">
                {[
                  showLocation && row.path,
                  row.unit_value_cents != null && `${formatCents(row.unit_value_cents)} cada`,
                  row.expires_on && `vence ${dateBR(row.expires_on)}`,
                  notesOf(row),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {saleMark(row)}
            </div>
            {hasActions && (
              <span className="flex shrink-0 items-center gap-1">
                {canEdit && withdrawButton(row)}
                <RowActionsButton groups={lotActions(row)} label={`Mais ações do lote em ${lotName(row)}`} />
              </span>
            )}
          </li>
        ))}
      </ul>
      <Table containerClassName="max-sm:hidden sm:overflow-visible">
        <TableCaption className="sr-only">Lotes do material</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {firstColumn && (
              <TableHead className={cn(showLocation && "min-w-44")}>{showLocation ? "Divisão" : "Variação"}</TableHead>
            )}
            <TableHead className={cn("w-24 text-right")}>Quantidade</TableHead>
            <TableHead className={cn("w-32")}>Condição</TableHead>
            {show.value && <TableHead className={cn("w-28 text-right")}>Valor unit.</TableHead>}
            {show.expiry && <TableHead className={cn("w-32")}>Validade</TableHead>}
            {show.origin && <TableHead className={cn("w-32")}>Origem</TableHead>}
            {show.notes && <TableHead>Observação</TableHead>}
            {filler && <TableHead aria-hidden />}
            {hasActions && (
              <TableHead className={cn("w-44")}>
                <span className="sr-only">Ações</span>
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {lots.map((row) => {
            const actions = lotActions(row);
            return (
              <RowContextMenu key={row.id} groups={actions} render={<TableRow />}>
                {firstColumn && (
                  <TableCell className={cn(showLocation ? "whitespace-normal" : "whitespace-nowrap")}>
                    {showLocation ? row.path : (row.variant ?? <span className="text-muted-foreground">—</span>)}
                    {showLocation && row.variant && (
                      <span className="block text-xs text-muted-foreground">Variação: {row.variant}</span>
                    )}
                    {saleMark(row)}
                  </TableCell>
                )}
                <TableCell className={cn("text-right num font-semibold")}>{row.quantity}</TableCell>
                <TableCell>
                  <ConditionPill condition={row.condition} />
                </TableCell>
                {show.value && (
                  <TableCell className={cn("text-right num")}>
                    {row.unit_value_cents != null ? (
                      formatCents(row.unit_value_cents)
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                )}
                {show.expiry && (
                  <TableCell>
                    <Expiry date={row.expires_on} />
                  </TableCell>
                )}
                {show.origin && (
                  <TableCell>
                    {ORIGIN_LABELS[row.origin]}
                    {row.acquired_on && (
                      <span className="block num text-xs text-muted-foreground">{dateBR(row.acquired_on)}</span>
                    )}
                  </TableCell>
                )}
                {show.notes && (
                  <TableCell className={cn("[text-wrap:pretty] whitespace-pre-line text-muted-foreground")}>
                    {notesOf(row) || "—"}
                  </TableCell>
                )}
                {filler && <TableCell aria-hidden />}
                {hasActions && (
                  <TableCell>
                    <span className="flex items-center justify-end gap-1">
                      {canEdit && withdrawButton(row)}
                      {canEdit && (
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Editar lote"
                          onClick={() => setActive({ mode: "edit", lot: row })}
                          aria-label={`Editar lote em ${lotName(row)}`}
                        >
                          <IconPencil aria-hidden />
                        </Button>
                      )}
                      <RowActionsButton groups={actions} label={`Mais ações do lote em ${lotName(row)}`} />
                    </span>
                  </TableCell>
                )}
              </RowContextMenu>
            );
          })}
        </TableBody>
      </Table>

      {lot && active.mode === "transfer" && (
        <ActionDialog
          open
          onOpenChange={close}
          title="Transferir lote"
          action={transferLot}
          submitLabel="Transferir"
          hidden={hidden}
          description={`De ${lot.path}. No destino, soma num lote igual (mesma condição, validade e variação) ou vira um lote novo.`}
        >
          <LocationField
            id="lot-transfer-location"
            label="Para a divisão"
            locations={locations.filter((option) => option.value !== lot.location_id)}
          />
          <QuantityField id="lot-transfer-quantity" max={lot.quantity} defaultValue={lot.quantity} />
          <NotesField id="lot-transfer-notes" />
        </ActionDialog>
      )}

      {lot && active.mode === "condition" && (
        <ActionDialog
          open
          onOpenChange={close}
          title="Mudar condição"
          action={setLotCondition}
          submitLabel="Registrar"
          hidden={hidden}
          description={`Lote em ${lot.path}${lot.condition ? `, hoje ${CONDITION_LABELS[lot.condition].toLowerCase()}` : ""}. Soma num lote igual na nova condição, se houver; mudar só parte das unidades separa um lote.`}
        >
          <ConditionField id="lot-condition" label="Nova condição" />
          <QuantityField id="lot-condition-quantity" max={lot.quantity} defaultValue={lot.quantity} />
          <NotesField id="lot-condition-notes" />
        </ActionDialog>
      )}

      {lot && active.mode === "adjust" && (
        <ActionDialog
          open
          onOpenChange={close}
          title="Corrigir contagem"
          action={adjustLot}
          submitLabel="Corrigir"
          hidden={hidden}
          description={
            <>
              Lote em {lot.path}, registrado com <span className="num">{lot.quantity}</span>. Só para quando o registro
              estava errado. Se unidades <strong>saíram</strong> (uso, perda, descarte), registre como{" "}
              {withdrawLabel(consumable).toLowerCase()}: o motivo fica no histórico.
            </>
          }
        >
          <AdjustFields
            current={lot.quantity}
            consumable={consumable}
            onWithdraw={(quantity) => setActive({ mode: "writeOff", lot, quantity })}
          />
        </ActionDialog>
      )}

      {lot && active.mode === "writeOff" && (
        <WithdrawDialog
          materialId={materialId}
          materialName={materialName}
          consumable={consumable}
          lots={[lot]}
          defaultQuantity={active.quantity ?? 1}
          onOpenChange={close}
        />
      )}

      {lot && active.mode === "sale" && (
        <ActionDialog
          open
          onOpenChange={close}
          title="Lojinha"
          action={setLotSale}
          submitLabel="Salvar"
          hidden={hidden}
          description={`Lote em ${lot.path}${lot.variant ? ` (${lot.variant})` : ""}. Só parte das unidades? Informe a quantidade: elas viram um lote separado (ou somam num lote igual).`}
        >
          <SaleFields prefix="lot-sale" forSale={lot.for_sale} priceCents={lot.sale_price_cents} />
          <QuantityField id="lot-sale-quantity" max={lot.quantity} defaultValue={lot.quantity} />
        </ActionDialog>
      )}

      {lot && active.mode === "edit" && (
        <ActionDialog
          open
          onOpenChange={close}
          title="Editar dados de entrada"
          action={updateLot}
          submitLabel="Salvar"
          hidden={hidden}
          description={`Lote em ${lot.path}.`}
        >
          <Field id="lot-edit-expires" label="Validade">
            <Input
              id="lot-edit-expires"
              name="expiresOn"
              type="date"
              defaultValue={lot.expires_on ?? ""}
              className="num"
            />
          </Field>
          <VariantField id="lot-edit-variant" defaultValue={lot.variant ?? ""} />
          <EntryFields prefix="lot-edit" defaults={lot} />
        </ActionDialog>
      )}
    </>
  );
}

/** Contagem corrigida; quando é menor que a registrada, oferece trocar para a baixa da diferença. */
function AdjustFields({
  current,
  consumable,
  onWithdraw,
}: {
  current: number;
  consumable: boolean;
  onWithdraw: (quantity: number) => void;
}) {
  const [value, setValue] = useState(String(current));
  const missing = current - (Number(value) || 0);
  return (
    <>
      <Field id="lot-adjust-quantity" label="Quantidade contada">
        <Input
          id="lot-adjust-quantity"
          name="quantity"
          type="number"
          inputMode="numeric"
          min={0}
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="num"
        />
      </Field>
      {missing > 0 && value !== "" && (
        <div role="note" className="grid gap-2 surface px-3 py-2 text-xs sm:col-span-2">
          <span>
            Faltam <strong className="num">{missing}</strong>. Se foram usadas, perdidas ou descartadas, não é correção:
            é {withdrawLabel(consumable).toLowerCase()}.
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="justify-self-start"
            onClick={() => onWithdraw(missing)}
          >
            <IconMinus data-icon="inline-start" /> Registrar {missing} como {consumable ? "consumo" : "baixa"}
          </Button>
        </div>
      )}
      <NotesField id="lot-adjust-notes" label="Por que o registro estava errado?" required />
    </>
  );
}
