import { notFound } from "next/navigation";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { AppHeader } from "@/components/tasks/app-header";
import { MonthPicker } from "@/components/tasks/month-picker";
import { MonthBoard, type BoardBlock } from "@/components/tasks/month-board";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { ReportsMenu } from "@/components/tasks/reports-menu";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as catalog from "@/lib/server/tasks/catalog";
import { monthInPlan, planForMonth } from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import { TaskFilters } from "@/components/tasks/task-filters";
import * as eventsData from "@/lib/server/tasks/events";
import * as tasksData from "@/lib/server/tasks/tasks";
import { pageSession } from "@/lib/server/session";
import { monthSlug, monthTitle, parseMonthSlug } from "@/lib/tasks/dates";
import type { TaskRow } from "@/lib/tasks/model";
import { monthBlocks, monthsWithActions } from "@/lib/tasks/monthly";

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
          <NoPlan canManage={member.tasks.canReview} year={Number(month.slice(0, 4))} />
        </PageBody>
      </div>
    );
  }
  const [allTasks, checks, filtered, otherEvents] = await Promise.all([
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
  ]);
  const months = monthsWithActions(allTasks, checks, plans);
  const onlyMine = search.minhas === "1";
  const byResponsible = search.agrupar === "responsavel";
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const canMark = (task: TaskRow) => member.tasks.canReview || (member.tasks.canWrite && task.mine);
  const canEdit = (task: TaskRow) =>
    member.tasks.canReview || (member.tasks.canWrite && (task.mine || task.createdBy === member.user.id));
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
    onlyMine,
    byResponsible,
  }).map((block) => ({
    label: block.label,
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
  const context = {
    plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
  };

  return (
    <div className="shell">
      <AppHeader current={path} member={member} />
      <PageBody>
        <PageHeader
          title={title}
          crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Acompanhamento" }, { label: monthTitle(month) }]}
          tabs={
            <SectionTabs
              label="Agrupar"
              tabs={[
                { href: `${path}${query({ agrupar: null })}`, label: "Por tipo", active: !byResponsible },
                {
                  href: `${path}${query({ agrupar: "responsavel" })}`,
                  label: "Por responsável",
                  active: byResponsible,
                },
              ]}
            />
          }
          actions={
            <>
              <MonthPicker month={month} months={months} query={query({})} />
              <ReportsMenu
                query={{
                  mes: query({ mes: monthSlug(month) }).slice(1),
                  programa: `ano=${plan.year}`,
                  continuas: `ano=${plan.year}`,
                }}
              />
              {primary && member.tasks.canWrite && (
                <NewTaskButton
                  context={context}
                  label={monthPlans.length > 1 ? `Nova ação · Plano ${plan.year}` : undefined}
                />
              )}
            </>
          }
          description={
            member.tasks.canWrite
              ? "Selecione uma célula para registrar o resultado, a data de realização ou uma observação."
              : "Você pode consultar o acompanhamento."
          }
        >
          <TaskFilters />
        </PageHeader>
        {(onlyMine || search.q?.trim()) && blocks.every((block) => block.cards.length === 0) ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma ação encontrada neste mês. Ajuste ou limpe os filtros para ampliar a busca.
          </p>
        ) : (
          <MonthBoard
            blocks={blocks}
            context={context}
            plans={monthPlans}
            events={[...ctx.events, ...otherEvents.flat()]}
            canCreate={Boolean(primary) && member.tasks.canWrite && !byResponsible}
          />
        )}
      </PageBody>
    </div>
  );
}
