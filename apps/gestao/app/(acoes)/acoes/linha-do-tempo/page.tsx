import { IconFileTypePdf } from "@tabler/icons-react";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { NoPlan } from "@/components/tasks/no-plan";
import { PlanSelect } from "@/components/tasks/plan-select";
import { Timeline } from "@/components/tasks/timeline";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { columnOf, monthNotes, monthSpans, timelineColumns, timelineRows } from "@/lib/tasks/timeline";
import { originsLabel, responsiblesLabel, sectionFill } from "@/lib/tasks/labels";
import { indexChecks, taskState } from "@/lib/tasks/periods";

type Period = "ano" | "1s" | "2s";

/** Linha do tempo do Programa de Grupo (aba Datas): sábados × órgãos, eventos e preparações. */
export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; periodo?: string; minhas?: string }>;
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
  const header = (
    <PageHeader
      title={ctx.plan ? `Linha do tempo – ${ctx.plan.title}` : "Linha do tempo"}
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Linha do tempo" }]}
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
              className={buttonVariants({ variant: "outline" })}
              target="_blank"
            >
              <IconFileTypePdf aria-hidden /> PDF
            </Link>
          </>
        ) : undefined
      }
      description="Uma coluna por semana (o sábado no topo), desde novembro do ano anterior. Barra clara = preparação, com quem prepara; ! = fim das inscrições; contorno = supersábado. Passe o mouse ou toque num evento para ver tudo."
    >
      <div className="flex">
        <Link
          href={query({ minhas: search.minhas === "1" ? undefined : "1" })}
          className={buttonVariants({ variant: search.minhas === "1" ? "default" : "ghost", size: "sm" })}
          aria-pressed={search.minhas === "1"}
        >
          Só os meus eventos
        </Link>
      </div>
    </PageHeader>
  );
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/linha-do-tempo" member={member} />
        <PageBody>
          {header}
          <NoPlan canManage={member.tasks.canReview} year={Number(ctx.today.slice(0, 4)) + 1} />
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
  const mineEvents = new Set(tasks.filter((t) => t.mine && t.eventId).map((t) => t.eventId!));
  const events = search.minhas === "1" ? ctx.events.filter((e) => mineEvents.has(e.id)) : ctx.events;
  const columns = timelineColumns(plan, period === "1s" ? 1 : period === "2s" ? 2 : null);
  const index = indexChecks(checks);
  const { notes, marks } = monthNotes({
    months: monthSpans(columns).map((m) => m.month),
    events,
    tasks,
    today: ctx.today,
    label: (t) => ({
      responsible: responsiblesLabel(t.responsibles),
      origin: originsLabel(t.origins.filter((o) => o.kind === "indicador")),
    }),
    done: (t) => taskState(t, index, plan, ctx.today) === "feita",
  });
  const rows = timelineRows({ columns, organizers: ctx.organizers, events, tasks, today: ctx.today, marks });
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const todayColumn = columnOf(columns, ctx.today);
  return (
    <div className="shell">
      <AppHeader current="/acoes/linha-do-tempo" member={member} />
      <PageBody>
        {header}
        {rows.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">Nenhum evento no período.</p>
        ) : (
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
          />
        )}
      </PageBody>
    </div>
  );
}
