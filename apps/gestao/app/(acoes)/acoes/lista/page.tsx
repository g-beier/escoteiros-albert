import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { MonthBoard } from "@/components/tasks/month-board";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { TaskFilters } from "@/components/tasks/task-filters";
import { PlanSelect } from "@/components/tasks/plan-select";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { monthOf, monthTitle } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import { TASK_KINDS, TASK_KIND_LABELS, type TaskRow } from "@/lib/tasks/model";
import { monthCard } from "@/lib/tasks/monthly";
import { planEndMonth, indexChecks, taskDate, taskState, TASK_STATE_LABELS, type TaskState } from "@/lib/tasks/periods";

type View = "mes" | "tipo" | "responsavel";
const VIEWS: { view: View; label: string }[] = [
  { view: "mes", label: "Por mês" },
  { view: "tipo", label: "Por tipo" },
  { view: "responsavel", label: "Por responsável" },
];
const LIST_TABS = [
  { kind: undefined, label: "Todas" },
  { kind: "continua", label: "Contínuas" },
  { kind: "sem_data", label: "Sem data fixa" },
] as const;
const STATE_BADGE: Record<TaskState, "destructive" | "caution" | "success" | "muted"> = {
  atrasada: "destructive",
  sem_marca: "caution",
  feita: "success",
  em_dia: "muted",
};

/** Todas as ações do plano, agrupadas por mês da data, por tipo ou por responsável; busca por palavras. */
export default async function TasksListPage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; aba?: string; ver?: string; q?: string; minhas?: string; situacao?: string }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  const annualKind = search.aba === "continua" || search.aba === "sem_data" ? search.aba : undefined;
  const view: View = search.ver === "tipo" || search.ver === "responsavel" ? search.ver : "mes";
  const keep = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams(
      Object.entries({ ...search, ...changes }).filter(([, v]) => typeof v === "string" && v) as [string, string][],
    );
    return `/acoes/lista${params.size ? `?${params}` : ""}`;
  };
  const header = (actions?: React.ReactNode) => (
    <PageHeader
      title="Ações"
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Lista" }]}
      tabs={
        <SectionTabs
          label="Ações"
          tabs={LIST_TABS.map(({ kind, label }) => ({
            href: keep({ aba: kind }),
            label,
            active: kind === annualKind,
          }))}
        />
      }
      actions={
        <>
          <PlanSelect plans={ctx.plans} current={ctx.plan?.year ?? null} href={(year) => keep({ ano: String(year) })} />
          {actions}
        </>
      }
    >
      {ctx.plan && !annualKind && (
        <SectionTabs
          label="Agrupar"
          tabs={VIEWS.map((v) => ({
            href: keep({ ver: v.view === "mes" ? undefined : v.view }),
            label: v.label,
            active: v.view === view,
          }))}
        />
      )}
      {ctx.plan && <TaskFilters showSituation />}
    </PageHeader>
  );
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/lista" member={member} />
        <PageBody>
          {header()}
          <NoPlan canManage={member.tasks.canReview} year={Number(ctx.today.slice(0, 4)) + 1} />
        </PageBody>
      </div>
    );
  }
  const plan = ctx.plan;
  const [list, checks] = await Promise.all([
    tasksData.list(member.db, member.groupId, { planId: plan.id, q: search.q }),
    tasksData.checks(member.db, member.groupId, { planId: plan.id }),
  ]);
  const index = indexChecks(checks);
  const mine = search.minhas === "1";
  const situation = search.situacao && Object.hasOwn(TASK_STATE_LABELS, search.situacao) ? search.situacao : null;
  const groups = new Map<string, TaskRow[]>();
  const keyOf = (t: TaskRow) => {
    if (view === "tipo") return TASK_KIND_LABELS[t.kind];
    if (view === "responsavel") return responsiblesLabel(t.responsibles);
    const date = taskDate(t);
    return date ? monthOf(date) : "sem-data";
  };
  const filtered = list.filter(
    (task) =>
      (!annualKind || task.kind === annualKind) &&
      (!mine || task.mine) &&
      (!situation || taskState(task, index, plan, ctx.today) === situation),
  );
  for (const task of annualKind ? [] : filtered) {
    const key = keyOf(task);
    const group = groups.get(key);
    if (group) group.push(task);
    else groups.set(key, [task]);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) => {
    if (view === "tipo")
      return (
        TASK_KINDS.findIndex((k) => TASK_KIND_LABELS[k] === a) - TASK_KINDS.findIndex((k) => TASK_KIND_LABELS[k] === b)
      );
    if (view === "mes") return a === "sem-data" ? 1 : b === "sem-data" ? -1 : a.localeCompare(b);
    return a.localeCompare(b, "pt-BR");
  });
  const title = (key: string) => (view === "mes" ? (key === "sem-data" ? "Sem data" : monthTitle(key)) : key);
  const context = {
    plan,
    areas: ctx.areas,
    adults: ctx.adults,
    sections: ctx.sections,
    events: ctx.events,
    organizers: ctx.organizers,
    today: ctx.today,
  };

  const names = new Map(ctx.sections.map((section) => [section.id, section.name]));
  const annualCards = annualKind
    ? filtered.map((task) => ({
        ...monthCard({
          task,
          month: planEndMonth(plan),
          checks: index,
          plan,
          today: ctx.today,
          sectionName: (id) => names.get(id) ?? "Seção",
          branchOf: ctx.branchOf,
          groupRowColor: ctx.groupRowColor,
          scouterBranchOf: ctx.scouterBranchOf,
          currentMonth: monthOf(ctx.today),
        }),
        canMark: member.tasks.canReview || (member.tasks.canWrite && task.mine),
        canEdit: member.tasks.canReview || (member.tasks.canWrite && (task.mine || task.createdBy === member.user.id)),
      }))
    : [];

  return (
    <div className="shell">
      <AppHeader current="/acoes/lista" member={member} />
      <PageBody>
        {header(member.tasks.canWrite ? <NewTaskButton context={context} defaultKind={annualKind} /> : undefined)}
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            {search.q?.trim() || mine || situation
              ? "Nenhuma ação encontrada. Ajuste ou limpe os filtros para ampliar a busca."
              : annualKind
                ? "Nenhuma ação deste tipo neste plano."
                : "Nenhuma ação cadastrada neste plano."}
          </p>
        ) : annualKind ? (
          <MonthBoard
            blocks={[
              { label: annualKind === "continua" ? "Ações contínuas" : "Ações sem data fixa", cards: annualCards },
            ]}
            context={context}
            canCreate={false}
          />
        ) : (
          <div className="grid gap-4">
            {ordered.map(([key, rows]) => (
              <SectionCard key={key}>
                <SectionHeader title={title(key)} />
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-28">Tipo</TableHead>
                        <TableHead>Ação</TableHead>
                        <TableHead className="w-56">Responsáveis</TableHead>
                        <TableHead className="w-28">Data</TableHead>
                        <TableHead className="w-36">Origem</TableHead>
                        <TableHead className="w-28">Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((t) => {
                        const state = taskState(t, index, plan, ctx.today);
                        return (
                          <TableRow key={t.id}>
                            <TableCell className="text-xs">{TASK_KIND_LABELS[t.kind]}</TableCell>
                            <TableCell>
                              <Link href={`/acoes/${t.id}`} className="font-medium hover:underline">
                                {t.title}
                              </Link>
                            </TableCell>
                            <TableCell>
                              <span
                                className="rounded-sm px-1.5 py-0.5 text-xs font-semibold"
                                style={{ background: taskFill(t.responsibles, ctx.branchOf) }}
                              >
                                {responsiblesLabel(t.responsibles)}
                              </span>
                            </TableCell>
                            <TableCell className="num">{taskDateLabel(t, plan.year)}</TableCell>
                            <TableCell className="text-xs">{originsLabel(t.origins)}</TableCell>
                            <TableCell>
                              <Badge variant={STATE_BADGE[state]}>{TASK_STATE_LABELS[state]}</Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </SectionCard>
            ))}
          </div>
        )}
      </PageBody>
    </div>
  );
}
