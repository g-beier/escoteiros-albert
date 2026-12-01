import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { DeleteTaskButton } from "@/components/tasks/delete-task-button";
import { MonthBoard } from "@/components/tasks/month-board";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { monthHeading, monthOf, shortRange } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import { TASK_CADENCE_LABELS, TASK_KIND_LABELS } from "@/lib/tasks/model";
import { indexChecks, planEndMonth, rowsFor, taskState } from "@/lib/tasks/periods";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Uma ação com todo o acompanhamento do ano (todos os meses, seções ou a marca única). */
export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const task = await tasksData.get(member.db, member.groupId, id);
  if (!task) notFound();
  const ctx = await tasksContext(member, String(task.planYear));
  const plan = ctx.plan;
  if (!plan) notFound();
  const checks = await tasksData.checks(member.db, member.groupId, { taskIds: [task.id] });
  const index = indexChecks(checks);
  const current = monthOf(ctx.today);
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const canEdit = member.tasks.canReview || (member.tasks.canWrite && (task.mine || task.createdBy === member.user.id));
  const card = {
    task,
    fill: taskFill(task.responsibles, ctx.branchOf),
    responsible: responsiblesLabel(task.responsibles),
    date: taskDateLabel(task, plan.year),
    origin: originsLabel(task.origins),
    rows: rowsFor(task, planEndMonth(plan), index, plan).map((row) => ({
      key: `${row.period ?? ""}|${row.sectionId ?? ""}`,
      label: row.period
        ? monthHeading(row.period, row.period < `${plan.year}-01-01`)
        : row.sectionId
          ? (sectionName.get(row.sectionId) ?? "Seção")
          : "Feita",
      period: row.period,
      sectionId: row.sectionId,
      check: row.check ?? null,
      current: row.period ? row.period === current : true,
    })),
    canMark: member.tasks.canReview || (member.tasks.canWrite && task.mine),
    canEdit,
    state: taskState(task, index, plan, ctx.today),
  };
  const event = task.eventId ? ctx.events.find((e) => e.id === task.eventId) : null;
  const context = {
    plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    today: ctx.today,
  };
  return (
    <div className="shell">
      <AppHeader current={`/acoes/${task.id}`} member={member} />
      <PageBody>
        <PageHeader
          title={task.title}
          crumbs={[
            { label: "Ações", href: "/acoes" },
            { label: "Lista", href: "/acoes/lista" },
            { label: task.short ?? task.title },
          ]}
          actions={canEdit ? <DeleteTaskButton taskId={task.id} title={task.title} back="/acoes/lista" /> : undefined}
          description={
            <>
              {TASK_KIND_LABELS[task.kind]} · {TASK_CADENCE_LABELS[task.cadence].toLowerCase()} · {plan.title}
              {event && (
                <>
                  {" · evento "}
                  <Link href="/acoes/eventos" className="font-medium text-primary hover:underline">
                    {event.title} ({shortRange(event.startsOn, event.endsOn, plan.year)})
                  </Link>
                </>
              )}
              {task.notes && <span className="mt-1 block whitespace-pre-line">{task.notes}</span>}
            </>
          }
        />
        <MonthBoard blocks={[{ label: "Acompanhamento", cards: [card] }]} context={context} canCreate={false} />
      </PageBody>
    </div>
  );
}
