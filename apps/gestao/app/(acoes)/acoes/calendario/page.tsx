import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { IconPrinter, IconFold, IconArrowsVertical } from "@tabler/icons-react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { FilterBar } from "@geas/ui/components/filter-bar";
import { QueryToggle } from "@/components/shell/query-filters";
import { PlanSelect } from "@/components/tasks/plan-select";
import { PreparationToggle } from "@/components/tasks/preparation-toggle";
import { TimelineAgenda } from "@/components/tasks/timeline-agenda";
import { TimelineCards } from "@/components/tasks/timeline-card";
import { TimelineLegend } from "@/components/tasks/timeline-legend";
import { TimelineRuler } from "@/components/tasks/timeline-ruler";
import { TimelineScroll, TimelineTodayButton } from "@/components/tasks/timeline-scroll";
import { TimelineTracking } from "@/components/tasks/timeline-tracking";
import { Timeline } from "@/components/tasks/timeline";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import * as eventsData from "@/lib/server/tasks/events";
import * as tasksData from "@/lib/server/tasks/tasks";
import {
  NOTES_ROW,
  PREPARATION_COOKIE,
  agendaMonths,
  columnOf,
  columnsRange,
  monthNotes,
  monthSpans,
  timelineColumns,
  timelineRows,
} from "@/lib/tasks/timeline";
import { saturdaysNearHolidays } from "@/lib/tasks/holidays";
import { addDays } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, sectionFill } from "@/lib/tasks/labels";
import { indexChecks, taskState } from "@/lib/tasks/periods";

type Period = "ano" | "1s" | "2s";

/** Calendário do Programa de Grupo (aba Datas): sábados × órgãos, eventos e preparações. */
export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; periodo?: string; minhas?: string; preparacao?: string; recolher?: string }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  // sem escolha na URL, vale a da última visita
  const hidePreparation = (search.preparacao ?? (await cookies()).get(PREPARATION_COOKIE)?.value) === "ocultar";
  const period: Period = search.periodo === "1s" || search.periodo === "2s" ? search.periodo : "ano";
  const query = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams(
      Object.entries({ ...search, ...changes }).filter(([, v]) => typeof v === "string" && v) as [string, string][],
    );
    return `/acoes/calendario${params.size ? `?${params}` : ""}`;
  };
  const header = (primary?: ReactNode, end?: ReactNode) => (
    <PageHeader
      title={ctx.plan ? `Calendário – ${ctx.plan.title}` : "Calendário"}
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Calendário" }]}
      tabs={
        <SectionTabs
          label="Período"
          tabs={[
            { href: query({ periodo: undefined }), label: "Ano", active: period === "ano" },
            { href: query({ periodo: "1s" }), label: "1º semestre", active: period === "1s" },
            { href: query({ periodo: "2s" }), label: "2º semestre", active: period === "2s" },
          ]}
        />
      }
      actions={
        ctx.plan ? (
          <>
            <PlanSelect plans={ctx.plans} current={ctx.plan.year} href={(year) => query({ ano: String(year) })} />
            <Link
              href={`/acoes/relatorios/programa?ano=${ctx.plan.year}${period === "ano" ? "" : `&periodo=${period}`}`}
              className={buttonVariants({ variant: "outline", size: "lg" })}
              target="_blank"
              title="Calendário em PDF (A3 deitado, um semestre por página)"
            >
              <IconPrinter data-icon="inline-start" aria-hidden /> Imprimir
            </Link>
            {primary}
          </>
        ) : undefined
      }
      description="Eventos e ações do ano, semana a semana. Selecione um evento para ver os detalhes."
    >
      {/* a legenda e os controles numa linha só */}
      <FilterBar
        end={
          <>
            <QueryToggle param="minhas">Só os meus eventos</QueryToggle>
            <PreparationToggle hidden={hidePreparation} className="max-md:hidden" />
            {end}
          </>
        }
      >
        {ctx.plan && <TimelineLegend preparation={!hidePreparation} className="max-md:hidden" />}
      </FilterBar>
    </PageHeader>
  );
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/calendario" member={member} />
        <PageBody>
          {header()}
          <NoPlan canManage={member.tasks.canReview} />
        </PageBody>
      </div>
    );
  }
  const plan = ctx.plan;
  const columns = timelineColumns(plan, period === "1s" ? 1 : period === "2s" ? 2 : null);
  const range = columnsRange(columns);
  const [tasks, months, checks, places, holidays] = await Promise.all([
    tasksData.list(member.db, member.groupId, { planId: plan.id }),
    catalog.planMonths(member.db, plan.id),
    tasksData.checks(member.db, member.groupId, { planId: plan.id }),
    catalog.saturdayPlaces(member.db, plan.id),
    // uma semana além do período: o feriado pode cair fora dele e pintar o primeiro ou o último sábado
    eventsData.holidays(member.db, member.groupId, addDays(range.first, -7), addDays(range.last, 7)),
  ]);
  const visibleTasks = search.minhas === "1" ? tasks.filter((task) => task.mine) : tasks;
  const mineEvents = new Set(tasks.filter((t) => t.mine && t.eventId).map((t) => t.eventId!));
  const events = search.minhas === "1" ? ctx.events.filter((e) => mineEvents.has(e.id)) : ctx.events;
  const index = indexChecks(checks);
  const spans = monthSpans(columns);
  const notes = monthNotes({
    months: spans.map((m) => m.month),
    events,
    tasks: visibleTasks,
    today: ctx.today,
    label: (t) => ({
      responsible: responsiblesLabel(t.responsibles),
      origin: originsLabel(t.origins.filter((o) => o.kind === "indicador")),
    }),
    done: (t) => taskState(t, index, plan, ctx.today) === "feita",
  });
  const rows = timelineRows({
    columns,
    organizers: ctx.organizers,
    events,
    tasks,
    today: ctx.today,
    service: ctx.service,
    branchOf: ctx.branchOf,
    hidePreparation,
  });
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  // a janela "Acompanhar ação" pede o cartão ao abrir (loadTrackingCard): a página não leva os cartões
  const editableIds = events
    .filter(
      (e) =>
        member.tasks.canReview || (member.tasks.canWrite && (e.createdBy === member.user.id || mineEvents.has(e.id))),
    )
    .map((e) => e.id);
  const context = {
    plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
    superSaturdays: ctx.superSaturdays,
    canManagePlan: member.tasks.canReview,
  };
  const todayColumn = columnOf(columns, ctx.today);
  // linhas recolhidas (`recolher` = ids ou "todos"): os órgãos e as ações do mês
  const hasNotes = [...notes.values()].some((list) => list.length > 0);
  const foldable = [...rows.map((row) => row.organizer.id), ...(hasNotes ? [NOTES_ROW] : [])];
  const collapsedIds = new Set(search.recolher === "todos" ? foldable : (search.recolher?.split(",") ?? []));
  const collapseHref = (ids: string[]) =>
    query({ recolher: !ids.length ? undefined : ids.length === foldable.length ? "todos" : ids.join(",") });
  const allCollapsed = foldable.every((id) => collapsedIds.has(id));
  const fillOf = (id: string) => sectionFill(ctx.branchOf(id));
  const nameOf = (id: string) => sectionName.get(id) ?? "";
  return (
    <TimelineScroll key={`${plan.year}-${period}`} year={plan.year} period={period}>
      {/* isolate: as camadas do cabeçalho e da grade não passam por cima dos diálogos e menus */}
      <div className="isolate w-max min-w-full">
        <div className="sticky left-0 z-[60] w-[100cqw] [&>.geas-header]:static">
          <AppHeader current="/acoes/calendario" member={member} />
        </div>
        <PageBody>
          <div className="sticky left-4 w-[calc(100cqw-2rem)]">
            {header(
              member.tasks.canWrite && <NewTaskButton context={context} defaultKind="evento" />,
              foldable.length > 0 && (
                <div className="flex gap-2 max-md:hidden">
                  {todayColumn !== null && <TimelineTodayButton />}
                  <Link
                    href={collapseHref(allCollapsed ? [] : foldable)}
                    scroll={false}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    {allCollapsed ? (
                      <IconArrowsVertical data-icon="inline-start" aria-hidden />
                    ) : (
                      <IconFold data-icon="inline-start" aria-hidden />
                    )}
                    {allCollapsed ? "Mostrar todos os órgãos" : "Recolher todos os órgãos"}
                  </Link>
                </div>
              ),
            )}
          </div>
          {rows.length === 0 && notes.size === 0 ? (
            <div className="surface">
              <EmptyState title="Nenhum evento ou ação no período." />
            </div>
          ) : (
            <TimelineTracking context={context} userId={member.user.id}>
              <TimelineCards context={context} year={plan.year} editableIds={editableIds}>
                <div className="sticky left-4 w-[calc(100cqw-2rem)] md:hidden">
                  <TimelineAgenda
                    months={agendaMonths(columns, rows, months, notes)}
                    today={ctx.today}
                    year={plan.year}
                    sectionFill={fillOf}
                    sectionName={nameOf}
                  />
                </div>
                <div className="grid gap-3 max-md:hidden">
                  <TimelineRuler spans={spans} year={plan.year} className="sticky left-4 w-[calc(100cqw-2rem)]" />
                  <Timeline
                    inPlan={(month) => catalog.monthInPlan(plan, month)}
                    columns={columns}
                    rows={rows}
                    months={months}
                    places={places}
                    holidays={saturdaysNearHolidays(holidays)}
                    sectionFill={fillOf}
                    sectionName={nameOf}
                    todayColumn={todayColumn}
                    year={plan.year}
                    today={ctx.today}
                    notes={notes}
                    editPlan={
                      member.tasks.canReview
                        ? {
                            planId: plan.id,
                            sections: ctx.sections,
                          }
                        : undefined
                    }
                    collapsed={(id) => collapsedIds.has(id)}
                    toggleHref={(id) =>
                      collapseHref(
                        foldable.filter((other) => (other === id ? !collapsedIds.has(id) : collapsedIds.has(other))),
                      )
                    }
                  />
                </div>
              </TimelineCards>
            </TimelineTracking>
          )}
        </PageBody>
      </div>
    </TimelineScroll>
  );
}
