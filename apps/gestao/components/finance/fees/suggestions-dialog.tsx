"use client";

import { useMemo, useState } from "react";
import { Button } from "@geas/ui/components/button";
import { Checkbox } from "@geas/ui/components/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@geas/ui/components/dialog";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { FeeMark } from "@/components/finance/fees/fee-cell";
import {
  FEE_MONTH_LABELS,
  groupFeeSuggestions,
  type FeeSplit,
  type FeeSuggestion,
  type FeeSuggestionGroup,
} from "@/lib/finance/fees";
import { dateBR, formatCents } from "@/lib/format";

/**
 * Revisar sugestões antes de gravar: um item por pagamento (rateio na rubrica de mensalidade com associado), com os
 * meses que ele marca. Todos começam marcados; confirma só os marcados. Desfazer fica no aviso depois de confirmar.
 */
export function FeeSuggestionsDialog({
  open,
  onOpenChange,
  suggestions,
  splitsByAssociate,
  names,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestions: FeeSuggestion[];
  splitsByAssociate: Record<string, FeeSplit[]>;
  /** Nome do associado por id. */
  names: Map<string, string>;
  pending: boolean;
  onConfirm: (items: FeeSuggestion[]) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} confirmDiscard={false}>
      <DialogContent className="sm:max-w-2xl">
        {open && (
          <SuggestionsForm
            suggestions={suggestions}
            splitsByAssociate={splitsByAssociate}
            names={names}
            pending={pending}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SuggestionsForm({
  suggestions,
  splitsByAssociate,
  names,
  pending,
  onConfirm,
}: {
  suggestions: FeeSuggestion[];
  splitsByAssociate: Record<string, FeeSplit[]>;
  names: Map<string, string>;
  pending: boolean;
  onConfirm: (items: FeeSuggestion[]) => void;
}) {
  const groups = useMemo(() => groupFeeSuggestions(suggestions, splitsByAssociate), [suggestions, splitsByAssociate]);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const chosen = groups.filter((g) => !skipped.has(g.split.splitId));
  const months = chosen.reduce((sum, g) => sum + g.months.length, 0);
  const all = skipped.size === 0;
  const toggle = (splitId: string, on: boolean) =>
    setSkipped((current) => {
      const next = new Set(current);
      if (on) next.delete(splitId);
      else next.add(splitId);
      return next;
    });

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (months > 0) onConfirm(chosen.flatMap((g) => g.months));
      }}
    >
      <DialogHeader>
        <DialogTitle>Revisar sugestões</DialogTitle>
        <DialogDescription>
          Pagamentos lançados na rubrica de mensalidade com o associado e ainda sem mês marcado. Confira os meses que
          cada um vai marcar; desmarque o que não estiver certo e ajuste depois na caixinha.
        </DialogDescription>
      </DialogHeader>

      <div className="grid max-h-[60dvh] overflow-y-auto rounded-md border">
        <div className="flex items-center gap-2 border-b bg-muted/50 px-3 py-1.5">
          <Checkbox
            id="fee-suggestions-all"
            checked={all}
            indeterminate={!all && skipped.size < groups.length}
            onCheckedChange={(on) => setSkipped(on ? new Set() : new Set(groups.map((g) => g.split.splitId)))}
          />
          <Label htmlFor="fee-suggestions-all" className="text-muted-foreground">
            {groups.length} {groups.length === 1 ? "pagamento" : "pagamentos"}
          </Label>
        </div>
        <ul className="m-0 list-none p-0">
          {groups.map((group) => (
            <SuggestionItem
              key={group.split.splitId}
              group={group}
              name={names.get(group.split.associateId) ?? "Associado"}
              checked={!skipped.has(group.split.splitId)}
              onCheckedChange={(on) => toggle(group.split.splitId, on)}
            />
          ))}
        </ul>
      </div>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
        <Button type="submit" disabled={pending || months === 0}>
          {pending ? "Confirmando…" : `Confirmar ${months} ${months === 1 ? "mensalidade" : "mensalidades"}`}
        </Button>
      </DialogFooter>
    </form>
  );
}

function SuggestionItem({
  group,
  name,
  checked,
  onCheckedChange,
}: {
  group: FeeSuggestionGroup;
  name: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const { split, months } = group;
  const id = `fee-suggestion-${split.splitId}`;
  const integral = months.some((m) => m.integral);
  const warnings = months.filter((m) => m.status === "atencao");
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 border-b px-3 py-2 last:border-b-0">
      <Checkbox id={id} checked={checked} onCheckedChange={onCheckedChange} className="mt-0.5" />
      <div className="grid gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <Label htmlFor={id} className="text-sm">
            {name}
          </Label>
          <span className="text-xs text-muted-foreground">
            <span className="num">{dateBR(split.entryDate)}</span> ·{" "}
            <span className="num font-medium text-foreground">{formatCents(split.amountCents)}</span> ·{" "}
            {split.entryId ? (
              <Link href={`/financeiro/lancamentos/${split.entryId}`} className="underline-offset-2 hover:underline">
                {split.description || "ver lançamento"}
              </Link>
            ) : (
              split.description
            )}
          </span>
        </div>
        <ul aria-label="Meses que serão marcados" className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0">
          {months.map((m) => (
            <li key={m.month} className="flex items-center gap-1 text-xs">
              <FeeMark state={m.status} className="size-4" />
              {FEE_MONTH_LABELS[m.month]}
            </li>
          ))}
          {integral && <li className="text-xs text-muted-foreground">· pagamento integral do ano</li>}
        </ul>
        {warnings.map((m) => (
          <p key={m.month} className="m-0 text-xs text-muted-foreground">
            {FEE_MONTH_LABELS[m.month]} fica em Atenção: {m.note}.
          </p>
        ))}
      </div>
    </li>
  );
}
