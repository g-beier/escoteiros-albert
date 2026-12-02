"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { Textarea } from "@geas/ui/components/textarea";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { savePlan, savePlanMonth } from "@/app/(acoes)/acoes/actions";
import { Field } from "@/components/tasks/fields";
import { monthHeading, monthName } from "@/lib/tasks/dates";
import { PLAN_STATUSES, PLAN_STATUS_LABELS, type PlanMonth, type SectionInfo, type TaskPlan } from "@/lib/tasks/model";

/** Criar ou alterar o Programa de Grupo de um ano. */
export function PlanForm({ plan, canManage }: { plan: TaskPlan | null; canManage: boolean }) {
  const [state, action, pending] = useActionState(savePlan, {});
  useActionToast(state);
  const [status, setStatus] = useState<string>(plan?.status ?? "rascunho");
  const id = (name: string) => `plan-${plan?.id ?? "new"}-${name}`;
  return (
    <SectionCard>
      <SectionHeader title={plan ? `Plano de ${plan.year}` : "Novo plano"} />
      <ActionForm action={action} result={state} className="grid gap-3 p-4">
        <input type="hidden" name="planId" value={plan?.id ?? ""} />
        <input type="hidden" name="status" value={status} />
        <Field id={id("year")} name="year" label="Ano" inline>
          <Input
            id={id("year")}
            name="year"
            type="number"
            min={2000}
            max={2100}
            defaultValue={plan?.year}
            required
            className="num sm:w-24"
            disabled={!canManage}
          />
        </Field>
        <Field
          id={id("title")}
          name="title"
          label="Nome"
          inline
          hint="Deixe em branco para usar “Programa de Grupo” seguido do ano."
        >
          <Input
            id={id("title")}
            name="title"
            defaultValue={plan?.title}
            maxLength={80}
            className="sm:max-w-sm"
            disabled={!canManage}
          />
        </Field>
        <Field id={id("status")} name="status" label="Situação" inline>
          <OptionSelect
            id={id("status")}
            value={status}
            onValueChange={setStatus}
            options={PLAN_STATUSES.map((s) => ({ value: s, label: PLAN_STATUS_LABELS[s] }))}
            className="sm:w-fit"
            disabled={!canManage}
          />
        </Field>
        <Field
          id={id("starts")}
          name="startsOn"
          label="Acompanhar a partir de"
          inline
          hint="Se o plano incluir a transição, escolha uma data no ano anterior."
        >
          <Input
            id={id("starts")}
            name="startsOn"
            type="date"
            defaultValue={plan?.startsOn}
            required
            className="num sm:w-40"
            disabled={!canManage}
          />
        </Field>
        <Field id={id("notes")} name="notes" label="Observação" inline>
          <Textarea
            id={id("notes")}
            name="notes"
            rows={2}
            defaultValue={plan?.notes ?? ""}
            maxLength={2000}
            className="min-h-14 sm:max-w-xl"
            disabled={!canManage}
          />
        </Field>
        {canManage && (
          <div className="pt-1 sm:pl-[calc(11rem+1rem)]">
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando…" : plan ? "Salvar o plano" : "Criar o plano"}
            </Button>
          </div>
        )}
      </ActionForm>
    </SectionCard>
  );
}

/**
 * Seção de serviço de cada mês do plano, com observação. O tema da reunião do CDE fica no evento do CDE (campo Tema), não
 * no mês.
 */
export function PlanMonths({
  plan,
  months,
  values,
  sections,
  canManage,
}: {
  plan: TaskPlan;
  months: string[];
  values: PlanMonth[];
  sections: SectionInfo[];
  canManage: boolean;
}) {
  return (
    <SectionCard>
      <SectionHeader title="Seções de serviço" />
      <p className="m-0 border-b px-4 py-2 text-xs text-muted-foreground">
        A seção de serviço de cada mês aparece no Calendário e no Acompanhamento. Altere a linha e salve.
      </p>
      <div className="overflow-x-auto">
        <Table className={cn(canManage && "min-w-[40rem]")}>
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">Mês</TableHead>
              <TableHead className="w-72">Seção de serviço</TableHead>
              <TableHead>Observação</TableHead>
              {canManage && (
                <TableHead className="w-24">
                  <span className="sr-only">Salvar</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {months.map((month) => (
              <MonthRow
                key={month}
                plan={plan}
                month={month}
                value={values.find((v) => v.month === month)}
                sections={sections}
                canManage={canManage}
              />
            ))}
          </TableBody>
        </Table>
      </div>
    </SectionCard>
  );
}

function MonthRow({
  plan,
  month,
  value,
  sections,
  canManage,
}: {
  plan: TaskPlan;
  month: string;
  value: PlanMonth | undefined;
  sections: SectionInfo[];
  canManage: boolean;
}) {
  const [state, action, pending] = useActionState(savePlanMonth, {});
  useActionToast(state);
  const saved = { section: value?.serviceSectionId ?? "", notes: value?.notes ?? "" };
  const [section, setSection] = useState(saved.section);
  const [notes, setNotes] = useState(saved.notes);
  // depois de salvar, `value` volta do servidor com o mesmo conteúdo (sem espaços nas pontas) e o botão some
  const dirty = section !== saved.section || notes.trim() !== saved.notes;
  const formId = `plan-month-${month}`;
  const label = monthName(month);
  const heading = monthHeading(month, month < `${plan.year}-01-01`);
  return (
    <TableRow>
      <TableCell className="font-medium">{heading}</TableCell>
      <TableCell>
        {canManage ? (
          <OptionSelect
            value={section}
            onValueChange={setSection}
            options={sections.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }))}
            emptyLabel="Nenhuma"
            aria-label={`Seção de serviço em ${label}`}
          />
        ) : (
          (sections.find((s) => s.id === section)?.name ?? "—")
        )}
      </TableCell>
      <TableCell>
        {canManage ? (
          <Input
            form={formId}
            name="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
            aria-label={`Observação de ${label}`}
          />
        ) : (
          saved.notes
        )}
      </TableCell>
      {canManage && (
        <TableCell>
          <ActionForm id={formId} action={action} result={null}>
            <input type="hidden" name="planId" value={plan.id} />
            <input type="hidden" name="month" value={month} />
            <input type="hidden" name="serviceSectionId" value={section} />
            <Button
              type="submit"
              variant="outline"
              disabled={pending}
              className={cn("w-full", !dirty && !pending && "invisible")}
            >
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </ActionForm>
        </TableCell>
      )}
    </TableRow>
  );
}
