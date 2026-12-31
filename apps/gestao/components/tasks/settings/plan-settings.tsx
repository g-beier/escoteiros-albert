"use client";

import { moveInColumnOnEnter } from "@geas/ui/lib/grid-keys";
import { useActionState, useState } from "react";
import { ActionForm } from "@geas/ui/components/action-form";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { Textarea } from "@geas/ui/components/textarea";
import { useActionToast } from "@geas/ui/lib/use-action-toast";
import { cn } from "@geas/ui/lib/utils";
import { savePlan, savePlanMonths } from "@/app/(acoes)/acoes/actions";
import { Field } from "@/components/tasks/fields";
import { PlanStatusBadge } from "@/components/tasks/plan-status-badge";
import { monthHeading, monthName, saturdays } from "@/lib/tasks/dates";
import type { PlanMonth, SectionInfo, TaskPlan } from "@/lib/tasks/model";

/** Criar ou alterar o Programa de Grupo de um ano. */
export function PlanForm({ plan, canManage }: { plan: TaskPlan | null; canManage: boolean }) {
  const yearFixed = !!plan && plan.status !== "rascunho";
  const [state, action, pending] = useActionState(savePlan, {});
  useActionToast(state);
  const id = (name: string) => `plan-${plan?.id ?? "new"}-${name}`;
  return (
    <SectionCard>
      <SectionHeader title={plan ? `Plano de ${plan.year}` : "Novo plano"} />
      <ActionForm action={action} result={state} className="grid gap-3 p-4">
        <input type="hidden" name="planId" value={plan?.id ?? ""} />
        {/* campo desativado não vai no envio; aprovado, o ano não muda mais (task_plan_save) */}
        {yearFixed && <input type="hidden" name="year" value={plan.year} />}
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
            disabled={!canManage || yearFixed}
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
        {plan && (
          <div className="grid gap-1.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center sm:gap-4">
            <span className="text-xs font-medium">Situação</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <PlanStatusBadge status={plan.status} />
              <Link
                href={`/acoes/plano-de-grupo?plano=${plan.year}`}
                className="text-primary underline-offset-2 hover:underline"
              >
                Aprovar, reabrir ou encerrar no Plano de Grupo
              </Link>
            </span>
          </div>
        )}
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

const saturdayLabel = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

/** Sábados do mês ("2027-03-01") para o seletor do supersábado: "13/03", com os eventos do grupo do dia à direita. */
function monthSaturdays(month: string, dayEvents: Record<string, string[]>) {
  return saturdays(Number(month.slice(0, 4)))
    .filter((day) => day.startsWith(month.slice(0, 8)))
    .map((day) => ({ value: day, label: saturdayLabel(day), detail: eventsLabel(dayEvents[day]) }));
}

/** "Reinício das atividades +2" (o primeiro e quantos mais); vazio sem eventos. */
function eventsLabel(names: string[] | undefined) {
  if (!names?.length) return undefined;
  const first = names[0].length > 28 ? `${names[0].slice(0, 27)}…` : names[0];
  return names.length > 1 ? `${first} +${names.length - 1}` : first;
}

/**
 * Seção de serviço e supersábado (opcional, um por mês) de cada mês do plano, com observação. A tabela inteira é um rascunho: muda-se o que for e salva-se
 * de uma vez (os meses alterados vão juntos, numa transação). O tema da reunião do CDE fica no evento do CDE (campo
 * Tema), não no mês.
 */
export function PlanMonths(props: {
  plan: TaskPlan;
  months: string[];
  values: PlanMonth[];
  sections: SectionInfo[];
  /** Eventos do grupo por dia de início ("2027-02-20" → nomes): o supersábado mostra os do dia. */
  dayEvents: Record<string, string[]>;
  canManage: boolean;
}) {
  // a action fica fora do rascunho: ele remonta quando os valores voltam do servidor, e o aviso não pode sumir junto
  const [state, action, pending] = useActionState(savePlanMonths, {});
  useActionToast(state);
  // depois de salvar, os valores voltam do servidor e o rascunho recomeça deles
  const key = props.values
    .map((v) => `${v.month}:${v.serviceSectionId ?? ""}:${v.superSaturday ?? ""}:${v.notes ?? ""}`)
    .join("|");
  return <PlanMonthsDraft key={key} {...props} action={action} pending={pending} />;
}

type MonthDraft = { section: string; saturday: string; notes: string };

function PlanMonthsDraft({
  plan,
  months,
  values,
  sections,
  dayEvents,
  canManage,
  action,
  pending,
}: {
  plan: TaskPlan;
  months: string[];
  values: PlanMonth[];
  sections: SectionInfo[];
  dayEvents: Record<string, string[]>;
  canManage: boolean;
  action: (formData: FormData) => void;
  pending: boolean;
}) {
  const saved = Object.fromEntries(
    months.map((month) => {
      const value = values.find((v) => v.month === month);
      return [
        month,
        { section: value?.serviceSectionId ?? "", saturday: value?.superSaturday ?? "", notes: value?.notes ?? "" },
      ];
    }),
  ) as Record<string, MonthDraft>;
  const [draft, setDraft] = useState(saved);
  const changed = months.filter(
    (m) =>
      draft[m].section !== saved[m].section ||
      draft[m].saturday !== saved[m].saturday ||
      draft[m].notes.trim() !== saved[m].notes,
  );
  const set = (month: string, patch: Partial<MonthDraft>) =>
    setDraft((current) => ({ ...current, [month]: { ...current[month], ...patch } }));
  const options = sections.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name }));
  const payload = JSON.stringify(
    changed.map((month) => ({
      month,
      serviceSectionId: draft[month].section || null,
      superSaturday: draft[month].saturday || null,
      notes: draft[month].notes.trim(),
    })),
  );

  // Os três campos de um mês, iguais na tabela e nos blocos do celular. Com `id`, o rótulo visível é o do bloco; sem,
  // o cabeçalho da coluna (e um aria-label por linha).
  const sectionControl = (month: string, id?: string) =>
    canManage ? (
      <OptionSelect
        id={id}
        value={draft[month].section}
        onValueChange={(section) => set(month, { section })}
        options={options}
        emptyLabel="Nenhuma"
        disabled={pending}
        aria-label={id ? undefined : `Seção de serviço em ${monthName(month)}`}
      />
    ) : (
      (sections.find((s) => s.id === saved[month].section)?.name ?? "—")
    );
  const saturdayControl = (month: string, id?: string) => {
    const day = draft[month].saturday;
    const hint = `${id ?? `plan-super-${month}`}-eventos`;
    return (
      <>
        {canManage ? (
          <OptionSelect
            id={id}
            value={day}
            onValueChange={(saturday) => set(month, { saturday })}
            options={monthSaturdays(month, dayEvents)}
            emptyLabel="Nenhum"
            disabled={pending}
            className="num"
            aria-label={id ? undefined : `Supersábado em ${monthName(month)}`}
            aria-describedby={day ? hint : undefined}
          />
        ) : day ? (
          <span className="num">{saturdayLabel(day)}</span>
        ) : (
          "—"
        )}
        {day && <SuperSaturdayEvents id={hint} names={dayEvents[day]} />}
      </>
    );
  };
  const notesControl = (month: string, id?: string) =>
    canManage ? (
      <Input
        id={id}
        value={draft[month].notes}
        onChange={(e) => set(month, { notes: e.target.value })}
        onKeyDown={id ? undefined : moveInColumnOnEnter}
        maxLength={1000}
        disabled={pending}
        aria-label={id ? undefined : `Observação de ${monthName(month)}`}
      />
    ) : (
      saved[month].notes || "—"
    );

  return (
    <SectionCard>
      <SectionHeader title="Meses do plano" />
      <p className="m-0 border-b px-4 py-2 text-xs text-muted-foreground">
        A seção de serviço de cada mês aparece no Calendário e no Acompanhamento; o supersábado (opcional) fica em
        destaque na linha dos sábados do Calendário
        {canManage ? ". Altere os meses que quiser e salve todos de uma vez." : "."}
      </p>
      {/* celular: um bloco por mês, campos empilhados com rótulo; do sm em diante, a tabela */}
      <div className="divide-y sm:hidden">
        {months.map((month) => {
          const dirty = changed.includes(month);
          const field = (key: string) => `plan-month-${month}-${key}`;
          return (
            <section key={month} className={cn("grid gap-2.5 px-4 py-3", dirty && "bg-accent")}>
              <h3 className="m-0 text-sm font-semibold">
                {monthHeading(month, month < `${plan.year}-01-01`)}
                {dirty && <span className="ml-2 text-xs font-normal text-muted-foreground">alterado</span>}
              </h3>
              <MobileField id={field("section")} label="Seção de serviço" canManage={canManage}>
                {sectionControl(month, field("section"))}
              </MobileField>
              <MobileField id={field("super")} label="Supersábado" canManage={canManage}>
                {saturdayControl(month, field("super"))}
              </MobileField>
              {(canManage || saved[month].notes) && (
                <MobileField id={field("notes")} label="Observação" canManage={canManage}>
                  {notesControl(month, field("notes"))}
                </MobileField>
              )}
            </section>
          );
        })}
      </div>
      <div className="hidden overflow-x-auto sm:block">
        <Table className={cn(canManage && "min-w-[54rem]")}>
          <TableHeader>
            <TableRow>
              <TableHead className="w-32">Mês</TableHead>
              <TableHead className="w-56">Seção de serviço</TableHead>
              <TableHead className="w-72">Supersábado</TableHead>
              <TableHead>Observação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {months.map((month) => {
              const dirty = changed.includes(month);
              return (
                <TableRow key={month} className={cn("align-top", dirty && "bg-accent")}>
                  <TableCell className="py-2.5 font-medium">
                    {monthHeading(month, month < `${plan.year}-01-01`)}
                    {dirty && <span className="ml-2 text-xs font-normal text-muted-foreground">alterado</span>}
                  </TableCell>
                  <TableCell>{sectionControl(month)}</TableCell>
                  {/* largura fixa: os nomes dos eventos do dia quebram em até duas linhas em vez de alargar a coluna */}
                  <TableCell className="w-72 max-w-72 whitespace-normal">{saturdayControl(month)}</TableCell>
                  <TableCell>{notesControl(month)}</TableCell>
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
            {pending ? "Salvando…" : "Salvar os meses"}
          </Button>
        </ActionForm>
      )}
    </SectionCard>
  );
}

/** Eventos do grupo no supersábado escolhido, abaixo do seletor: o vínculo com os eventos fica à vista. */
function SuperSaturdayEvents({ id, names }: { id: string; names: string[] | undefined }) {
  const text = names?.length ? names.join(", ") : "Nenhum evento do grupo neste dia.";
  return (
    <p id={id} className="m-0 mt-1 line-clamp-2 text-xs text-muted-foreground" title={names?.join(", ")}>
      {text}
    </p>
  );
}

/** Campo de um mês no celular: rótulo visível em cima (só texto quando é só leitura). */
function MobileField({
  id,
  label,
  canManage,
  children,
}: {
  id: string;
  label: string;
  canManage: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1">
      {canManage ? (
        <Label htmlFor={id} className="text-xs text-muted-foreground">
          {label}
        </Label>
      ) : (
        <span className="text-xs text-muted-foreground">{label}</span>
      )}
      <div className="text-sm">{children}</div>
    </div>
  );
}
