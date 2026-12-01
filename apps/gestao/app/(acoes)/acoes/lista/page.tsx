import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { Badge } from "@geas/ui/components/badge";
import { Input } from "@geas/ui/components/input";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { IconSearch } from "@tabler/icons-react";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { NewTaskButton } from "@/components/tasks/new-task-button";
import { NoPlan } from "@/components/tasks/no-plan";
import { PlanTabs } from "@/components/tasks/plan-tabs";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { monthOf, monthTitle } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import { TASK_KINDS, TASK_KIND_LABELS, type TaskRow } from "@/lib/tasks/model";
import { indexChecks, taskDate, taskState, TASK_STATE_LABELS, type TaskState } from "@/lib/tasks/periods";

type View = "mes" | "tipo" | "responsavel";
const VIEWS: { view: View; label: string }[] = [
  { view: "mes", label: "Por mês" },
  { view: "tipo", label: "Por tipo" },
  { view: "responsavel", label: "Por responsável" },
];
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
  searchParams: Promise<{ ano?: string; ver?: string; q?: string }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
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
          label="Agrupar"
          tabs={VIEWS.map((v) => ({
            href: keep({ ver: v.view === "mes" ? undefined : v.view }),
            label: v.label,
            active: v.view === view,
          }))}
        />
      }
      actions={actions}
    >
      <PlanTabs
        plans={ctx.plans}
        current={ctx.plan?.year ?? null}
        href={(year) => keep({ ano: String(year) })}
        canManage={member.tasks.canReview}
      />
      <form action="/acoes/lista" className="relative w-full max-w-sm" role="search">
        {search.ano && <input type="hidden" name="ano" value={search.ano} />}
        {view !== "mes" && <input type="hidden" name="ver" value={view} />}
        <IconSearch
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          name="q"
          defaultValue={search.q ?? ""}
          placeholder="Buscar ação, evento ou responsável"
          aria-label="Buscar ações"
          className="pl-8"
        />
      </form>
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
  const groups = new Map<string, TaskRow[]>();
  const keyOf = (t: TaskRow) => {
    if (view === "tipo") return TASK_KIND_LABELS[t.kind];
    if (view === "responsavel") return responsiblesLabel(t.responsibles);
    const date = taskDate(t);
    return date ? monthOf(date) : "sem-data";
  };
  for (const t of list) groups.set(keyOf(t), [...(groups.get(keyOf(t)) ?? []), t]);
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
    today: ctx.today,
  };

  return (
    <div className="shell">
      <AppHeader current="/acoes/lista" member={member} />
      <PageBody>
        {header(member.tasks.canWrite ? <NewTaskButton context={context} /> : undefined)}
        {ordered.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            {search.q ? "Nenhuma ação encontrada." : "Nenhuma ação cadastrada neste plano."}
          </p>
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
