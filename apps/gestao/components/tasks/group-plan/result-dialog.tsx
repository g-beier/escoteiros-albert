"use client";

import { IconTrash } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Textarea } from "@geas/ui/components/textarea";
import { deleteGoalResult, saveGoalResult } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { useCatalogCommand } from "@/components/shell/catalog-row";
import { Field } from "@/components/tasks/fields";
import { dateBR } from "@/lib/format";
import { RESULT_MAX, plainStatement, type PlanGoal } from "@/lib/tasks/group-plan";

/** Como a meta está hoje; os registros anteriores ficam embaixo. */
export function ResultDialog({ goal, today, onClose }: { goal: PlanGoal; today: string; onClose: () => void }) {
  const [run, running] = useCatalogCommand();
  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Registrar resultado da meta"
      description={plainStatement(goal.statement)}
      action={saveGoalResult}
      submitLabel="Registrar"
      hidden={{ goalId: goal.id }}
    >
      <Field id="result-date" name="date" label="Data">
        <Input id="result-date" name="date" type="date" defaultValue={today} max={today} required />
      </Field>
      <Field id="result-value" name="result" label="Resultado">
        <Input id="result-value" name="result" placeholder="72% ou 18 de 25" maxLength={RESULT_MAX} required />
      </Field>
      <Field id="result-comment" name="comment" label="Comentário (opcional)" className="sm:col-span-2">
        <Textarea id="result-comment" name="comment" maxLength={1000} rows={3} />
      </Field>
      {goal.results.length > 0 && (
        <ul
          className="m-0 grid list-none divide-y border-t p-0 text-sm sm:col-span-2"
          aria-label="Registros anteriores"
        >
          {goal.results.map((item) => (
            <li key={`${item.date}${item.own}`} className="flex items-start justify-between gap-2 py-1.5">
              <span className="min-w-0 break-words">
                <span className="num text-muted-foreground">{dateBR(item.date)}</span>{" "}
                <span className="font-medium">{item.result}</span>
                {item.comment && (
                  <span className="block whitespace-pre-line text-muted-foreground">{item.comment}</span>
                )}
              </span>
              {item.own && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={running}
                  aria-label={`Apagar o registro de ${dateBR(item.date)}`}
                  onClick={() =>
                    run(() => deleteGoalResult(goal.id, item.date), {
                      title: `Apagar o registro de ${dateBR(item.date)}?`,
                      confirmLabel: "Apagar",
                    })
                  }
                >
                  <IconTrash aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </ActionDialog>
  );
}
