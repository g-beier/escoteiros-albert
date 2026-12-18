import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { IconAlertTriangle } from "@tabler/icons-react";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { Badge } from "@geas/ui/components/badge";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { MonthBoard } from "@/components/tasks/month-board";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { TaskFilters } from "@/components/tasks/task-filters";
import { PlanSelect } from "@/components/tasks/plan-select";
import { ReviewNotices } from "@/components/tasks/review-notices";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { monthOf, monthTitle } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, taskDateLabel, taskEventContext, taskFill } from "@/lib/tasks/labels";
import { TASK_KINDS, TASK_KIND_LABELS, taskPendingFields, type TaskRow } from "@/lib/tasks/model";
import { monthCard } from "@/lib/tasks/monthly";
import { reviewQueue } from "@/lib/tasks/review";
import { planEndMonth, indexChecks, taskDate, taskState, TASK_STATE_LABELS, type TaskState } from "@/lib/tasks/periods";

type View = "mes" | "tipo" | "responsavel";
const VIEWS: { view: View; label: string }[] = [
  { view: "mes", label: "Mês" },
  { view: "tipo", label: "Tipo" },
  { view: "responsavel", label: "Responsável" },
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
  searchParams: Promise<{
    ano?: string;
    aba?: string;
    ver?: string;
    q?: string;
    minhas?: string;
    situacao?: string;
    definir?: string;
  }>;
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
  const header = (actions?: React.ReactNode, notices?: React.ReactNode) => (
    <PageHeader
      title="Ações"
      notices={notices}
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
      {ctx.plan && (
        <TaskFilters
          showSituation
          groupings={annualKind ? undefined : VIEWS.map((v) => ({ value: v.view, label: v.label }))}
        />
      )}
    </PageHeader>
  );
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/lista" member={member} />
        <PageBody>
          {header()}
          <NoPlan canManage={member.tasks.canReview} />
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
  const toDefine = search.definir === "1";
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
      (!toDefine || taskPendingFields(task).size > 0) &&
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

  const pendingCount = list.filter(
    (task) => (!annualKind || task.kind === annualKind) && (!mine || task.mine) && taskPendingFields(task).size > 0,
  ).length;
  const commemorative = new Set(ctx.organizers.filter((o) => o.commemorative).map((o) => o.id));
  const queue = reviewQueue({
    tasks: list,
    events: ctx.events,
    checks,
    today: ctx.today,
    commemorative,
    sectionName: () => "",
    canReview: member.tasks.canReview,
  });
  const hasReview = queue.toReview.length + queue.confirmEvents.length + queue.confirmChecks.length > 0;
  const reviewNotices = (
    <ReviewNotices
      year={plan.year}
      toConfirm={queue.confirmEvents.length + queue.confirmChecks.length}
      toReview={queue.toReview.length}
    />
  );
  const definirNotice =
    pendingCount > 0 || toDefine ? (
      <AttentionLink
        href={keep({ definir: toDefine ? undefined : "1" })}
        icon={<IconAlertTriangle aria-hidden />}
        active={toDefine}
        title="Eventos e ações com algo ainda a definir"
      >
        {pendingCount} a definir
      </AttentionLink>
    ) : null;
  const notices =
    definirNotice || hasReview ? (
      <>
        {definirNotice}
        {reviewNotices}
      </>
    ) : undefined;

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
          service: ctx.service,
          serviceLabel: false,
        }),
        canMark: member.tasks.canReview || (member.tasks.canWrite && task.mine),
        canEdit: member.tasks.canReview || (member.tasks.canWrite && (task.mine || task.createdBy === member.user.id)),
      }))
    : [];

  return (
    <div className="shell">
      <AppHeader current="/acoes/lista" member={member} />
      <PageBody>
        {header(
          member.tasks.canWrite ? <NewTaskButton context={context} defaultKind={annualKind} /> : undefined,
          notices,
        )}
        {filtered.length === 0 ? (
          <div className="surface">
            {search.q?.trim() || mine || situation || toDefine ? (
              <EmptyState
                title="Nenhuma ação com esses filtros."
                description="Ajuste ou limpe os filtros para ampliar a busca."
              />
            ) : (
              <EmptyState
                title={annualKind ? "Nenhuma ação deste tipo neste plano." : "Nenhuma ação cadastrada neste plano."}
                description={member.tasks.canWrite ? "Use “Novo” no alto da página para cadastrar." : undefined}
              />
            )}
          </div>
        ) : annualKind ? (
          <MonthBoard
            canReview={member.tasks.canReview}
            userId={member.user.id}
            blocks={[
              { label: annualKind === "continua" ? "Ações contínuas" : "Ações sem data fixa", cards: annualCards },
            ]}
            context={context}
            canCreate={false}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {ordered.map(([key, rows]) => (
              <SectionCard key={key}>
                <SectionHeader title={title(key)} />
                {/* larguras fixas: as colunas ficam no mesmo lugar em todos os cartões (um por mês, tipo ou responsável) */}
                <div className="overflow-x-auto">
                  <Table className="min-w-4xl table-fixed">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-28">Tipo</TableHead>
                        <TableHead>Ação</TableHead>
                        <TableHead className="w-52">Responsáveis</TableHead>
                        <TableHead className="w-36">Data</TableHead>
                        <TableHead className="w-32">Origem</TableHead>
                        <TableHead className="w-28">Situação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((t) => {
                        const state = taskState(t, index, plan, ctx.today);
                        const pending = taskPendingFields(t);
                        const eventContext = taskEventContext(t);
                        return (
                          <TableRow key={t.id}>
                            <TableCell className="text-xs">{TASK_KIND_LABELS[t.kind]}</TableCell>
                            <TableCell className="whitespace-normal">
                              <Link href={`/acoes/${t.id}`} className="font-medium hover:underline">
                                {t.title}
                              </Link>
                              {eventContext && <div className="text-xs text-muted-foreground">{eventContext}</div>}
                            </TableCell>
                            <TableCell className="whitespace-normal">
                              <span
                                className={cn(
                                  "rounded-sm box-decoration-clone px-1.5 py-0.5 text-xs font-semibold",
                                  pending.has("responsavel") && "text-destructive ring-1 ring-destructive",
                                )}
                                style={{ background: taskFill(t.responsibles, ctx.branchOf) }}
                                title={pending.has("responsavel") ? "Responsável a definir" : undefined}
                              >
                                {responsiblesLabel(t.responsibles)}
                                {pending.has("responsavel") && <span className="sr-only"> (a definir)</span>}
                              </span>
                            </TableCell>
                            <TableCell
                              className={cn(
                                "num whitespace-normal",
                                pending.has("data") && "font-semibold text-destructive",
                              )}
                              title={pending.has("data") ? "Data a definir" : undefined}
                            >
                              {taskDateLabel(t, plan.year)}
                              {pending.has("data") && <span className="sr-only"> (a definir)</span>}
                            </TableCell>
                            <TableCell className="text-xs whitespace-normal">{originsLabel(t.origins)}</TableCell>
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
