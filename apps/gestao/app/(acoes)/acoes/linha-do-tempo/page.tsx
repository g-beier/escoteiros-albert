import type { ReactNode } from "react";
import { IconPrinter, IconLayoutList, IconLayoutRows } from "@tabler/icons-react";
import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { NoPlan } from "@/components/tasks/no-plan";
import { FilterBar } from "@geas/ui/components/filter-bar";
import { QueryToggle } from "@/components/shell/query-filters";
import { PlanSelect } from "@/components/tasks/plan-select";
import { TimelineScroll } from "@/components/tasks/timeline-scroll";
import { TimelineTracking } from "@/components/tasks/timeline-tracking";
import { Timeline } from "@/components/tasks/timeline";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { columnOf, monthNotes, monthSpans, timelineColumns, timelineRows } from "@/lib/tasks/timeline";
import { originsLabel, responsiblesLabel, sectionFill } from "@/lib/tasks/labels";
import { indexChecks, taskState } from "@/lib/tasks/periods";

type Period = "ano" | "1s" | "2s";

/** Calendário do Programa de Grupo (aba Datas): sábados × órgãos, eventos e preparações. */
export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; periodo?: string; minhas?: string; recolher?: string }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  const period: Period = search.periodo === "1s" || search.periodo === "2s" ? search.periodo : "ano";
  const query = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams(
      Object.entries({ ...search, ...changes }).filter(([, v]) => typeof v === "string" && v) as [string, string][],
    );
    return `/acoes/linha-do-tempo${params.size ? `?${params}` : ""}`;
  };
  const header = (extra?: ReactNode) => (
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
          </>
        ) : undefined
      }
      description={`Cada coluna representa uma semana, identificada pelo sábado. O evento fica na semana do início (o curso com partes, da primeira à última). A barra clara indica a preparação, “!” marca o fim das inscrições, o sábado em negrito com moldura é supersábado e o vermelho tracejado está a definir. Selecione um evento para ver os detalhes.${member.tasks.canReview ? " Clique com o botão direito no número de um sábado para marcar o supersábado ou trocar a seção de serviço do mês." : ""}`}
    >
      <FilterBar end={extra}>
        <QueryToggle param="minhas">Só os meus eventos</QueryToggle>
      </FilterBar>
    </PageHeader>
  );
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/linha-do-tempo" member={member} />
        <PageBody>
          {header()}
          <NoPlan canManage={member.tasks.canReview} />
        </PageBody>
      </div>
    );
  }
  const plan = ctx.plan;
  const [tasks, months, checks] = await Promise.all([
    tasksData.list(member.db, member.groupId, { planId: plan.id }),
    catalog.planMonths(member.db, plan.id),
    tasksData.checks(member.db, member.groupId, { planId: plan.id }),
  ]);
  const visibleTasks = search.minhas === "1" ? tasks.filter((task) => task.mine) : tasks;
  const mineEvents = new Set(tasks.filter((t) => t.mine && t.eventId).map((t) => t.eventId!));
  const events = search.minhas === "1" ? ctx.events.filter((e) => mineEvents.has(e.id)) : ctx.events;
  const columns = timelineColumns(plan, period === "1s" ? 1 : period === "2s" ? 2 : null);
  const index = indexChecks(checks);
  const { notes, marks } = monthNotes({
    months: monthSpans(columns).map((m) => m.month),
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
    marks,
    branchOf: ctx.branchOf,
  });
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  // a janela "Acompanhar ação" pede o cartão ao abrir (loadTrackingCard): a página não leva os cartões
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
  // órgãos reduzidos a uma linha (`recolher` = ids ou "todos"); só os que têm mais de uma faixa
  const stacked = rows.filter((row) => row.lanes.length > 1).map((row) => row.organizer.id);
  const collapsedIds = new Set(search.recolher === "todos" ? stacked : (search.recolher?.split(",") ?? []));
  const collapseHref = (ids: string[]) =>
    query({ recolher: !ids.length ? undefined : ids.length === stacked.length ? "todos" : ids.join(",") });
  return (
    <TimelineScroll key={`${plan.year}-${period}`} year={plan.year} period={period}>
      <div className="w-max min-w-full">
        <div className="sticky left-0 z-[60] w-[100cqw] [&>.geas-header]:static">
          <AppHeader current="/acoes/linha-do-tempo" member={member} />
        </div>
        <PageBody>
          <div className="sticky left-4 w-[calc(100cqw-2rem)]">
            {header(
              stacked.length > 0 && (
                <Link
                  href={collapseHref(collapsedIds.size === stacked.length ? [] : stacked)}
                  scroll={false}
                  className={buttonVariants({ variant: "outline" })}
                >
                  {collapsedIds.size === stacked.length ? (
                    <IconLayoutRows data-icon="inline-start" aria-hidden />
                  ) : (
                    <IconLayoutList data-icon="inline-start" aria-hidden />
                  )}
                  {collapsedIds.size === stacked.length ? "Mostrar todas as linhas" : "Uma linha por órgão"}
                </Link>
              ),
            )}
          </div>
          {rows.length === 0 && notes.size === 0 ? (
            <div className="surface">
              <EmptyState title="Nenhum evento ou ação no período." />
            </div>
          ) : (
            <TimelineTracking context={context} userId={member.user.id}>
              <Timeline
                columns={columns}
                rows={rows}
                months={months}
                sectionFill={(id) => sectionFill(ctx.branchOf(id))}
                sectionName={(id) => sectionName.get(id) ?? ""}
                todayColumn={todayColumn}
                year={plan.year}
                today={ctx.today}
                notes={notes}
                editPlan={
                  member.tasks.canReview
                    ? {
                        planId: plan.id,
                        sections: ctx.sections,
                        inPlan: (month) => catalog.monthInPlan(plan, month),
                      }
                    : undefined
                }
                collapsed={(id) => collapsedIds.has(id)}
                toggleHref={(id) =>
                  collapseHref(
                    stacked.filter((other) => (other === id ? !collapsedIds.has(id) : collapsedIds.has(other))),
                  )
                }
              />
            </TimelineTracking>
          )}
        </PageBody>
      </div>
    </TimelineScroll>
  );
}
