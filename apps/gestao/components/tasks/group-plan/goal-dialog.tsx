"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { IconHighlight } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { Textarea } from "@geas/ui/components/textarea";
import { saveGoal } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import { IndicatorChecklist } from "@/components/tasks/group-plan/indicator-checklist";
import { Statement } from "@/components/tasks/group-plan/statement";
import {
  STATEMENT_MAX,
  VERIFICATION_MAX,
  defaultDueYear,
  goalIssues,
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
      wide
      validate={goalIssues}
      hidden={{ planId, goalId: goal?.id ?? "", areaId }}
    >
      <div className="grid gap-x-6 gap-y-4 sm:col-span-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
          <Field
            id="goal-statement"
            name="statement"
            label="Meta"
            hint="Selecione um trecho e clique em Destacar: o quanto (100%) e o que será medido."
            aside={
              <Button
                type="button"
                variant="ghost"
                className="-my-1"
                onClick={highlight}
                aria-keyshortcuts="Control+B Meta+B"
              >
                <IconHighlight data-icon="inline-start" /> Destacar
              </Button>
            }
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
            <div className="grid gap-1 rounded-md bg-muted px-3 py-2" data-testid="goal-preview">
              <p className="m-0 text-sm leading-relaxed">
                <Statement text={statement} />
              </p>
              {tip && <p className="m-0 text-xs text-muted-foreground">{tip}</p>}
            </div>
          )}
          <Field
            id="goal-verification"
            name="verification"
            label="Forma de verificação (opcional)"
            hint="De onde sai o número: registros, listas, autoavaliações."
          >
            <Textarea
              id="goal-verification"
              name="verification"
              defaultValue={goal?.verification ?? ""}
              maxLength={VERIFICATION_MAX}
              rows={3}
            />
          </Field>
          <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-3">
            <Field id="goal-due" name="dueYear" label="Prazo" hint="Vence no fim do ano.">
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
            <Field id="goal-area" label="Área responsável (opcional)" className="min-w-0 grid-cols-[minmax(0,1fr)]">
              <OptionSelect
                id="goal-area"
                className="max-sm:min-w-0!"
                value={areaId}
                emptyLabel="Sem responsável"
                options={areas.map((item) => ({ value: item.id, label: item.name, detail: item.short }))}
                onValueChange={setAreaId}
              />
            </Field>
          </div>
        </div>
        <IndicatorChecklist
          id="goal-codes"
          name="code"
          indicators={indicators}
          defaultValue={codes}
          className="lg:grid-rows-[auto_minmax(0,1fr)]"
        />
      </div>
    </ActionDialog>
  );
}
