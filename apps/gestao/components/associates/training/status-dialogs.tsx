"use client";

import { Textarea } from "@geas/ui/components/textarea";
import { upperCaseName } from "@geas/ui/lib/text";
import { setTrainingNotDone } from "@/app/(associados)/associados/formacao/actions";
import { ActionDialog } from "@/components/shell/action-dialog";
import { Field } from "@/components/tasks/fields";
import type { PlanRow } from "@/lib/associates/training";

/** Curso não realizado, com o motivo. */
export function NotDoneDialog({ row, onOpenChange }: { row: PlanRow; onOpenChange: (open: boolean) => void }) {
  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title="Não realizado"
      description={`${upperCaseName(row.name)}: ${row.text}`}
      action={setTrainingNotDone}
      submitLabel="Salvar"
      hidden={{ eventId: row.course?.id ?? "", associateId: row.associateId }}
    >
      <Field id="training-reason" name="reason" label="Por que não aconteceu" className="sm:col-span-2">
        <Textarea id="training-reason" name="reason" rows={2} maxLength={300} defaultValue={row.reason ?? ""} />
      </Field>
    </ActionDialog>
  );
}
