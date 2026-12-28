"use client";

import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { IconCheck } from "@tabler/icons-react";
import { toast } from "sonner";
import { ActionForm, useFieldError } from "@geas/ui/components/action-form";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import type { Option } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { correctMovement, refuseMovement, reviewMovements } from "@/app/(inventario)/inventario/movimentacoes/actions";
import { ActionDialog, type FormAction } from "@/components/shell/action-dialog";
import { correctedStock, type Correction, type ReviewItem } from "@/lib/inventory/review";
import { ConditionField, Field, LocationField, QuantityField } from "./materials/fields";

// Revisão das movimentações, em Movimentações e no histórico do material: cada linha se aceita, corrige ou recusa ali
// mesmo, num diálogo só para a tabela toda; em Movimentações, a seleção aceita várias de uma vez.

type Review = {
  ids: number[];
  selected: Set<number>;
  toggle: (id: number, on: boolean) => void;
  setAll: (on: boolean) => void;
  open: (mode: "correct" | "refuse", item: ReviewItem) => void;
};

/**
 * Toast direto no resultado (e não via useActionToast): depois de revisar, a lista muda e o componente desmonta
 * antes de o efeito rodar.
 */
const withToast =
  (action: FormAction): FormAction =>
  async (previous, formData) => {
    const result = await action(previous, formData);
    if (result.error && !result.field) toast.error(result.error);
    else if (result.success) (result.tone === "neutral" ? toast.info : toast.success)(result.success);
    return result;
  };

const ReviewContext = createContext<Review | null>(null);
const useReview = () => {
  const value = useContext(ReviewContext);
  if (!value) throw new Error("MovementReview ausente");
  return value;
};

/**
 * Envolve a tabela. `ids`: as movimentações por revisar que se podem selecionar. Use `key={ids.join(",")}` para zerar a
 * seleção quando a lista muda.
 */
export function MovementReview({
  ids = [],
  locations,
  children,
}: {
  ids?: number[];
  locations: Option[];
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [active, setActive] = useState<{ mode: "correct" | "refuse"; item: ReviewItem } | null>(null);
  const review: Review = {
    ids,
    selected,
    toggle: (id, on) =>
      setSelected((current) => {
        const next = new Set(current);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      }),
    setAll: (on) => setSelected(on ? new Set(ids) : new Set()),
    open: (mode, item) => setActive({ mode, item }),
  };
  const close = (open: boolean) => {
    if (!open) setActive(null);
  };
  return (
    <ReviewContext.Provider value={review}>
      {/* flex, e não a grade da página: num item de grade a barra não gruda */}
      <div className="flex min-w-0 flex-col gap-3">
        {children}
        {selected.size > 0 && <ReviewBar />}
      </div>
      {active?.mode === "refuse" && <RefuseDialog item={active.item} onOpenChange={close} />}
      {active?.mode === "correct" && active.item.correction && (
        <CorrectDialog
          item={active.item}
          correction={active.item.correction}
          locations={locations}
          onOpenChange={close}
        />
      )}
    </ReviewContext.Provider>
  );
}

/** Barra da seleção, presa ao pé da janela enquanto há linhas marcadas: nota opcional e aceitar. */
function ReviewBar() {
  const { selected, setAll } = useReview();
  const [result, formAction, pending] = useActionState(withToast(reviewMovements), {});
  const count = selected.size;
  return (
    <ActionForm
      action={formAction}
      result={result}
      data-sticky-footer
      className="sticky bottom-3 z-20 flex flex-wrap items-end gap-3 surface px-4 py-3 shadow-md"
    >
      {[...selected].map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      <div className="grid min-w-56 flex-1 gap-1.5">
        <Label htmlFor="review-notes">Nota da revisão (opcional)</Label>
        <Input id="review-notes" name="notes" maxLength={500} placeholder="Ex.: conferido com o chefe" />
      </div>
      <div className="flex flex-row-reverse flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          <IconCheck data-icon="inline-start" /> {pending ? "Salvando…" : `Aceitar (${count})`}
        </Button>
        <Button type="button" variant="outline" onClick={() => setAll(false)}>
          Limpar seleção
        </Button>
      </div>
    </ActionForm>
  );
}

/** Marca ou desmarca todas as que estão por revisar; com `label`, o texto aparece (lista do celular). */
export function ReviewCheckAll({ label }: { label?: string }) {
  const { ids, selected, setAll } = useReview();
  if (ids.length === 0) return null;
  const all = selected.size === ids.length;
  const box = (
    <Checkbox
      aria-label={label ? undefined : "Selecionar todas as movimentações para revisar"}
      checked={all}
      indeterminate={selected.size > 0 && !all}
      onCheckedChange={(on) => setAll(Boolean(on))}
    />
  );
  return label ? (
    <label className="flex items-center gap-3 border-b px-4 py-2.5 text-sm md:hidden">
      {box} {label}
    </label>
  ) : (
    box
  );
}

/** Caixa da linha (só nas que estão por revisar). */
export function ReviewCheck({ id, label }: { id: number; label: string }) {
  const { selected, toggle } = useReview();
  return (
    <Checkbox
      aria-label={`Selecionar para revisão: ${label}`}
      checked={selected.has(id)}
      onCheckedChange={(on) => toggle(id, Boolean(on))}
    />
  );
}

/**
 * Aceitar, corrigir e recusar uma movimentação. `canAnswer`: corrigir e recusar mexem no estoque. Sem um campo só a
 * acertar (edição, entrada de peça), "Corrigir" leva a `correctHref`; sem ele, não aparece.
 */
export function ReviewActions({
  item,
  canAnswer,
  correctHref,
}: {
  item: ReviewItem;
  canAnswer: boolean;
  correctHref?: string;
}) {
  const { open } = useReview();
  const [, accept, pending] = useActionState(withToast(reviewMovements), {});
  return (
    <div className="flex items-center gap-1.5">
      <form action={accept}>
        <input type="hidden" name="ids" value={item.id} />
        <Button type="submit" size="sm" variant="outline" disabled={pending} aria-label={`Aceitar: ${item.title}`}>
          {pending ? "Salvando…" : "Aceitar"}
        </Button>
      </form>
      {canAnswer &&
        (item.correction ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`Corrigir: ${item.title}`}
            onClick={() => open("correct", item)}
          >
            Corrigir
          </Button>
        ) : (
          correctHref && (
            <Link
              href={correctHref}
              className={buttonVariants({ size: "sm", variant: "outline" })}
              aria-label={`Corrigir: ${item.title}`}
            >
              Corrigir
            </Link>
          )
        ))}
      {canAnswer && item.refusal && (
        <Button
          type="button"
          size="sm"
          variant="destructive"
          aria-label={`Recusar: ${item.title}`}
          onClick={() => open("refuse", item)}
        >
          Recusar
        </Button>
      )}
    </div>
  );
}

/** O que foi registrado, no alto dos dois diálogos. */
function Registered({ item }: { item: ReviewItem }) {
  return (
    <>
      Registrado: {item.registered}.{item.notes && <span className="block">Observação: {item.notes}</span>}
    </>
  );
}

function ReasonField({ label, placeholder }: { label: string; placeholder: string }) {
  const { error } = useFieldError("reason");
  return (
    <Field id="movement-reason" label={label} name="reason" error={error} className="sm:col-span-2">
      <Textarea
        id="movement-reason"
        name="reason"
        rows={2}
        maxLength={400}
        placeholder={placeholder}
        required
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "movement-reason-error" : undefined}
      />
    </Field>
  );
}

function RefuseDialog({ item, onOpenChange }: { item: ReviewItem; onOpenChange: (open: boolean) => void }) {
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={`Recusar: ${item.title}`}
      description={<Registered item={item} />}
      action={refuseMovement}
      submitLabel="Recusar"
      destructive
      submitDisabled={item.refusal?.blocked}
      hidden={{ id: String(item.id) }}
    >
      <p className="m-0 text-sm sm:col-span-2">{item.refusal?.effect}</p>
      <ReasonField label="Por que está recusando?" placeholder="Ex.: esse material não saiu da sede" />
    </ActionDialog>
  );
}

function CorrectDialog({
  item,
  correction,
  locations,
  onOpenChange,
}: {
  item: ReviewItem;
  correction: Correction;
  locations: Option[];
  onOpenChange: (open: boolean) => void;
}) {
  const [quantity, setQuantity] = useState(correction.field === "quantity" ? String(correction.registered) : "");
  const right = correction.field === "quantity" && /^\d+$/.test(quantity) ? Number(quantity) : null;
  const stock = correction.field === "quantity" && right != null ? correctedStock(correction, right) : null;
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={`Corrigir: ${item.title}`}
      description={<Registered item={item} />}
      action={correctMovement}
      submitLabel="Corrigir"
      hidden={{ id: String(item.id) }}
      submitDisabled={
        correction.field === "quantity" && (right == null || right === correction.registered || stock! < 0)
      }
      footerStart={
        <Link href={`/inventario/materiais/${item.materialId}`} className={buttonVariants({ variant: "ghost" })}>
          Abrir o material
        </Link>
      }
    >
      {correction.field === "quantity" && (
        <>
          <Field id="movement-quantity" label={correction.label} name="quantity">
            <Input
              id="movement-quantity"
              name="quantity"
              type="number"
              inputMode="numeric"
              min={0}
              required
              className="num"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              aria-describedby="movement-effect"
            />
          </Field>
          <p
            id="movement-effect"
            role="status"
            className={`m-0 self-end pb-1.5 text-xs ${stock != null && stock < 0 ? "font-medium text-destructive" : "text-muted-foreground"}`}
          >
            {stock == null
              ? ""
              : stock < 0
                ? `O lote tem só ${correction.stock}: corrija no material.`
                : right === correction.registered
                  ? `O lote tem ${correction.stock} hoje.`
                  : `O lote passa de ${correction.stock} para ${stock}.`}
          </p>
        </>
      )}
      {correction.field === "location" && (
        <LocationField
          id="movement-location"
          label="Para onde foi"
          locations={locations.filter((option) => option.value !== correction.from)}
          defaultValue={correction.to}
        />
      )}
      {correction.field === "condition" && (
        <ConditionField id="movement-condition" label="Condição certa" defaultValue={correction.to ?? ""} />
      )}
      {correction.field !== "quantity" && correction.quantity != null && (
        <QuantityField
          id="movement-quantity"
          label="Quantas unidades"
          max={correction.quantity}
          defaultValue={correction.quantity}
        />
      )}
      <ReasonField label="O que estava errado?" placeholder="Ex.: contado de novo com o chefe" />
    </ActionDialog>
  );
}
