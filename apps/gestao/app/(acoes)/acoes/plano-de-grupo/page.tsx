import { PageBody } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { GoalsBoard } from "@/components/tasks/group-plan/goals-board";
import { GroupPlanHeader } from "@/components/tasks/group-plan/plan-header";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import * as tasksData from "@/lib/server/tasks/tasks";
import { actionMonth, canEditPlan, chooseGroupPlan } from "@/lib/tasks/group-plan";
import { diffPlans } from "@/lib/tasks/group-plan-diff";
import { responsiblesLabel, taskDateLabel, taskFill } from "@/lib/tasks/labels";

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
  const yearPlan = ctx.plan?.year === plan.startYear ? ctx.plan : null;
  const previous = plans.find((item) => item.startYear < plan.startYear);
  const [indicators, goals, before, tasks, versions] = await Promise.all([
    groupPlan.planIndicators(db, plan.id),
    groupPlan.goals(db, plan.id),
    previous ? groupPlan.planIndicators(db, previous.id) : [],
    yearPlan ? tasksData.list(db, groupId, { planId: yearPlan.id }) : [],
    groupPlan.versions(db, plan.id),
  ]);
  // desde a primeira aprovação (a do Indaba)
  const first = versions.at(-1);
  const [approved, now] = first
    ? await Promise.all([groupPlan.versionContent(db, plan.id, first.id), groupPlan.snapshot(db, plan.id)])
    : [null, null];
  const areaNames = new Map(ctx.areas.map((area) => [area.id, area.short]));
  const changes =
    approved && now
      ? diffPlans(approved, now, plan.startYear, { area: (id) => areaNames.get(id), adult: () => "" })
      : [];
  // códigos antigos unidos a outro (070 no 069) contam para o que os uniu
  const main = new Map(indicators.flatMap((item) => [item.code, ...item.merged].map((code) => [code, item.code])));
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
          description={`${count(indicators.length, "indicador", "indicadores")} · ${count(goals.length, "meta", "metas")}`}
        />
        {indicators.length > 0 ? (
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
            changed={changes.filter((item) => item.op !== "saiu").map((item) => `${item.kind}:${item.id}`)}
            tasks={tasks.flatMap((task) => {
              const codes = task.origins.flatMap((o) => (o.kind === "indicador" ? (main.get(o.code) ?? []) : []));
              return codes.length
                ? [
                    {
                      id: task.id,
                      title: task.title,
                      responsibles: responsiblesLabel(task.responsibles),
                      fill: taskFill(task.responsibles, ctx.branchOf, ctx.scouterBranchOf),
                      month: actionMonth(task, plan.startYear),
                      due: taskDateLabel(task, plan.startYear),
                      codes: [...new Set(codes)],
                    },
                  ]
                : [];
            })}
            taskContext={
              yearPlan && member.can("acoes:criar")
                ? {
                    plan: yearPlan,
                    areas: ctx.areas,
                    adults: ctx.adults,
                    sections: ctx.sections,
                    events: ctx.events,
                    organizers: ctx.organizers,
                    today: ctx.today,
                    superSaturdays: ctx.superSaturdays,
                    canManagePlan: member.can("acoes:planejar"),
                  }
                : null
            }
            hasYearPlan={!!yearPlan}
            areas={ctx.areas.map(({ id, name, short }) => ({ id, name, short }))}
            today={ctx.today}
            canEdit={canEditPlan(member.can, plan.status)}
            canPlan={member.can("acoes:planejar")}
          />
        ) : (
          <EmptyState
            title="Nenhum indicador no plano"
            description="Escolha os indicadores em Ajustar indicadores, no menu do plano."
          />
        )}
      </PageBody>
    </div>
  );
}
