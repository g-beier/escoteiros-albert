import { notFound } from "next/navigation";
import { IconChevronLeft, IconChevronRight, IconFileTypePdf } from "@tabler/icons-react";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { AppHeader } from "@/components/tasks/app-header";
import { MonthBoard, type BoardBlock, type TaskCard } from "@/components/tasks/month-board";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { pageSession } from "@/lib/server/session";
import { monthHeading, monthName, monthSlug, parseMonthSlug } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import { MONTH_BLOCKS } from "@/lib/tasks/model";
import { indexChecks, neighbourMonths, rowsFor, taskState, visibleIn } from "@/lib/tasks/periods";

type Search = { ano?: string; minhas?: string; agrupar?: string };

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
  const ctx = await tasksContext(member, search.ano ?? mes.slice(0, 4));
  const plan =
    ctx.plan && month >= ctx.plan.startsOn && month <= `${ctx.plan.year}-12-01`
      ? ctx.plan
      : (ctx.plans.find((p) => month >= p.startsOn && month <= `${p.year}-12-01`) ?? null);
  const path = `/acoes/mes/${mes}`;
  if (!plan) {
    return (
      <div className="shell">
        <AppHeader current={path} member={member} />
        <PageBody>
          <PageHeader
            title={`Programa de Grupo – ${monthName(month)}`}
            crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Mês" }]}
          />
          <NoPlan
            canManage={member.tasks.canReview}
            year={Number(month.slice(0, 4)) + (month.slice(5, 7) >= "09" ? 1 : 0)}
          />
        </PageBody>
      </div>
    );
  }
  const planEvents = plan.id === ctx.plan?.id ? ctx.events : [];
  const [list, checks] = await Promise.all([
    tasksData.list(member.db, member.groupId, { planId: plan.id }),
    tasksData.checks(member.db, member.groupId, { planId: plan.id }),
  ]);
  const index = indexChecks(checks);
  const onlyMine = search.minhas === "1";
  const byResponsible = search.agrupar === "responsavel";
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const transition = month < `${plan.year}-01-01`;

  const cards: TaskCard[] = list
    .filter((t) => visibleIn(t, month, index, plan) && (!onlyMine || t.mine))
    .map((task) => {
      return {
        task,
        fill: taskFill(task.responsibles, ctx.branchOf),
        responsible: responsiblesLabel(task.responsibles),
        date: taskDateLabel(task, plan.year),
        origin: originsLabel(task.origins),
        rows: rowsFor(task, month, index, plan).map((row) => ({
          key: `${row.period ?? ""}|${row.sectionId ?? ""}`,
          label: row.period
            ? monthHeading(row.period, row.period < `${plan.year}-01-01`)
            : row.sectionId
              ? (sectionName.get(row.sectionId) ?? "Seção")
              : "Feita",
          period: row.period,
          sectionId: row.sectionId,
          check: row.check ?? null,
          current: row.current,
        })),
        canMark: member.tasks.canReview || (member.tasks.canWrite && task.mine),
        canEdit: member.tasks.canReview || (member.tasks.canWrite && (task.mine || task.createdBy === member.user.id)),
        state: taskState(task, index, plan, ctx.today),
      };
    });

  const blocks: BoardBlock[] = byResponsible
    ? [...new Set(cards.map((c) => c.responsible))]
        .sort((a, b) => a.localeCompare(b, "pt-BR"))
        .map((label) => ({ label, cards: cards.filter((c) => c.responsible === label) }))
    : MONTH_BLOCKS.filter(
        (block) => block.kinds.includes("evento") || cards.some((c) => block.kinds.includes(c.task.kind)),
      ).map((block) => ({ label: block.label, cards: cards.filter((c) => block.kinds.includes(c.task.kind)) }));

  const { previous, next } = neighbourMonths(month, plan);
  const query = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(
      Object.entries({ ...search, ...changes }).filter(([, v]) => typeof v === "string" && v) as [string, string][],
    );
    const text = params.toString();
    return text ? `?${text}` : "";
  };
  const title = `${plan.title} – ${transition ? `Transição – ${monthName(month)}/${month.slice(2, 4)}` : monthName(month)}`;
  const context = {
    plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: planEvents,
    today: ctx.today,
  };

  return (
    <div className="shell">
      <AppHeader current={path} member={member} />
      <PageBody>
        <PageHeader
          title={title}
          crumbs={[{ label: "Ações", href: "/acoes" }, { label: monthName(month) }]}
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
              <Link
                href={`/acoes/relatorios/mes?mes=${monthSlug(month)}${onlyMine ? "&minhas=1" : ""}`}
                className={buttonVariants({ variant: "outline" })}
                target="_blank"
              >
                <IconFileTypePdf aria-hidden /> PDF do mês
              </Link>
              {member.tasks.canWrite && <NewTaskButton context={context} />}
            </>
          }
          description={
            member.tasks.canWrite
              ? "Marque OK ou NÃO no mês e escreva a observação; os meses anteriores ficam acima, em tom claro."
              : "Seu acesso é de Consulta: só vê."
          }
        >
          <nav className="flex flex-wrap items-center gap-2" aria-label="Meses">
            {previous ? (
              <Link
                href={`/acoes/mes/${monthSlug(previous)}${query({})}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <IconChevronLeft aria-hidden /> {monthName(previous)}
              </Link>
            ) : null}
            {next ? (
              <Link
                href={`/acoes/mes/${monthSlug(next)}${query({})}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                {monthName(next)} <IconChevronRight aria-hidden />
              </Link>
            ) : null}
            <Link
              href={`${path}${query({ minhas: onlyMine ? null : "1" })}`}
              className={buttonVariants({ variant: onlyMine ? "default" : "ghost", size: "sm" })}
              aria-pressed={onlyMine}
            >
              Só as minhas
            </Link>
          </nav>
        </PageHeader>
        <MonthBoard blocks={blocks} context={context} canCreate={member.tasks.canWrite && !byResponsible} />
      </PageBody>
    </div>
  );
}
