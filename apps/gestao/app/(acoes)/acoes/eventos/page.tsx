import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { EventsTable, type EventLine } from "@/components/tasks/events-table";
import { NoPlan } from "@/components/tasks/no-plan";
import { PlanSelect } from "@/components/tasks/plan-select";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";

/**
 * Eventos do Programa de Grupo numa lista só, por data: os do grupo e os de outros órgãos (Distrito, Região, Nacional,
 * cursos), com o órgão, o prazo de inscrição (quando houver) e a ação que acompanha cada um.
 */
export default async function EventsPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  const header = (
    <PageHeader
      title="Eventos"
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Eventos" }]}
      description="Eventos do grupo e de outros órgãos, em ordem de data."
      actions={
        <PlanSelect plans={ctx.plans} current={ctx.plan?.year ?? null} href={(y) => `/acoes/eventos?ano=${y}`} />
      }
    />
  );
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/eventos" member={member} />
        <PageBody>
          {header}
          <NoPlan canManage={member.tasks.canReview} year={Number(ctx.today.slice(0, 4)) + 1} />
        </PageBody>
      </div>
    );
  }
  const tasks = await tasksData.list(member.db, member.groupId, { planId: ctx.plan.id });
  const counts = new Map<string, number>();
  const mineByEvent = new Set<string>();
  for (const t of tasks)
    if (t.eventId) {
      counts.set(t.eventId, (counts.get(t.eventId) ?? 0) + 1);
      if (t.mine) mineByEvent.add(t.eventId);
    }
  const commemorative = new Set(ctx.organizers.filter((o) => o.commemorative).map((o) => o.id));
  const rows: EventLine[] = [...ctx.events]
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((e) => ({
      ...e,
      taskCount: counts.get(e.id) ?? 0,
      task: tasks.find((t) => t.kind === "evento" && t.eventId === e.id) ?? null,
      past: (e.endsOn ?? e.startsOn) < ctx.today && !commemorative.has(e.organizerId),
      canEdit:
        member.tasks.canReview || (member.tasks.canWrite && (e.createdBy === member.user.id || mineByEvent.has(e.id))),
    }));
  const context = {
    plan: ctx.plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
  };
  return (
    <div className="shell">
      <AppHeader current="/acoes/eventos" member={member} />
      <PageBody>
        {header}
        <EventsTable
          events={rows}
          context={context}
          organizers={ctx.organizers}
          canCreate={member.tasks.canWrite}
          showRegistration={rows.some((e) => e.registrationUntil)}
        />
      </PageBody>
    </div>
  );
}
