import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { EventsTable, type EventLine } from "@/components/tasks/events-table";
import { NoPlan } from "@/components/tasks/no-plan";
import { PlanSelect } from "@/components/tasks/plan-select";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";

type Tab = "grupo" | "outros" | "inscricoes";
const TABS: { tab: Tab; label: string }[] = [
  { tab: "grupo", label: "Do grupo" },
  { tab: "outros", label: "Outros órgãos" },
  { tab: "inscricoes", label: "Inscrições" },
];

/**
 * Eventos do Programa de Grupo: os do grupo, os de outros órgãos (Distrito, Região, Nacional, cursos) e os que têm
 * prazo de inscrição para acompanhar. Cada um com as ações que o acompanham (preparação, inscrições).
 */
export default async function EventsPage({ searchParams }: { searchParams: Promise<{ ano?: string; aba?: string }> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  const tab: Tab = search.aba === "outros" || search.aba === "inscricoes" ? search.aba : "grupo";
  const year = search.ano ? `&ano=${search.ano}` : "";
  const header = (
    <PageHeader
      title="Eventos"
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Eventos" }]}
      tabs={
        <SectionTabs
          label="Eventos"
          tabs={TABS.map((t) => ({
            href: `/acoes/eventos?aba=${t.tab}${year}`,
            label: t.label,
            active: t.tab === tab,
          }))}
        />
      }
      description={
        tab === "inscricoes"
          ? "Eventos com prazo de inscrição, do mais próximo ao mais distante."
          : tab === "outros"
            ? "Eventos de outros órgãos que o grupo acompanha (cursos, encontros, aniversários de grupos)."
            : "Atividades do grupo no ano."
      }
      actions={
        <PlanSelect
          plans={ctx.plans}
          current={ctx.plan?.year ?? null}
          href={(y) => `/acoes/eventos?aba=${tab}&ano=${y}`}
        />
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
  const rows: EventLine[] = ctx.events
    .filter((e) => (tab === "inscricoes" ? e.registrationUntil !== null : tab === "outros" ? e.external : !e.external))
    .sort((a, b) =>
      tab === "inscricoes"
        ? (a.registrationUntil ?? "").localeCompare(b.registrationUntil ?? "")
        : a.startsOn.localeCompare(b.startsOn),
    )
    .map((e) => ({
      ...e,
      taskCount: counts.get(e.id) ?? 0,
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
          showRegistration={tab !== "grupo"}
        />
      </PageBody>
    </div>
  );
}
