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
import { savePlan, savePlanMonth } from "@/app/(acoes)/acoes/actions";
import { Field } from "@/components/tasks/fields";
import { monthHeading, monthName } from "@/lib/tasks/dates";
import { PLAN_STATUSES, PLAN_STATUS_LABELS, type PlanMonth, type SectionInfo, type TaskPlan } from "@/lib/tasks/model";

/** Criar ou alterar o Programa de Grupo de um ano. */
export function PlanForm({ plan, newYear, canManage }: { plan: TaskPlan | null; newYear: number; canManage: boolean }) {
  const [state, action, pending] = useActionState(savePlan, {});
  useActionToast(state);
  const [status, setStatus] = useState<string>(plan?.status ?? "rascunho");
  const year = plan?.year ?? newYear;
  const id = (name: string) => `plan-${plan?.id ?? "new"}-${name}`;
  return (
    <SectionCard>
      <SectionHeader title={plan ? `Plano de ${plan.year}` : `Novo plano: ${year}`} />
      <ActionForm action={action} result={state} className="grid items-start gap-3 p-4 sm:grid-cols-4">
        <input type="hidden" name="planId" value={plan?.id ?? ""} />
        <input type="hidden" name="status" value={status} />
        <Field id={id("year")} name="year" label="Ano">
          <Input
            id={id("year")}
            name="year"
            type="number"
            min={2000}
            max={2100}
            defaultValue={year}
            className="num"
            disabled={!canManage}
          />
        </Field>
        <Field
          id={id("title")}
          name="title"
          label="Nome"
          className="sm:col-span-2"
          hint="Deixe em branco para usar “Programa de Grupo” seguido do ano."
        >
          <Input
            id={id("title")}
            name="title"
            defaultValue={plan?.title ?? `Programa de Grupo ${year}`}
            maxLength={80}
            disabled={!canManage}
          />
        </Field>
        <Field id={id("status")} name="status" label="Situação">
          <OptionSelect
            id={id("status")}
            value={status}
            onValueChange={setStatus}
            options={PLAN_STATUSES.map((s) => ({ value: s, label: PLAN_STATUS_LABELS[s] }))}
            disabled={!canManage}
          />
        </Field>
        <Field
          id={id("starts")}
          name="startsOn"
          label="Acompanhar a partir de"
          className="sm:col-span-2"
          hint="Se o plano incluir a transição, escolha uma data no ano anterior."
        >
          <Input
            id={id("starts")}
            name="startsOn"
            type="date"
            defaultValue={plan?.startsOn ?? `${year - 1}-11-01`}
            className="num"
            disabled={!canManage}
          />
        </Field>
        <Field id={id("notes")} name="notes" label="Observação" className="sm:col-span-2">
          <Textarea
            id={id("notes")}
            name="notes"
            rows={2}
            defaultValue={plan?.notes ?? ""}
            maxLength={2000}
            disabled={!canManage}
          />
        </Field>
        {canManage && (
          <div className="sm:col-span-4">
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando…" : plan ? "Salvar o plano" : "Criar o plano"}
            </Button>
          </div>
        )}
      </ActionForm>
    </SectionCard>
  );
}

/** Temas do ano por mês (aba Temas do Doc 04): seção de serviço, tema (CDE, superdata…) e observação. */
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
      <SectionHeader title="Temas do ano" />
      <p className="m-0 border-b px-4 py-2 text-xs text-muted-foreground">
        A seção de serviço e o tema de cada mês aparecem no Calendário e no Acompanhamento.
      </p>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">Mês</TableHead>
              <TableHead className="w-52">Seção de serviço</TableHead>
              <TableHead>Tema</TableHead>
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
  const [section, setSection] = useState(value?.serviceSectionId ?? "");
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
            name="theme"
            defaultValue={value?.theme ?? ""}
            maxLength={120}
            aria-label={`Tema de ${label}`}
          />
        ) : (
          (value?.theme ?? "")
        )}
      </TableCell>
      <TableCell>
        {canManage ? (
          <Input
            form={formId}
            name="notes"
            defaultValue={value?.notes ?? ""}
            maxLength={1000}
            aria-label={`Observação de ${label}`}
          />
        ) : (
          (value?.notes ?? "")
        )}
      </TableCell>
      {canManage && (
        <TableCell>
          <ActionForm id={formId} action={action} result={null}>
            <input type="hidden" name="planId" value={plan.id} />
            <input type="hidden" name="month" value={month} />
            <input type="hidden" name="serviceSectionId" value={section} />
            <Button type="submit" variant="outline" size="sm" disabled={pending}>
              {pending ? "…" : "Salvar"}
            </Button>
          </ActionForm>
        </TableCell>
      )}
    </TableRow>
  );
}
