import type { ReactNode } from "react";
import { PageBody } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { cn } from "@geas/ui/lib/utils";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { ANSWER_LOOK } from "@/components/tasks/group-plan/answer-look";
import { CodeLabel } from "@/components/tasks/group-plan/code-label";
import { DiffItem } from "@/components/tasks/group-plan/plan-diff";
import { GroupPlanHeader } from "@/components/tasks/group-plan/plan-header";
import { TrackingButton, TrackingDialog } from "@/components/tasks/tracking-dialog";
import { pageSession } from "@/lib/server/session";
import { formContext, tasksContext } from "@/lib/server/tasks/context";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import { changesSinceApproval, yearTasks } from "@/lib/server/tasks/year-end";
import { answerLabel, chooseGroupPlan, tasksByIndicator, type PlanIndicator } from "@/lib/tasks/group-plan";
import { responsiblesLabel, taskDateLabel } from "@/lib/tasks/labels";
import type { TaskRow } from "@/lib/tasks/model";
import { YEAR_RESULTS, YEAR_RESULT_LABELS, progress, yearResult, type YearResult } from "@/lib/tasks/year-end";

export const metadata = { title: "Plano de Grupo: balanço" };

type Entry = { task: TaskRow; result: YearResult; part: string | null };
const RESULT_TITLES: Record<YearResult, string> = {
  feita: "Feitas",
  em_parte: "Feitas em parte",
  nao_feita: "Não feitas",
  cancelada: "Canceladas",
  em_aberto: "Em aberto",
};

/** "12 feitas · 3 não feitas", sem os zeros. */
const summary = (entries: Entry[]) =>
  YEAR_RESULTS.flatMap((result) => {
    const total = entries.filter((entry) => entry.result === result).length;
    return total ? [`${total} ${YEAR_RESULT_LABELS[result][total === 1 ? 0 : 1]}`] : [];
  }).join(" · ");

function Diagnosis({ year, indicator }: { year: number; indicator: Pick<PlanIndicator, "answer" | "situation"> }) {
  const { icon: AnswerIcon, text } = ANSWER_LOOK[indicator.answer ?? "vazia"];
  return (
    <div className="grid content-start gap-1">
      <h4 className="m-0 num text-xs font-semibold text-muted-foreground">Diagnóstico de {year}</h4>
      <p className={cn("m-0 flex items-center gap-1.5 font-semibold", text)}>
        <AnswerIcon className="size-4 shrink-0" aria-hidden />
        {answerLabel(indicator.answer)}
      </p>
      {indicator.situation && (
        <p className="m-0 leading-relaxed text-pretty break-words whitespace-pre-line" data-copy>
          {indicator.situation}
        </p>
      )}
    </div>
  );
}

/** As ações por resultado. `skip`: um resultado que fica só na contagem. */
function Results({ entries, year, skip }: { entries: Entry[]; year: number; skip?: YearResult }) {
  return (
    <div className="grid gap-3 text-sm">
      {YEAR_RESULTS.filter((result) => result !== skip).map((result) => {
        const own = entries.filter((entry) => entry.result === result);
        if (!own.length) return null;
        return (
          <div key={result}>
            <h4 className="m-0 mb-1 text-xs font-semibold text-muted-foreground">
              {RESULT_TITLES[result]} <span className="num font-normal">({own.length})</span>
            </h4>
            <ul className="m-0 grid list-none gap-1 p-0">
              {own.map(({ task, part }) => (
                <li key={task.id} className="grid gap-x-4 md:grid-cols-[minmax(0,1fr)_12rem_8rem]">
                  <TrackingButton
                    taskId={task.id}
                    title="Acompanhar a ação"
                    className={cn(
                      "cursor-pointer justify-self-start text-left text-pretty",
                      result === "cancelada"
                        ? "text-muted-foreground line-through"
                        : "font-medium underline-offset-2 hover:underline",
                    )}
                  >
                    {task.title}
                  </TrackingButton>
                  <span className="text-xs leading-5 text-muted-foreground">
                    {responsiblesLabel(task.responsibles)}
                  </span>
                  <span className="num text-xs leading-5 text-muted-foreground">
                    {part ?? taskDateLabel(task, year)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** O balanço do ano: por indicador, o diagnóstico (ao lado do novo), o resultado das ações e o que foi ajustado. */
export default async function BalancePage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const plans = await groupPlan.plans(db, groupId);
  const base = await tasksContext(member, search.plano);
  const plan = chooseGroupPlan(plans, base.today, Number(search.plano) || null);
  const frame = (content: ReactNode, description?: ReactNode) => (
    <div className="shell">
      <AppHeader current="/acoes/plano-de-grupo/balanco" member={member} />
      <PageBody>
        <GroupPlanHeader
          tab="balanco"
          member={member}
          plans={plans}
          plan={plan}
          changes={0}
          description={description}
        />
        {content}
      </PageBody>
    </div>
  );
  if (!plan) return frame(<EmptyState title="Nenhum ano" description="O balanço aparece depois do primeiro plano." />);
  if (plan.status === "rascunho") {
    const before = plans.find((item) => item.startYear < plan.startYear);
    return frame(
      <EmptyState
        title={`${plan.startYear} ainda está em rascunho`}
        description="O balanço conta o que aconteceu com as ações depois da aprovação."
        action={
          before && (
            <Link href={`/acoes/plano-de-grupo/balanco?plano=${before.startYear}`} className={buttonVariants()}>
              Ver o balanço de {before.startYear}
            </Link>
          )
        }
      />,
    );
  }
  const ctx = base.plan?.year === plan.startYear ? base : await tasksContext(member, String(plan.startYear));
  const yearPlan = ctx.plan!;
  const year = plan.startYear;
  const next = plans.find((item) => item.startYear === year + 1 && item.indicators > 0);
  const areaNames = new Map(ctx.areas.map((area) => [area.id, area.short]));
  const adultNames = new Map(ctx.adults.map((adult) => [adult.id, adult.nickname ?? adult.name]));
  const [indicators, after, { tasks, checks }, changes] = await Promise.all([
    groupPlan.planIndicators(db, plan.id),
    next ? groupPlan.planIndicators(db, next.id) : [],
    yearTasks(db, groupId, plan.id),
    changesSinceApproval(db, plan, { area: (id) => areaNames.get(id), adult: (id) => adultNames.get(id) }),
  ]);
  const entries = new Map(
    tasks.map((task): [string, Entry] => {
      const result = yearResult(task, checks, yearPlan);
      const { done, total } = progress(task, checks, yearPlan);
      return [task.id, { task, result, part: result === "em_parte" ? `${done} de ${total}` : null }];
    }),
  );
  const byIndicator = tasksByIndicator(tasks, indicators);
  const linked = new Set([...byIndicator.values()].flat().map(({ task }) => task.id));
  const loose = [...entries.values()].filter(({ task }) => !linked.has(task.id));
  const open = [...entries.values()].filter(({ result }) => result === "em_aberto").length;
  const closing = plan.status === "aprovado" && member.can("acoes:revisar-acoes");
  return frame(
    <TrackingDialog context={formContext(ctx, yearPlan, member)} userId={member.user.id}>
      {closing && (
        <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <Link
            href={`/acoes/plano-de-grupo/encerrar?plano=${year}`}
            className={buttonVariants({ variant: "outline" })}
          >
            {open ? "Decidir o que está em aberto" : `Encerrar ${year}`}
          </Link>
          {open > 0 && <span className="text-muted-foreground">O ano encerra quando nada estiver em aberto.</span>}
        </p>
      )}
      <div className="grid gap-4">
        {indicators.map((indicator) => {
          const own = byIndicator.get(indicator.code)!.map(({ task }) => entries.get(task.id)!);
          const later = after.find((item) => item.code === indicator.code);
          const adjusted = changes.filter((item) => item.codes.includes(indicator.code));
          return (
            <SectionCard key={indicator.code} aria-labelledby={`balanco-${indicator.code}`}>
              <header className="border-b px-4 py-3">
                <h3
                  id={`balanco-${indicator.code}`}
                  className="m-0 grid gap-x-4 gap-y-1 text-base leading-snug font-semibold sm:grid-cols-[auto_minmax(0,1fr)]"
                  data-copy
                >
                  <span className="font-medium text-muted-foreground">
                    <CodeLabel code={indicator.code} merged={indicator.merged} />
                  </span>
                  <span className="text-pretty">{indicator.text}</span>
                </h3>
              </header>
              <div className={cn("grid gap-x-8 gap-y-4 px-4 py-3 text-sm", later && "md:grid-cols-2")}>
                <Diagnosis year={year} indicator={indicator} />
                {later && <Diagnosis year={year + 1} indicator={later} />}
              </div>
              <section aria-label={`Ações do indicador ${indicator.code}`} className="grid gap-2 border-t px-4 py-3">
                <p className="m-0 num text-sm font-semibold">
                  {own.length ? `Ações: ${summary(own)}` : "Nenhuma ação com este indicador"}
                </p>
                <Results entries={own} year={year} />
              </section>
              {adjusted.length > 0 && (
                <details className="border-t">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
                    Ajustado desde a aprovação{" "}
                    <span className="num font-normal text-muted-foreground">({adjusted.length})</span>
                  </summary>
                  <ul className="m-0 list-none divide-y border-t p-0">
                    {adjusted.map((item) => (
                      <DiffItem key={`${item.kind}:${item.id}`} item={item} year={year} codes={false} />
                    ))}
                  </ul>
                </details>
              )}
            </SectionCard>
          );
        })}
        {loose.length > 0 && (
          <SectionCard aria-label="Sem indicador do plano">
            <SectionHeader title="Sem indicador do plano">
              <SectionCount>{summary(loose)}</SectionCount>
            </SectionHeader>
            {loose.some(({ result }) => result !== "feita") && (
              <div className="px-4 py-3">
                <Results entries={loose} year={year} skip="feita" />
              </div>
            )}
          </SectionCard>
        )}
        {!tasks.length && <EmptyState title={`${year} não tem ações`} />}
      </div>
    </TrackingDialog>,
    tasks.length > 0 && `${tasks.length} ${tasks.length === 1 ? "ação" : "ações"}: ${summary([...entries.values()])}`,
  );
}
