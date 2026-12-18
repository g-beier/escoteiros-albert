import type { ReactNode } from "react";
import Form from "next/form";
import { PageBody, PageHeader } from "@geas/ui";
import { Button, buttonVariants } from "@geas/ui/components/button";
import { FilterField, SearchField } from "@geas/ui/components/filter-bar";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { EventOrganizerFilter } from "@/components/tasks/event-organizer-filter";
import { EventsTable, type EventLine } from "@/components/tasks/events-table";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { PlanSelect } from "@/components/tasks/plan-select";
import { isIsoDate } from "@/lib/finance/export/period";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import type { TaskRow } from "@/lib/tasks/model";
import { normalizeText } from "@/lib/text";

/**
 * Eventos do Programa de Grupo numa lista só, por data: os do grupo e os de outros órgãos (Distrito, Região, Nacional,
 * cursos), com o órgão, o prazo de inscrição (quando houver) e a ação que acompanha cada um.
 */
export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; q?: string; orgao?: string | string[]; de?: string; ate?: string }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  // ano à esquerda, "Novo" (principal) por último: a mesma ordem das outras telas das Ações
  const headerWith = (primary?: ReactNode) => (
    <PageHeader
      title="Eventos"
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Eventos" }]}
      description="Eventos do grupo e de outros órgãos, em ordem de data."
      actions={
        <>
          <PlanSelect plans={ctx.plans} current={ctx.plan?.year ?? null} href={(y) => `/acoes/eventos?ano=${y}`} />
          {primary}
        </>
      }
    />
  );
  const header = headerWith();
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/eventos" member={member} />
        <PageBody>
          {header}
          <NoPlan canManage={member.tasks.canReview} />
        </PageBody>
      </div>
    );
  }
  const query = typeof search.q === "string" ? search.q.trim() : "";
  const terms = normalizeText(query).split(" ").filter(Boolean);
  const requestedOrganizers = new Set(typeof search.orgao === "string" ? [search.orgao] : search.orgao);
  const organizerIds = ctx.organizers.filter(({ id }) => requestedOrganizers.has(id)).map(({ id }) => id);
  const from = isIsoDate(search.de) ? search.de : "";
  const to = isIsoDate(search.ate) ? search.ate : "";
  const invalidRange = Boolean(from && to && from > to);
  const filtered = Boolean(query || organizerIds.length || from || to);
  const planHref = `/acoes/eventos?ano=${ctx.plan.year}`;
  const tasks = await tasksData.list(member.db, member.groupId, { eventIds: ctx.events.map(({ id }) => id) });
  const tasksByEvent = new Map<string, TaskRow[]>();
  for (const t of tasks)
    if (t.eventId) {
      const linked = tasksByEvent.get(t.eventId);
      if (linked) linked.push(t);
      else tasksByEvent.set(t.eventId, [t]);
    }
  const commemorative = new Set(ctx.organizers.filter((o) => o.commemorative).map((o) => o.id));
  const canDeleteAction = (task: TaskRow) =>
    member.tasks.canReview || (member.tasks.canWrite && (task.mine || task.createdBy === member.user.id));
  const rows: EventLine[] = [...ctx.events]
    .filter((event) => {
      if (organizerIds.length && !organizerIds.includes(event.organizerId)) return false;
      if (!invalidRange && (from || to)) {
        const dates = event.parts.length ? event.parts : [event, ...event.alternatives];
        if (!dates.some(({ startsOn, endsOn }) => (!from || (endsOn ?? startsOn) >= from) && (!to || startsOn <= to)))
          return false;
      }
      if (!terms.length) return true;
      const text = normalizeText(
        [event.title, event.short, event.theme, event.location, ...event.parts.map((part) => part.location)].join(" "),
      );
      return terms.every((term) => text.includes(term));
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
        canEdit:
          member.tasks.canReview ||
          (member.tasks.canWrite && (e.createdBy === member.user.id || linked.some((t) => t.mine))),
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
  };
  return (
    <div className="shell">
      <AppHeader current="/acoes/eventos" member={member} />
      <PageBody>
        {headerWith(member.tasks.canWrite && <NewTaskButton context={context} defaultKind="evento" />)}
        <Form
          key={JSON.stringify([ctx.plan.year, query, organizerIds, from, to])}
          action="/acoes/eventos"
          scroll={false}
          role="search"
          aria-label="Filtros de eventos"
          className="flex flex-wrap items-center gap-2"
        >
          <input type="hidden" name="ano" value={ctx.plan.year} />
          <SearchField
            label="Buscar evento por nome, tema ou local"
            name="q"
            placeholder="Buscar evento, tema ou local"
            defaultValue={query}
          />
          <EventOrganizerFilter organizers={ctx.organizers} selected={organizerIds} />
          <FilterField label="De" htmlFor="event-filter-from">
            <Input
              id="event-filter-from"
              type="date"
              name="de"
              className="w-36 num"
              defaultValue={from}
              aria-invalid={invalidRange}
            />
          </FilterField>
          <FilterField label="Até" htmlFor="event-filter-to">
            <Input
              id="event-filter-to"
              type="date"
              name="ate"
              className="w-36 num"
              defaultValue={to}
              aria-invalid={invalidRange}
            />
          </FilterField>
          <Button type="submit" variant="outline">
            Filtrar
          </Button>
          {filtered && (
            <Link href={planHref} scroll={false} className={buttonVariants({ variant: "ghost" })}>
              Limpar filtros
            </Link>
          )}
          {invalidRange && (
            <p role="alert" className="w-full text-sm text-destructive">
              Informe uma data final igual ou posterior à inicial para filtrar por datas.
            </p>
          )}
        </Form>
        <EventsTable
          events={rows}
          context={context}
          organizers={ctx.organizers}
          canCreate={member.tasks.canWrite}
          showRegistration={rows.some((e) => e.registrationUntil)}
          filtered={filtered}
        />
      </PageBody>
    </div>
  );
}
