import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { EmptyState } from "@geas/ui/components/empty-state";
import { AppHeader } from "@/components/tasks/app-header";
import { ReviewNotices } from "@/components/tasks/review-notices";
import { reviewQueue } from "@/lib/tasks/review";
import { AcoesMonthPicker } from "@/components/tasks/month-picker";
import { MonthBoard, type BoardBlock } from "@/components/tasks/month-board";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { ReportsMenu } from "@/components/tasks/reports-menu";
import { TrainingMonthCard } from "@/components/associates/training/month-card";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as catalog from "@/lib/server/tasks/catalog";
import { monthInPlan, planForMonth } from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import { TaskFilters } from "@/components/tasks/task-filters";
import * as eventsData from "@/lib/server/tasks/events";
import * as tasksData from "@/lib/server/tasks/tasks";
import { trainingMonth } from "@/lib/server/tasks/training";
import { pageSession } from "@/lib/server/session";
import { monthSlug, monthTitle, parseMonthSlug } from "@/lib/tasks/dates";
import type { TaskRow } from "@/lib/tasks/model";
import { monthBlocks, monthsWithActions, trainingGroup } from "@/lib/tasks/monthly";
import { canEditTask, canMarkTask, formAccess, lockedYearNote } from "@/lib/tasks/access";
import { MONTH_GROUPING } from "@/lib/view-cookies";

type Search = { ano?: string; minhas?: string; agrupar?: string; q?: string };

/**
 * Página do mês (a tela principal das Ações, como as páginas mensais da planilha do Programa de Grupo): as ações
 * ativas no mês, por tipo (ou por responsável), cada uma com o acompanhamento dos meses anteriores e o do mês.
 */
export default async function MonthPage({
  params,
  searchParams,
}: {
  params: Promise<{ mes: string }>;
  searchParams: Promise<Search>;
}) {
  const [{ mes }, search] = await Promise.all([params, searchParams]);
  const month = parseMonthSlug(mes);
  if (!month) notFound();
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const plans = await catalog.plans(member.db, member.groupId);
  const primary = planForMonth(plans, month);
  const ctx = await tasksContext(member, primary ? String(primary.year) : null);
  const plan = ctx.plan;
  const monthPlans = plans.filter((candidate) => monthInPlan(candidate, month));
  const path = `/acoes/mes/${mes}`;
  if (!plan) {
    return (
      <div className="shell">
        <AppHeader current={path} member={member} />
        <PageBody>
          <PageHeader
            title={`Acompanhamento – ${monthTitle(month)}`}
            crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Acompanhamento" }]}
          />
          <NoPlan canManage={member.can("acoes:planejar")} />
        </PageBody>
      </div>
    );
  }
  const [allTasks, checks, filtered, otherEvents, training] = await Promise.all([
    tasksData.list(member.db, member.groupId),
    tasksData.checks(member.db, member.groupId, {}),
    search.q?.trim()
      ? tasksData.list(member.db, member.groupId, { planIds: monthPlans.map((owner) => owner.id), q: search.q })
      : null,
    Promise.all(
      monthPlans
        .filter((owner) => owner.id !== plan.id)
        .map((owner) => eventsData.list(member.db, member.groupId, { planId: owner.id })),
    ),
    trainingMonth(member, month, ctx.today, { q: search.q, onlyMine: search.minhas === "1" }),
  ]);
  const hasTraining = training.carried.length + training.current.length + training.history.length > 0;
  const months = monthsWithActions(allTasks, checks, plans);
  const onlyMine = search.minhas === "1";
  // por responsável é o padrão (como o Doc 04); vale o da URL (um link), senão o último escolhido no aparelho
  const byResponsible = (search.agrupar ?? (await cookies()).get(MONTH_GROUPING.name)?.value) !== "tipo";
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const canMark = (task: TaskRow) => canMarkTask(member, task);
  const canEdit = (task: TaskRow) => canEditTask(member, task);
  const blocks: BoardBlock[] = monthBlocks({
    tasks: filtered ?? allTasks,
    checks,
    plans: monthPlans,
    month,
    today: ctx.today,
    sectionName: (id) => sectionName.get(id) ?? "Seção",
    branchOf: ctx.branchOf,
    groupRowColor: ctx.groupRowColor,
    scouterBranchOf: ctx.scouterBranchOf,
    service: ctx.service,
    areaRank: ctx.areaRank,
    onlyMine,
    byResponsible,
    pinned: hasTraining ? trainingGroup(ctx.areas, ctx.areaRank) : undefined,
  }).map((block) => ({
    key: block.key,
    label: block.label,
    pinned: block.pinned,
    byResponsible: block.byResponsible,
    cards: block.cards.map((card) => ({ ...card, canMark: canMark(card.task), canEdit: canEdit(card.task) })),
  }));

  const query = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(
      Object.entries({ ...search, ano: undefined, ...changes }).filter(([, v]) => typeof v === "string" && v) as [
        string,
        string,
      ][],
    );
    const text = params.toString();
    return text ? `?${text}` : "";
  };
  const title = `Acompanhamento – ${monthTitle(month)}`;
  // a confirmar e para revisar do plano do mês (050)
  const queue = reviewQueue({
    tasks: allTasks.filter((task) => task.planId === plan.id),
    events: ctx.events,
    checks: checks.filter((check) => allTasks.some((task) => task.id === check.taskId && task.planId === plan.id)),
    today: ctx.today,
    commemorative: new Set(ctx.organizers.filter((o) => o.commemorative).map((o) => o.id)),
    sectionName: () => "",
    canReview: member.can("acoes:revisar-acoes"),
  });
  const context = {
    plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
    superSaturdays: ctx.superSaturdays,
    ...formAccess(member, plan.status),
  };

  return (
    <div className="shell">
      <AppHeader current={path} member={member} />
      <PageBody>
        <PageHeader
          title={title}
          crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Acompanhamento" }, { label: monthTitle(month) }]}
          actions={
            <>
              <AcoesMonthPicker month={month} months={months} query={query({})} />
              <ReportsMenu
                query={{
                  mes: query({ mes: monthSlug(month), agrupar: byResponsible ? null : "tipo" }).slice(1),
                  programa: `ano=${plan.year}`,
                  continuas: `ano=${plan.year}`,
                }}
              />
              {primary && (
                <NewTaskButton
                  context={context}
                  label={monthPlans.length > 1 ? `Novo · Plano ${plan.year}` : undefined}
                />
              )}
            </>
          }
          description={[
            plan.status !== "encerrado" &&
              (member.can("acoes:marcar-minhas")
                ? "Selecione uma célula para registrar o resultado, a data de realização ou uma observação."
                : "Você pode consultar o acompanhamento."),
            lockedYearNote(member, plan),
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <TaskFilters
            groupParam="agrupar"
            remembered={{ cookie: MONTH_GROUPING, value: byResponsible ? "responsavel" : "tipo" }}
            groupings={[
              { value: "responsavel", label: "Responsável" },
              { value: "tipo", label: "Tipo" },
            ]}
            specials={
              <ReviewNotices
                year={plan.year}
                toConfirm={queue.confirmEvents.length + queue.confirmChecks.length}
                toReview={queue.toReview.length}
              />
            }
          />
        </PageHeader>
        {(onlyMine || search.q?.trim()) && !hasTraining && blocks.every((block) => block.cards.length === 0) ? (
          <div className="surface">
            <EmptyState
              title="Nenhuma ação com esses filtros neste mês."
              description="Ajuste ou limpe os filtros para ampliar a busca."
            />
          </div>
        ) : (
          <MonthBoard
            canReview={member.can("acoes:revisar-acoes")}
            userId={member.user.id}
            blocks={blocks}
            context={context}
            plans={monthPlans}
            events={[...ctx.events, ...otherEvents.flat()]}
            canCreate={Boolean(primary) && context.creates.length > 0 && !byResponsible}
            training={
              hasTraining ? (
                <TrainingMonthCard
                  key={month}
                  rows={training}
                  month={month}
                  canMark={member.can("formacao:editar")}
                  canOpenTraining={member.can("formacao:ver")}
                  userId={member.user.id}
                />
              ) : undefined
            }
          />
        )}
      </PageBody>
    </div>
  );
}
