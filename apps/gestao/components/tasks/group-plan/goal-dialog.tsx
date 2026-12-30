"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { IconHighlight } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { saveGoal } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field, MultiPicker } from "@/components/tasks/fields";
import { Statement } from "@/components/tasks/group-plan/statement";
import {
  STATEMENT_MAX,
  VERIFICATION_MAX,
  defaultDueYear,
  goalIssues,
  indicatorLabel,
  parseStatement,
  toggleMark,
  type PlanGoal,
  type PlanIndicator,
} from "@/lib/tasks/group-plan";

/**
 * Meta em texto corrido, com os destaques entre asteriscos: "Ter *100%* dos jovens *demonstrando por meio de ações*…". O
 * botão (ou Ctrl/⌘+B) põe e tira os asteriscos do trecho selecionado; embaixo, a meta como vai aparecer.
 */
export function GoalDialog({
  planId,
  goal,
  codes,
  indicators,
  areas,
  planYear,
  onClose,
}: {
  planYear: number;
  planId: string;
  goal: PlanGoal | null;
  codes: string[];
  indicators: PlanIndicator[];
  areas: { id: string; name: string; short: string }[];
  onClose: () => void;
}) {
  const [statement, setStatement] = useState(goal?.statement ?? "");
  const [areaId, setAreaId] = useState(goal?.areaId ?? "");
  const field = useRef<HTMLTextAreaElement>(null);
  const selection = useRef<{ from: number; to: number } | null>(null);
  // o valor novo entra no campo antes de a seleção voltar
  useLayoutEffect(() => {
    if (!selection.current) return;
    field.current?.focus();
    field.current?.setSelectionRange(selection.current.from, selection.current.to);
    selection.current = null;
  }, [statement]);
  const highlight = () => {
    const input = field.current;
    if (!input) return;
    const next = toggleMark(input.value, input.selectionStart, input.selectionEnd);
    if (next.text === input.value) return input.focus();
    selection.current = { from: next.from, to: next.to };
    setStatement(next.text);
  };
  const marks = new Set(parseStatement(statement).map((part) => part.mark));
  const tip = !statement.trim()
    ? null
    : !marks.has("alvo")
      ? "Falta destacar quanto: o percentual ou a quantidade."
      : !marks.has("medida")
        ? "Falta destacar o que será medido."
        : null;
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={goal ? "Editar meta" : "Nova meta"}
      action={saveGoal}
      submitLabel="Salvar meta"
      validate={goalIssues}
      hidden={{ planId, goalId: goal?.id ?? "", areaId }}
    >
      <Field
        id="goal-statement"
        name="statement"
        label="Meta"
        hint="Selecione um trecho e clique em Destacar: o quanto (100%) e o que será medido."
        aside={
          <Button type="button" variant="ghost" size="sm" onClick={highlight} aria-keyshortcuts="Control+B Meta+B">
            <IconHighlight data-icon="inline-start" /> Destacar
          </Button>
        }
        className="sm:col-span-2"
      >
        <Textarea
          ref={field}
          id="goal-statement"
          name="statement"
          value={statement}
          onChange={(event) => setStatement(event.target.value)}
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "b") {
              event.preventDefault();
              highlight();
            }
          }}
          placeholder="Ter *100%* dos jovens *demonstrando por meio de ações* a sua valorização da vida."
          maxLength={STATEMENT_MAX}
          rows={4}
          autoFocus
          required
        />
      </Field>
      {statement.trim() && (
        <div className="grid gap-1 rounded-md bg-muted px-3 py-2 sm:col-span-2" data-testid="goal-preview">
          <p className="m-0 text-sm leading-relaxed">
            <Statement text={statement} />
          </p>
          {tip && <p className="m-0 text-xs text-muted-foreground">{tip}</p>}
        </div>
      )}
      <Field
        id="goal-codes"
        name="code"
        label="Indicadores"
        className="min-w-0 grid-cols-[minmax(0,1fr)] sm:col-span-2"
      >
        <MultiPicker
          id="goal-codes"
          name="code"
          stacked
          options={indicators.map((item) => ({
            value: item.code,
            label: `${indicatorLabel(item.code, item.merged)} ${item.text}`,
          }))}
          defaultValue={codes}
          placeholder="Buscar indicador do plano…"
        />
      </Field>
      <Field
        id="goal-verification"
        name="verification"
        label="Forma de verificação (opcional)"
        hint="De onde sai o número: registros, listas, autoavaliações."
        className="sm:col-span-2"
      >
        <Textarea
          id="goal-verification"
          name="verification"
          defaultValue={goal?.verification ?? ""}
          maxLength={VERIFICATION_MAX}
          rows={3}
        />
      </Field>
      <Field id="goal-due" name="dueYear" label="Prazo" hint="A meta vence no fim deste ano.">
        <Input
          id="goal-due"
          name="dueYear"
          type="number"
          min={planYear}
          max={planYear + 10}
          defaultValue={goal?.dueYear ?? defaultDueYear(planYear)}
          required
        />
      </Field>
      <Field id="goal-area" label="Área responsável (opcional)">
        <OptionSelect
          id="goal-area"
          value={areaId}
          emptyLabel="Sem responsável"
          options={areas.map((item) => ({ value: item.id, label: item.name, detail: item.short }))}
          onValueChange={setAreaId}
        />
      </Field>
    </ActionDialog>
  );
}
