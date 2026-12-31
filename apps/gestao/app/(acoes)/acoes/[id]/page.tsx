import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { Link } from "@geas/ui/components/link";
import { LastListLink } from "@/components/shell/last-list";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { DeleteTaskButton } from "@/components/tasks/delete-task-button";
import { Conversation } from "@/components/tasks/conversation";
import { MonthBoard } from "@/components/tasks/month-board";
import { TaskMotives } from "@/components/tasks/task-motives";
import { getSession, pageSession } from "@/lib/server/session";
import { motivesOf } from "@/lib/server/tasks/card";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { neighbours } from "@/lib/server/tasks/year-end";
import { monthOf } from "@/lib/tasks/dates";
import { eventDatesLabel, eventThemeLabel } from "@/lib/tasks/labels";
import { TASK_CADENCE_LABELS, TASK_KIND_LABELS } from "@/lib/tasks/model";
import { monthCard } from "@/lib/tasks/monthly";
import { indexChecks, planEndMonth } from "@/lib/tasks/periods";
import { canEditTask, cardAccess, formAccess } from "@/lib/tasks/access";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Uma leitura por requisição, para o título e a página. */
const loadTask = cache(tasksData.get);

/** Aba do navegador com o nome do registro: várias abertas ficam identificáveis. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const task = member && UUID.test(id) ? await loadTask(member.db, member.groupId, id) : null;
  return { title: task?.title ?? "Ação" };
}

/** Uma ação com todo o acompanhamento do ano (todos os meses, seções ou a marca única). */
export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const task = await loadTask(member.db, member.groupId, id);
  if (!task) notFound();
  const ctx = await tasksContext(member, String(task.planYear));
  const plan = ctx.plan;
  if (!plan) notFound();
  const [checks, motives, years] = await Promise.all([
    tasksData.checks(member.db, member.groupId, { taskIds: [task.id] }),
    motivesOf(member, task),
    neighbours(member.db, task.id),
  ]);
  const index = indexChecks(checks);
  const current = monthOf(ctx.today);
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const canEdit = canEditTask(member, task);
  const card = {
    ...monthCard({
      task,
      month: planEndMonth(plan),
      checks: index,
      plan,
      today: ctx.today,
      sectionName: (sid) => sectionName.get(sid) ?? "Seção",
      branchOf: ctx.branchOf,
      groupRowColor: ctx.groupRowColor,
      scouterBranchOf: ctx.scouterBranchOf,
      currentMonth: current,
      service: ctx.service,
      serviceLabel: false,
    }),
    ...cardAccess(member, task),
  };
  const event = task.eventId ? ctx.events.find((e) => e.id === task.eventId) : null;
  const context = {
    plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
    superSaturdays: ctx.superSaturdays,
    origins: ctx.origins,
    ...formAccess(member, plan.status),
  };
  return (
    <div className="shell">
      <AppHeader current={`/acoes/${task.id}`} member={member} />
      <PageBody>
        <PageHeader
          title={task.title}
          crumbs={[
            { label: "Ações", href: "/acoes" },
            { label: "Lista", render: <LastListLink scope="acoes">Lista</LastListLink> },
            { label: task.short ?? task.title },
          ]}
          actions={canEdit ? <DeleteTaskButton taskId={task.id} title={task.title} /> : undefined}
          description={
            <>
              {TASK_KIND_LABELS[task.kind]} · {TASK_CADENCE_LABELS[task.cadence].toLowerCase()} · {plan.title}
              {event && (
                <>
                  {" · evento "}
                  <Link
                    href={`/acoes/eventos?ano=${plan.year}#evento-${event.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {[event.title, eventThemeLabel(event.theme, event.pendingFields)].filter(Boolean).join(" · ")} (
                    {eventDatesLabel(event, plan.year)})
                  </Link>
                </>
              )}
              {years.before && (
                <>
                  {" · "}
                  <Link href={`/acoes/${years.before.id}`} className="font-medium text-primary hover:underline">
                    veio de {years.before.year}
                  </Link>
                </>
              )}
              {years.after && (
                <>
                  {" · "}
                  <Link href={`/acoes/${years.after.id}`} className="font-medium text-primary hover:underline">
                    continua em {years.after.year}
                  </Link>
                </>
              )}
            </>
          }
        />
        <MonthBoard
          canReview={member.can("acoes:revisar-acoes")}
          userId={member.user.id}
          blocks={[{ label: "Acompanhamento", cards: [card] }]}
          context={context}
          canCreate={false}
          deleteToList
          showOpen={false}
        />
        <TaskMotives motives={motives} year={plan.year} />
        <Conversation target={{ taskId: task.id }} />
      </PageBody>
    </div>
  );
}
