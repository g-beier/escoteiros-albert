import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { IconAlertTriangle } from "@tabler/icons-react";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { Badge } from "@geas/ui/components/badge";
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { cn } from "@geas/ui/lib/utils";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { RowActionsButton } from "@/components/shell/row-actions";
import { AppHeader } from "@/components/tasks/app-header";
import { MonthBoard } from "@/components/tasks/month-board";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { TaskFilters } from "@/components/tasks/task-filters";
import { COMMENT_MARK_BUTTON, CommentMark } from "@/components/tasks/comment-mark";
import { TrackingButton, TrackingDialog } from "@/components/tasks/tracking-dialog";
import { PlanSelect } from "@/components/tasks/plan-select";
import { ReviewNotices } from "@/components/tasks/review-notices";
import { pageSession } from "@/lib/server/session";
import { RememberList } from "@/components/shell/last-list";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { monthOf, monthTitle } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, taskDateLabel, taskEventContext, taskFill } from "@/lib/tasks/labels";
import { TASK_KINDS, TASK_KIND_LABELS, taskPendingFields, type TaskKind, type TaskRow } from "@/lib/tasks/model";
import { closedLast, monthCard } from "@/lib/tasks/monthly";
import { reviewQueue } from "@/lib/tasks/review";
import { planEndMonth, indexChecks, taskDate, taskState, TASK_STATE_LABELS, type TaskState } from "@/lib/tasks/periods";
import { cardAccess, formAccess, lockedYearNote } from "@/lib/tasks/access";

export const metadata = { title: "Ações" };

type View = "mes" | "tipo" | "responsavel";
const VIEWS: { view: View; label: string }[] = [
  { view: "mes", label: "Mês" },
  { view: "tipo", label: "Tipo" },
  { view: "responsavel", label: "Responsável" },
];
type Presentation = "tabela" | "acompanhamento";
const PRESENTATIONS: { value: Presentation; label: string }[] = [
  { value: "tabela", label: "Tabela" },
  { value: "acompanhamento", label: "Grade do ano" },
];
const KIND_OPTIONS = TASK_KINDS.map((kind) => ({ value: kind, label: TASK_KIND_LABELS[kind] }));
const isKind = (value: string | undefined): value is TaskKind => TASK_KINDS.some((kind) => kind === value);
const STATE_BADGE: Record<Exclude<TaskState, "em_dia">, "destructive" | "caution" | "success" | "muted"> = {
  atrasada: "destructive",
  sem_marca: "caution",
  feita: "success",
  cancelada: "muted",
};

/**
 * Todas as ações do plano, agrupadas por mês da data, por tipo ou por responsável; busca por palavras. Duas vistas
 * (abas ao lado do título): Tabela (uma linha por ação) e Grade do ano (o cartão de cada ação com a grade do ano,
 * para marcar). O tipo é um filtro da barra. `aba=continua|sem_data` (links antigos) = Grade do ano com esse tipo.
 */
export default async function TasksListPage({
  searchParams,
}: {
  searchParams: Promise<{
    ano?: string;
    aba?: string;
    tipo?: string;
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
  const legacyKind = search.aba === "continua" || search.aba === "sem_data" ? search.aba : undefined;
  const presentation: Presentation = search.aba === "acompanhamento" || legacyKind ? "acompanhamento" : "tabela";
  const kind: TaskKind | undefined = isKind(search.tipo) ? search.tipo : legacyKind;
  const view: View = search.ver === "tipo" || search.ver === "responsavel" ? search.ver : "mes";
  const keep = (changes: Record<string, string | undefined>) => {
    const params = new URLSearchParams(
      Object.entries({ ...search, ...changes }).filter(([, v]) => typeof v === "string" && v) as [string, string][],
    );
    return `/acoes/lista${params.size ? `?${params}` : ""}`;
  };
  const header = (actions?: React.ReactNode, specials?: React.ReactNode) => (
    <PageHeader
      title="Ações"
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Lista" }]}
      description={ctx.plan && lockedYearNote(member, ctx.plan)}
      tabs={
        <SectionTabs
          label="Vista"
          tabs={PRESENTATIONS.map(({ value, label }) => ({
            href: keep({ aba: value === "tabela" ? undefined : value, tipo: kind }),
            label,
            active: value === presentation,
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
          kinds={KIND_OPTIONS}
          groupings={VIEWS.map((v) => ({ value: v.view, label: v.label }))}
          specials={specials}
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
          <NoPlan canManage={member.can("acoes:planejar")} />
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
  // por responsável, o que está a definir (mesmo com um provisório, em vermelho na linha) fica junto e vem primeiro
  const TO_DEFINE = responsiblesLabel([]);
  const keyOf = (t: TaskRow) => {
    if (view === "tipo") return TASK_KIND_LABELS[t.kind];
    if (view === "responsavel")
      return taskPendingFields(t).has("responsavel") ? TO_DEFINE : responsiblesLabel(t.responsibles);
    const date = taskDate(t);
    return date ? monthOf(date) : "sem-data";
  };
  const filtered = list.filter(
    (task) =>
      (!kind || task.kind === kind) &&
      (!mine || task.mine) &&
      (!toDefine || taskPendingFields(task).size > 0) &&
      (!situation || taskState(task, index, plan, ctx.today) === situation),
  );
  for (const task of filtered) {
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
    return Number(b === TO_DEFINE) - Number(a === TO_DEFINE) || a.localeCompare(b, "pt-BR");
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
    superSaturdays: ctx.superSaturdays,
    origins: ctx.origins,
    ...formAccess(member, plan.status),
  };

  const pendingCount = list.filter(
    (task) => (!kind || task.kind === kind) && (!mine || task.mine) && taskPendingFields(task).size > 0,
  ).length;
  const commemorative = new Set(ctx.organizers.filter((o) => o.commemorative).map((o) => o.id));
  const queue = reviewQueue({
    tasks: list,
    events: ctx.events,
    checks,
    today: ctx.today,
    commemorative,
    sectionName: () => "",
    canReview: member.can("acoes:revisar-acoes"),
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
  const specials =
    definirNotice || hasReview ? (
      <>
        {definirNotice}
        {reviewNotices}
      </>
    ) : undefined;

  const names = new Map(ctx.sections.map((section) => [section.id, section.name]));
  const cardOf = (task: TaskRow) => ({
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
    ...cardAccess(member, task),
    questions: ctx.questions(task.origins, task.planYear),
  });
  // Acompanhamento: os mesmos grupos da tabela, um bloco de cartões por grupo
  const boardBlocks =
    presentation === "acompanhamento"
      ? ordered.map(([key, rows]) => ({ label: title(key), cards: rows.map(cardOf) }))
      : [];

  return (
    <div className="shell">
      <AppHeader current="/acoes/lista" member={member} />
      <RememberList scope="acoes" href={keep({})} />
      <PageBody>
        {header(<NewTaskButton key="novo" context={context} defaultKind={kind} />, specials)}
        {filtered.length === 0 ? (
          <div className="surface">
            {search.q?.trim() || mine || situation || toDefine || kind ? (
              <EmptyState
                art="filtered"
                title="Nenhuma ação com esses filtros."
                description="Ajuste ou limpe os filtros para ampliar a busca."
              />
            ) : (
              <EmptyState
                art="start"
                title="Nenhuma ação cadastrada neste plano."
                description={context.creates.length ? "Use “Novo” no alto da página para cadastrar." : undefined}
              />
            )}
          </div>
        ) : presentation === "acompanhamento" ? (
          <MonthBoard
            canReview={member.can("acoes:revisar-acoes")}
            userId={member.user.id}
            blocks={boardBlocks}
            context={context}
            canCreate={false}
          />
        ) : (
          <TrackingDialog context={context} userId={member.user.id}>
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
                          <TableHead className="w-32">Situação</TableHead>
                          <TableHead className="w-14">
                            <span className="sr-only">Comentários</span>
                          </TableHead>
                          <TableHead className="w-10">
                            <span className="sr-only">Opções</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {closedLast(rows.map((task) => ({ task }))).map(({ task: t }) => {
                          const state = taskState(t, index, plan, ctx.today);
                          const closed = state === "cancelada";
                          const pending = new Set(closed ? [] : taskPendingFields(t));
                          const eventContext = taskEventContext(t);
                          return (
                            <TableRow key={t.id} className={cn(closed && "text-muted-foreground")}>
                              <TableCell className="text-xs">{TASK_KIND_LABELS[t.kind]}</TableCell>
                              <TableCell className="whitespace-normal">
                                <TrackingButton
                                  taskId={t.id}
                                  title="Acompanhar a ação"
                                  className={cn(
                                    "cursor-pointer text-left",
                                    closed ? "line-through" : "font-medium underline-offset-2 hover:underline",
                                  )}
                                >
                                  {t.title}
                                </TrackingButton>
                                {eventContext && <div className="text-xs text-muted-foreground">{eventContext}</div>}
                              </TableCell>
                              <TableCell className="whitespace-normal">
                                <span
                                  className={cn(
                                    "rounded-sm box-decoration-clone px-1.5 py-0.5 text-xs font-semibold",
                                    pending.has("responsavel") && "text-destructive ring-1 ring-destructive",
                                  )}
                                  style={{
                                    background: closed
                                      ? FILL_COLOR_HEX.cinza
                                      : taskFill(t.responsibles, ctx.branchOf, ctx.scouterBranchOf),
                                  }}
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
                                {state === "em_dia" ? (
                                  <span className="text-xs text-muted-foreground">{TASK_STATE_LABELS[state]}</span>
                                ) : (
                                  <Badge variant={STATE_BADGE[state]}>{TASK_STATE_LABELS[state]}</Badge>
                                )}
                              </TableCell>
                              <TableCell className="px-0 text-right">
                                {Boolean(t.comments) && (
                                  <TrackingButton taskId={t.id} comments className={COMMENT_MARK_BUTTON}>
                                    <CommentMark count={t.comments} />
                                  </TrackingButton>
                                )}
                              </TableCell>
                              <TableCell className="px-1 text-right">
                                <RowActionsButton
                                  label={`Mais ações de ${t.title}`}
                                  groups={[[{ label: "Abrir a ação", href: `/acoes/${t.id}` }]]}
                                />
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
          </TrackingDialog>
        )}
      </PageBody>
    </div>
  );
}
