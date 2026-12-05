"use client";

import { moveInColumnOnEnter } from "@geas/ui/lib/grid-keys";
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
import { savePlan, savePlanMonths } from "@/app/(acoes)/acoes/actions";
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
 * Seção de serviço de cada mês do plano, com observação. A tabela inteira é um rascunho: muda-se o que for e salva-se
 * de uma vez (os meses alterados vão juntos, numa transação). O tema da reunião do CDE fica no evento do CDE (campo
 * Tema), não no mês.
 */
export function PlanMonths(props: {
  plan: TaskPlan;
  months: string[];
  values: PlanMonth[];
  sections: SectionInfo[];
  canManage: boolean;
}) {
  // a action fica fora do rascunho: ele remonta quando os valores voltam do servidor, e o aviso não pode sumir junto
  const [state, action, pending] = useActionState(savePlanMonths, {});
  useActionToast(state);
  // depois de salvar, os valores voltam do servidor e o rascunho recomeça deles
  const key = props.values.map((v) => `${v.month}:${v.serviceSectionId ?? ""}:${v.notes ?? ""}`).join("|");
  return <PlanMonthsDraft key={key} {...props} action={action} pending={pending} />;
}

type MonthDraft = { section: string; notes: string };

function PlanMonthsDraft({
  plan,
  months,
  values,
  sections,
  canManage,
  action,
  pending,
}: {
  plan: TaskPlan;
  months: string[];
  values: PlanMonth[];
  sections: SectionInfo[];
  canManage: boolean;
  action: (formData: FormData) => void;
  pending: boolean;
}) {
  const saved = Object.fromEntries(
    months.map((month) => {
      const value = values.find((v) => v.month === month);
      return [month, { section: value?.serviceSectionId ?? "", notes: value?.notes ?? "" }];
    }),
  ) as Record<string, MonthDraft>;
  const [draft, setDraft] = useState(saved);
  const changed = months.filter(
    (m) => draft[m].section !== saved[m].section || draft[m].notes.trim() !== saved[m].notes,
  );
  const set = (month: string, patch: Partial<MonthDraft>) =>
    setDraft((current) => ({ ...current, [month]: { ...current[month], ...patch } }));
  const options = sections.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }));
  const payload = JSON.stringify(
    changed.map((month) => ({
      month,
      serviceSectionId: draft[month].section || null,
      notes: draft[month].notes.trim(),
    })),
  );

  return (
    <SectionCard>
      <SectionHeader title="Seções de serviço" />
      <p className="m-0 border-b px-4 py-2 text-xs text-muted-foreground">
        A seção de serviço de cada mês aparece no Calendário e no Acompanhamento
        {canManage ? ". Altere os meses que quiser e salve todos de uma vez." : "."}
      </p>
      <div className="overflow-x-auto">
        <Table className={cn(canManage && "min-w-[40rem]")}>
          <TableHeader>
            <TableRow>
              <TableHead className="w-32">Mês</TableHead>
              <TableHead className="w-72">Seção de serviço</TableHead>
              <TableHead>Observação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {months.map((month) => {
              const label = monthName(month);
              const dirty = changed.includes(month);
              return (
                <TableRow key={month} className={cn(dirty && "bg-accent")}>
                  <TableCell className="font-medium">
                    {monthHeading(month, month < `${plan.year}-01-01`)}
                    {dirty && <span className="ml-2 text-xs font-normal text-muted-foreground">alterado</span>}
                  </TableCell>
                  <TableCell>
                    {canManage ? (
                      <OptionSelect
                        value={draft[month].section}
                        onValueChange={(section) => set(month, { section })}
                        options={options}
                        emptyLabel="Nenhuma"
                        disabled={pending}
                        aria-label={`Seção de serviço em ${label}`}
                      />
                    ) : (
                      (sections.find((s) => s.id === saved[month].section)?.name ?? "—")
                    )}
                  </TableCell>
                  <TableCell>
                    {canManage ? (
                      <Input
                        value={draft[month].notes}
                        onChange={(e) => set(month, { notes: e.target.value })}
                        onKeyDown={moveInColumnOnEnter}
                        maxLength={1000}
                        disabled={pending}
                        aria-label={`Observação de ${label}`}
                      />
                    ) : (
                      saved[month].notes
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {canManage && (
        <ActionForm
          action={action}
          result={null}
          className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-2.5"
        >
          <input type="hidden" name="planId" value={plan.id} />
          <input type="hidden" name="months" value={payload} />
          <p role="status" className="m-0 mr-auto text-sm text-muted-foreground">
            {changed.length === 0
              ? "Nenhuma alteração."
              : `${changed.length} ${changed.length === 1 ? "mês alterado" : "meses alterados"}, ainda não salvos.`}
          </p>
          <Button
            type="button"
            variant="ghost"
            disabled={pending || changed.length === 0}
            onClick={() => setDraft(saved)}
          >
            Descartar
          </Button>
          <Button
            type="submit"
            data-ctrl-enter
            aria-keyshortcuts="Control+Enter Meta+Enter"
            disabled={pending || changed.length === 0}
          >
            {pending ? "Salvando…" : "Salvar seções de serviço"}
          </Button>
        </ActionForm>
      )}
    </SectionCard>
  );
}
