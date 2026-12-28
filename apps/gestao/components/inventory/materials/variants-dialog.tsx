"use client";

import { useContext, useEffect, useState, useTransition, type DragEvent } from "react";
import { IconShoppingBag } from "@tabler/icons-react";
import { toast } from "sonner";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Label } from "@geas/ui/components/label";
import { MoneyInput } from "@geas/ui/components/money-input";
import { announce, DragHandle, DROP_CLASS, type MoveKey } from "@geas/ui/components/tree-drag";
import { centsToInput } from "@/lib/format";
import { cn } from "@geas/ui/lib/utils";
import { loadVariants, saveVariants } from "@/app/(inventario)/inventario/materiais/actions";
import { ActionSuccessContext } from "@/components/shell/action-dialog";
import { variantLabel, variantOrder, variantSave, type VariantDraft } from "@/lib/inventory/variants";

type Drop = { key: string; place: "before" | "after" };

const keyOf = (variant: string | null) => variant ?? "";

/** Move a linha `key` para antes/depois de `target`; "Sem variação" fica sempre primeiro. */
function moveRow(rows: VariantDraft[], key: string, target: string, place: Drop["place"]) {
  if (key === target || key === "") return rows;
  const moving = rows.find((row) => keyOf(row.variant) === key);
  if (!moving) return rows;
  const rest = rows.filter((row) => keyOf(row.variant) !== key);
  let index = rest.findIndex((row) => keyOf(row.variant) === target);
  if (index < 0) return rows;
  if (place === "after") index += 1;
  if (rest[0]?.variant === null) index = Math.max(1, index);
  return [...rest.slice(0, index), moving, ...rest.slice(index)];
}

/**
 * Lojinha do material: uma linha por variação para pôr na ordem (P, M, G…), à venda e com preço; "Mesmo
 * preço para todas" preenche as linhas com saldo. Salvar grava tudo de uma vez (inventory_save_variants); só as
 * linhas mexidas mudam a venda, em todos os lotes com saldo daquela variação. A ordem é de quem configura o Inventário
 * (`canOrder`); a venda, de quem define preços (`canSell`).
 */
export function VariantsButton({
  materialId,
  materialName,
  canOrder,
  canSell,
}: {
  materialId: string;
  materialName: string;
  canOrder: boolean;
  canSell: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        <IconShoppingBag data-icon="inline-start" /> Lojinha…
      </Button>
      {open && (
        <VariantsDialog
          materialId={materialId}
          materialName={materialName}
          canOrder={canOrder}
          canSell={canSell}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}

function VariantsDialog({
  materialId,
  materialName,
  canOrder,
  canSell,
  onOpenChange,
}: {
  materialId: string;
  materialName: string;
  canOrder: boolean;
  canSell: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const onSaved = useContext(ActionSuccessContext);
  const [rows, setRows] = useState<VariantDraft[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [all, setAll] = useState<{ text: string; cents: number | null }>({ text: "", cents: null });
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [saving, startSaving] = useTransition();

  // As linhas vêm frescas do servidor a cada abertura (a ficha da lista não traz as posições).
  useEffect(() => {
    let alive = true;
    loadVariants(materialId).then(
      (result) => {
        if (!alive) return;
        if ("error" in result) setLoadError(result.error);
        else setRows(result.rows.map((row) => ({ ...row, dirty: false })));
      },
      () => alive && setLoadError("Não foi possível carregar as variações. Tente de novo."),
    );
    return () => {
      alive = false;
    };
  }, [materialId]);

  const update = (variant: string | null, change: Partial<VariantDraft>) =>
    setRows(
      (current) =>
        current && current.map((row) => (row.variant === variant ? { ...row, ...change, dirty: true } : row)),
    );

  const applyAll = () => {
    if (all.cents === null) return;
    setRows(
      (current) =>
        current &&
        current.map((row) =>
          row.quantity > 0 ? { ...row, sale: "sim", priceCents: all.cents, mixedPrice: false, dirty: true } : row,
        ),
    );
  };

  const end = () => {
    setDragKey(null);
    setDrop(null);
  };
  const rowProps = (key: string) => ({
    onDragOver: (event: DragEvent<HTMLLIElement>) => {
      if (dragKey === null || dragKey === key) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const rect = event.currentTarget.getBoundingClientRect();
      const place = key === "" || event.clientY - rect.top >= rect.height / 2 ? "after" : "before";
      if (drop?.key !== key || drop.place !== place) setDrop({ key, place });
    },
    onDrop: (event: DragEvent<HTMLLIElement>) => {
      event.preventDefault();
      if (dragKey !== null && drop?.key === key)
        setRows((current) => current && moveRow(current, dragKey, key, drop.place));
      end();
    },
  });
  const keyMove = (key: string, move: MoveKey) => {
    if (!rows || (move !== "up" && move !== "down")) return;
    const index = rows.findIndex((row) => keyOf(row.variant) === key);
    const target = rows[move === "up" ? index - 1 : index + 1];
    if (!target || target.variant === null) return;
    setRows(moveRow(rows, key, keyOf(target.variant), move === "up" ? "before" : "after"));
    announce(`${key}: posição ${move === "up" ? index : index + 2} de ${rows.length}.`);
  };

  const submit = () => {
    if (!rows) return;
    const plan = variantSave(rows);
    if ("error" in plan) {
      toast.error(plan.error);
      return;
    }
    startSaving(async () => {
      const result = await saveVariants(materialId, plan.items);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.success ?? "Lojinha salva.");
      onOpenChange(false);
      onSaved?.();
    });
  };

  const named = rows ? variantOrder(rows).length : 0;
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(44rem,calc(100%-2rem))]">
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>Lojinha: {materialName}</DialogTitle>
            <DialogDescription>
              {canOrder &&
                "Arraste as variações pela alça para pô-las na ordem (P, M, G…): vale para os lotes delas em todas as divisões e nos itens vendidos do Financeiro. "}
              {canSell && "O preço vale para todos os lotes com saldo da variação."}
            </DialogDescription>
          </DialogHeader>
          {loadError ? (
            <p className="m-0 text-sm text-destructive">{loadError}</p>
          ) : !rows ? (
            <p className="m-0 text-sm text-muted-foreground">Carregando…</p>
          ) : (
            <>
              {canSell && (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="grid gap-1.5">
                    <Label htmlFor="variants-all-price">Mesmo preço para todas</Label>
                    <MoneyInput
                      id="variants-all-price"
                      groupClassName="w-40"
                      value={all.text}
                      onValueChange={(text, cents) => setAll({ text, cents })}
                    />
                  </div>
                  <Button type="button" variant="outline" disabled={all.cents === null || saving} onClick={applyAll}>
                    Aplicar a todas
                  </Button>
                </div>
              )}
              {/* Lista em grade (não tabela): 4 colunas a partir de sm; no celular, nome e estoque em cima, venda e preço
                  embaixo. Cada linha recebe o arrastar como as linhas de tabela dos outros editores de ordem. */}
              <div className="max-h-[50dvh] overflow-y-auto rounded-md border">
                <div
                  aria-hidden
                  className="sticky top-0 z-10 hidden grid-cols-[minmax(0,1fr)_5rem_4.5rem_9rem] items-center gap-3 border-b bg-muted px-3 py-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase sm:grid"
                >
                  <span>Variação</span>
                  <span className="text-right">Estoque</span>
                  <span className="text-center">À venda</span>
                  <span>Preço</span>
                </div>
                <ul aria-label={`Variações de ${materialName}, na ordem escolhida`} className="m-0 list-none p-0">
                  {rows.map((row) => {
                    const key = keyOf(row.variant);
                    const label = variantLabel(row.variant);
                    const place = drop?.key === key ? drop.place : null;
                    const soldOut = row.quantity <= 0;
                    const id = `variant-${key || "sem"}`;
                    return (
                      <li
                        key={key}
                        {...rowProps(key)}
                        className={cn(
                          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b px-3 py-2 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_5rem_4.5rem_9rem]",
                          dragKey === key && "opacity-40",
                          place && DROP_CLASS[place],
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          {!canOrder ? null : row.variant !== null ? (
                            <DragHandle
                              id={key}
                              label={label}
                              disabled={saving || named < 2}
                              onDragStart={() => setDragKey(key)}
                              onDragEnd={end}
                              onKeyMove={(move) => keyMove(key, move)}
                            />
                          ) : (
                            <span className="inline-block w-6 shrink-0" aria-hidden />
                          )}
                          <span
                            className={cn(
                              "min-w-0 truncate font-medium",
                              row.variant === null && "text-muted-foreground",
                            )}
                            title={label}
                          >
                            {label}
                          </span>
                        </div>
                        <span className="text-right num">
                          {soldOut ? (
                            <span className="text-muted-foreground">esgotada</span>
                          ) : (
                            <>
                              {row.quantity}
                              <span className="text-muted-foreground sm:hidden"> un.</span>
                            </>
                          )}
                        </span>
                        <label
                          htmlFor={`${id}-sale`}
                          className="flex items-center gap-2 pl-7 sm:justify-center sm:pl-0"
                        >
                          <Checkbox
                            id={`${id}-sale`}
                            aria-label={`${label} à venda`}
                            disabled={!canSell || soldOut || saving}
                            checked={row.sale === "sim"}
                            indeterminate={row.sale === "misto"}
                            onCheckedChange={(value) => update(row.variant, { sale: value === true ? "sim" : "nao" })}
                          />
                          <span className="sm:sr-only">À venda</span>
                        </label>
                        <MoneyInput
                          id={`${id}-price`}
                          aria-label={`Preço de ${label}`}
                          groupClassName="w-36 justify-self-end sm:w-full"
                          className="min-w-0"
                          disabled={!canSell || soldOut || saving || row.sale !== "sim"}
                          placeholder={row.mixedPrice ? "vários" : "0,00"}
                          value={row.priceCents !== null ? centsToInput(row.priceCents) : ""}
                          onValueChange={(_, cents) => update(row.variant, { priceCents: cents, mixedPrice: false })}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
              {rows.some((row) => row.sale === "misto") && (
                <p className="m-0 text-xs text-muted-foreground">
                  Traço = só parte dos lotes da variação está à venda; marcar ou desmarcar vale para todos.
                </p>
              )}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!rows || saving}>
              {saving ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
