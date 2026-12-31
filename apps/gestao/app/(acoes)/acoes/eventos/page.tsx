import type { ReactNode } from "react";
import { PageBody, PageHeader } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { IconAlertTriangle } from "@tabler/icons-react";
import { ClearParams } from "@/components/shell/clear-params";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { EventFilters } from "@/components/tasks/event-filters";
import { EventsTable, type EventLine } from "@/components/tasks/events-table";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { TrackingDialog } from "@/components/tasks/tracking-dialog";
import { PlanSelect } from "@/components/tasks/plan-select";
import { isIsoDate } from "@/lib/finance/export/period";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { taskPendingFields, type EventRow, type TaskRow } from "@/lib/tasks/model";
import { searchTerms } from "@/lib/inventory/search";
import { eventMatches } from "@/lib/tasks/search";
import { canCancelEvent, canEditEvent, canEditTask, formAccess, lockedYearNote } from "@/lib/tasks/access";

export const metadata = { title: "Eventos" };

/**
 * Eventos do Programa de Grupo numa lista só, por data: os do grupo e os de outros órgãos (Distrito, Região, Nacional,
 * cursos), com o órgão, o prazo de inscrição (quando houver) e a ação que acompanha cada um.
 */
export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{
    ano?: string;
    q?: string;
    orgao?: string | string[];
    de?: string;
    ate?: string;
    definir?: string;
    conversa?: string;
  }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  // outro ano mantém busca, órgãos e "a definir"; o período De/Até é do ano que se estava vendo
  const yearHref = (year: number) => {
    const next = new URLSearchParams({ ano: String(year) });
    if (search.q) next.set("q", search.q);
    for (const organizer of [search.orgao ?? []].flat()) next.append("orgao", organizer);
    if (search.definir === "1") next.set("definir", "1");
    return `/acoes/eventos?${next}`;
  };
  // ano à esquerda, "Novo" (principal) por último: a mesma ordem das outras telas das Ações
  const headerWith = (primary?: ReactNode, filters?: ReactNode) => (
    <PageHeader
      title="Eventos"
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Eventos" }]}
      description={[
        "Eventos do grupo e de outros órgãos, em ordem de data.",
        ctx.plan && lockedYearNote(member, ctx.plan),
      ]
        .filter(Boolean)
        .join(" ")}
      actions={
        <>
          <PlanSelect plans={ctx.plans} current={ctx.plan?.year ?? null} href={yearHref} />
          {primary}
        </>
      }
    >
      {filters}
    </PageHeader>
  );
  const header = headerWith();
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/eventos" member={member} />
        <PageBody>
          {header}
          <NoPlan canManage={member.can("acoes:planejar")} />
        </PageBody>
      </div>
    );
  }
  const query = typeof search.q === "string" ? search.q.trim() : "";
  const terms = searchTerms(query);
  const requestedOrganizers = new Set(typeof search.orgao === "string" ? [search.orgao] : search.orgao);
  const organizerIds = ctx.organizers.filter(({ id }) => requestedOrganizers.has(id)).map(({ id }) => id);
  const from = isIsoDate(search.de) ? search.de : "";
  const to = isIsoDate(search.ate) ? search.ate : "";
  const invalidRange = Boolean(from && to && from > to);
  const toDefine = search.definir === "1";
  const filtered = Boolean(query || organizerIds.length || from || to || toDefine);
  const tasks = await tasksData.list(member.db, member.groupId, { eventIds: ctx.events.map(({ id }) => id) });
  const tasksByEvent = new Map<string, TaskRow[]>();
  for (const t of tasks)
    if (t.eventId) {
      const linked = tasksByEvent.get(t.eventId);
      if (linked) linked.push(t);
      else tasksByEvent.set(t.eventId, [t]);
    }
  const commemorative = new Set(ctx.organizers.filter((o) => o.commemorative).map((o) => o.id));
  const canDeleteAction = (task: TaskRow) => canEditTask(member, task);
  // "a definir" do evento soma o que está a definir no evento (data, horário, local, tema) e na ação que o acompanha
  // (responsável, data): o mesmo critério da lista de Ações, que herda os campos do evento
  const trackingOf = (event: EventRow) => (tasksByEvent.get(event.id) ?? []).find((t) => t.kind === "evento");
  const isPending = (event: EventRow) => {
    if (event.outcome === "cancelado") return false;
    const task = trackingOf(event);
    return task ? taskPendingFields(task).size > 0 : event.pendingFields.length > 0;
  };
  const pendingCount = ctx.events.filter(isPending).length;
  const rows: EventLine[] = [...ctx.events]
    .filter((event) => {
      if (toDefine && !isPending(event)) return false;
      if (organizerIds.length && !organizerIds.includes(event.organizerId)) return false;
      if (!invalidRange && (from || to)) {
        const dates = event.parts.length ? event.parts : [event, ...event.alternatives];
        if (!dates.some(({ startsOn, endsOn }) => (!from || (endsOn ?? startsOn) >= from) && (!to || startsOn <= to)))
          return false;
      }
      return eventMatches(event, terms);
    })
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
    .map((e) => {
      const linked = tasksByEvent.get(e.id) ?? [];
      const task = linked.find((t) => t.kind === "evento") ?? null;
      return {
        ...e,
        task,
        linkedActions: linked
          .filter((t) => t.id !== task?.id)
          .map((t) => ({ id: t.id, title: t.title, canDelete: canDeleteAction(t) })),
        past: (e.endsOn ?? e.startsOn) < ctx.today && !commemorative.has(e.organizerId),
        canEdit: canEditEvent(member, { ...e, mine: linked.some((t) => t.mine) }),
        canCancel: canCancelEvent(member, e.planStatus),
        canDeleteTracking: Boolean(task && canDeleteAction(task)),
      };
    });
  const context = {
    plan: ctx.plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
    superSaturdays: ctx.superSaturdays,
    origins: ctx.origins,
    ...formAccess(member, ctx.plan.status),
  };
  return (
    <div className="shell">
      <AppHeader current="/acoes/eventos" member={member} />
      <PageBody>
        {headerWith(
          <NewTaskButton context={context} defaultKind="evento" />,
          <EventFilters
            key={ctx.plan.year}
            organizers={ctx.organizers}
            specials={
              (toDefine || pendingCount > 0) && (
                <AttentionLink
                  href={`/acoes/eventos?${new URLSearchParams(
                    Object.entries({ ...search, definir: toDefine ? undefined : "1" }).flatMap(([key, value]) =>
                      (Array.isArray(value) ? value : value ? [value] : []).map((v) => [key, v]),
                    ),
                  )}`}
                  icon={<IconAlertTriangle aria-hidden />}
                  active={toDefine}
                  title={toDefine ? "Mostrar todos" : "Eventos com data, local, tema ou responsável ainda a definir"}
                >
                  {pendingCount} a definir
                </AttentionLink>
              )
            }
          />,
        )}
        <TrackingDialog
          context={context}
          userId={member.user.id}
          initialEventId={ctx.events.find((event) => event.id === search.conversa)?.id}
        >
          {search.conversa && <ClearParams names={["conversa"]} />}
          <EventsTable
            events={rows}
            context={context}
            organizers={ctx.organizers}
            canCreate={context.creates.includes("evento")}
            canFlag={member.can("acoes:criar") && ctx.plan?.status !== "encerrado"}
            canReview={member.can("acoes:revisar-acoes")}
            showRegistration={rows.some((e) => e.registrationUntil)}
            filtered={filtered}
          />
        </TrackingDialog>
      </PageBody>
    </div>
  );
}
