import { PageBody } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { GoalsBoard } from "@/components/tasks/group-plan/goals-board";
import { GroupPlanHeader } from "@/components/tasks/group-plan/plan-header";
import { TrackingDialog } from "@/components/tasks/tracking-dialog";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import * as tasksData from "@/lib/server/tasks/tasks";
import { formAccess } from "@/lib/tasks/access";
import { actionMonth, canEditPlan, chooseGroupPlan, tasksByIndicator } from "@/lib/tasks/group-plan";
import { diffPlans } from "@/lib/tasks/group-plan-diff";
import { responsiblesLabel, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import { indexChecks, taskState } from "@/lib/tasks/periods";

const count = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

/** O Plano de Grupo de um ano: por indicador, o diagnóstico, as metas (trienais) e as ações do ano. */
export default async function GroupPlanPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const plans = await groupPlan.plans(db, groupId);
  const base = await tasksContext(member, search.plano);
  const plan = chooseGroupPlan(plans, base.today, Number(search.plano) || null);
  if (!plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/plano-de-grupo" member={member} />
        <PageBody>
          <GroupPlanHeader tab="plano" member={member} plans={plans} plan={null} changes={0} />
          <EmptyState
            title="Nenhum Plano de Grupo"
            description={
              member.can("acoes:planejar")
                ? "Escolha os indicadores do ano e depois escreva o diagnóstico, as metas e as ações."
                : "Quem planeja as Ações pode criar o plano."
            }
            action={
              member.can("acoes:planejar") ? (
                <Link href="/acoes/plano-de-grupo/novo" className={buttonVariants()}>
                  Criar plano
                </Link>
              ) : undefined
            }
          />
        </PageBody>
      </div>
    );
  }
  const ctx = base.plan?.year === plan.startYear ? base : await tasksContext(member, String(plan.startYear));
  const yearPlan = ctx.plan!;
  const previous = plans.find((item) => item.startYear < plan.startYear && item.indicators > 0);
  const [indicators, goals, before, tasks, marks, versions] = await Promise.all([
    groupPlan.planIndicators(db, plan.id),
    groupPlan.goals(db, plan.id),
    previous ? groupPlan.planIndicators(db, previous.id) : [],
    tasksData.list(db, groupId, { planId: plan.id }),
    tasksData.checks(db, groupId, { planId: plan.id }),
    groupPlan.versions(db, plan.id),
  ]);
  // desde a primeira aprovação (a do Indaba)
  const first = versions.at(-1);
  const sides = first && (await groupPlan.comparison(db, plan.id, versions, first));
  const areaNames = new Map(ctx.areas.map((area) => [area.id, area.short]));
  const adultNames = new Map(ctx.adults.map((adult) => [adult.id, adult.name]));
  const changes = sides
    ? diffPlans(sides.before, sides.after, plan.startYear, {
        area: (id) => areaNames.get(id),
        adult: (id) => adultNames.get(id),
      })
    : [];
  const linked = new Map(
    [...tasksByIndicator(tasks, indicators).values()].flat().map((entry) => [entry.task.id, entry]),
  );
  const checks = indexChecks(marks);
  const taskContext = {
    plan: yearPlan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
    superSaturdays: ctx.superSaturdays,
    origins: ctx.origins,
    ...formAccess(member, yearPlan.status),
  };
  const board = (
    <TrackingDialog context={taskContext} userId={member.user.id}>
      <GoalsBoard
        key={plan.id}
        plan={plan}
        indicators={indicators}
        goals={goals}
        previous={
          previous && {
            year: previous.startYear,
            answers: before.map(({ code, answer, situation }) => ({ code, answer, situation })),
          }
        }
        changed={changes
          .filter((item) => item.op !== "saiu")
          .map((item) => (item.taskId ? `acao:${item.taskId}` : `${item.kind}:${item.id}`))}
        tasks={[...linked.values()].map(({ task, codes }) => ({
          id: task.id,
          title: task.title,
          responsibles: responsiblesLabel(task.responsibles),
          fill: taskFill(task.responsibles, ctx.branchOf, ctx.scouterBranchOf),
          month: actionMonth(task, plan.startYear),
          due: taskDateLabel(task, plan.startYear),
          codes,
          state: taskState(task, checks, yearPlan, ctx.today),
        }))}
        taskContext={taskContext}
        areas={ctx.areas.map(({ id, name, short }) => ({ id, name, short }))}
        today={ctx.today}
        canEdit={canEditPlan(member.can, plan.status)}
      />
    </TrackingDialog>
  );
  return (
    <div className="shell">
      <AppHeader current="/acoes/plano-de-grupo" member={member} />
      <PageBody>
        <GroupPlanHeader
          tab="plano"
          member={member}
          plans={plans}
          plan={plan}
          changes={changes.length}
          description={
            indicators.length > 0 &&
            `${count(indicators.length, "indicador", "indicadores")} · ${count(goals.length, "meta", "metas")}`
          }
        />
        {indicators.length > 0 ? (
          board
        ) : (
          <EmptyState
            title={`${plan.startYear} ainda não tem Plano de Grupo`}
            description={
              canEditPlan(member.can, plan.status)
                ? "Escolha os indicadores do ano e depois escreva o diagnóstico e as metas. As ações já cadastradas entram pelos indicadores da origem."
                : "As ações e os eventos do ano estão no Acompanhamento e no Calendário."
            }
            action={
              canEditPlan(member.can, plan.status) ? (
                <Link href={`/acoes/plano-de-grupo/novo?ano=${plan.startYear}`} className={buttonVariants()}>
                  Escolher indicadores
                </Link>
              ) : undefined
            }
          />
        )}
      </PageBody>
    </div>
  );
}
