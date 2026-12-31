"use client";

import { useState, type ReactNode } from "react";
import { IconClipboardCheck, IconPencil, IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, FilterField, FilterToggle } from "@geas/ui/components/filter-bar";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard } from "@geas/ui/components/section-card";
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { cn } from "@geas/ui/lib/utils";
import { deleteGoal, setGoalOutcome } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { useCatalogCommand } from "@/components/shell/catalog-row";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { NewDialog } from "@/components/tasks/new-task-button";
import { StateBadge } from "@/components/tasks/task-card";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { TrackingButton } from "@/components/tasks/tracking-dialog";
import { ANSWER_LOOK } from "@/components/tasks/group-plan/answer-look";
import { AREA_ICON, AreaIndex } from "@/components/tasks/group-plan/area-index";
import { CodeLabel } from "@/components/tasks/group-plan/code-label";
import { ResultDialog } from "@/components/tasks/group-plan/result-dialog";
import { MONTHS_SHORT, dateBR } from "@/lib/format";
import { DiagnosisDialog } from "@/components/tasks/group-plan/diagnosis-dialog";
import { GoalDialog } from "@/components/tasks/group-plan/goal-dialog";
import { Statement } from "@/components/tasks/group-plan/statement";
import { useUrlFilters } from "@/components/tasks/group-plan/use-url-filters";
import {
  GOAL_OUTCOME_LABELS,
  INDICATOR_AREAS,
  answerLabel,
  indicatorLabel,
  plainStatement,
  usualDueYear,
  type Answer,
  type GroupPlan,
  type PlanGoal,
  type PlanIndicator,
} from "@/lib/tasks/group-plan";
import type { TaskState } from "@/lib/tasks/periods";

/** Entrou ou mudou desde a aprovação; o que mudou está na aba Alterações. */
function Changed() {
  return <Badge variant="info">Alterado</Badge>;
}

export type BoardTask = {
  id: string;
  title: string;
  responsibles: string;
  /** Cor do primeiro responsável, a mesma da lista e do Calendário. */
  fill: string;
  due: string;
  /** aaaa-mm; nulo = sem mês certo. */
  month: string | null;
  codes: string[];
  /** Andamento, pelas marcas do acompanhamento. */
  state: TaskState;
};

/** "mar."; na transição, com o ano ("dez. 26"), para não se confundir com o dezembro do plano. */
function monthLabel(month: string | null, year: number) {
  if (!month) return "Sem mês";
  const name = MONTHS_SHORT[Number(month.slice(5)) - 1]!;
  return month.startsWith(String(year)) ? name : `${name} ${month.slice(2, 4)}`;
}

const isMonthOnly = (due: string, month: string) =>
  /^\p{L}+$/u.test(due) && due.toLowerCase().startsWith(MONTHS_SHORT[Number(month.slice(5)) - 1]!.slice(0, 3));

/** Linhas da lista de ações, por mês; as sem mês certo no fim. O nome do mês só na primeira de cada. */
function byMonth(tasks: BoardTask[], year: number) {
  const sorted = [...tasks].sort((a, b) => (a.month ?? "9999").localeCompare(b.month ?? "9999"));
  return sorted.map((task, index) => ({
    task,
    first: index === 0 || sorted[index - 1]!.month !== task.month,
    label: monthLabel(task.month, year),
    // "Março" na coluna do prazo repetiria o mês da linha
    dueRepeats: !!task.month && isMonthOnly(task.due, task.month),
  }));
}

/**
 * Um cartão por indicador do plano, como no Doc 02: diagnóstico, metas e as ações do ano que o têm na origem.
 * A mesma meta aparece em todos os indicadores dela, com registro único.
 */
export function GoalsBoard({
  plan,
  indicators,
  goals,
  previous,
  changed,
  tasks,
  taskContext,
  areas,
  today,
  canEdit: editable,
}: {
  plan: GroupPlan;
  indicators: PlanIndicator[];
  goals: PlanGoal[];
  previous?: { year: number; answers: { code: string; answer: Answer | null; situation: string | null }[] };
  /** `meta:<id>`, `acao:<id>`, `indicador:<código>`: o que entrou ou mudou desde a aprovação. */
  changed: string[];
  tasks: BoardTask[];
  taskContext: TaskFormContext;
  areas: { id: string; name: string; short: string }[];
  today: string;
  canEdit: boolean;
}) {
  const [params, setFilters] = useUrlFilters();
  const area = params.get("area") ?? "";
  // o que falta só se filtra enquanto o plano é montado; fora do rascunho, um link antigo com `falta` não filtra nada
  const drafting = plan.status === "rascunho";
  const missing = drafting ? (params.get("falta") ?? "") : "";
  const [diagnosing, setDiagnosing] = useState<PlanIndicator | null>(null);
  const [goal, setGoal] = useState<{ goal: PlanGoal | null; codes: string[] } | null>(null);
  const [run, running] = useCatalogCommand();
  const [measuring, setMeasuring] = useState<string | null>(null);
  const [newTask, setNewTask] = useState<string | null>(null);
  const marks = new Set(changed);
  const usualDue = usualDueYear(goals, plan.startYear);
  const [checks, setChecks] = useState<ReadonlySet<string>>(new Set());
  const verifiable = goals.filter((item) => item.verification);
  const allChecks = verifiable.length > 0 && verifiable.every((item) => checks.has(item.id));
  const toggleCheck = (id: string) =>
    setChecks((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const measured = goals.find((item) => item.id === measuring);
  // resultado das metas: correção do plano aprovado
  const started = editable && plan.status === "aprovado";
  const goalsOf = (code: string) => goals.filter((item) => item.codes.includes(code));
  const labels = new Map(indicators.map((item) => [item.code, indicatorLabel(item.code, item.merged)]));
  const lacks = {
    diagnostico: (item: PlanIndicator) => !item.answer,
    metas: (item: PlanIndicator) => goalsOf(item.code).length === 0,
    acoes: (item: PlanIndicator) => !tasks.some((task) => task.codes.includes(item.code)),
  };
  const visible = indicators.filter(
    (item) =>
      (!area || item.area === area) &&
      (missing === "diagnostico" || missing === "metas" || missing === "acoes" ? lacks[missing](item) : true),
  );
  const present = INDICATOR_AREAS.filter((name) => indicators.some((item) => item.area === name));

  const goalActions = (item: PlanGoal): RowActionGroups => {
    const closed = started && item.dueYear <= Number(today.slice(0, 4));
    return [
      [started && { label: "Registrar resultado…", onSelect: () => setMeasuring(item.id) }],
      [editable && { label: "Editar…", onSelect: () => setGoal({ goal: item, codes: item.codes }) }],
      [
        closed &&
          item.outcome !== "atingida" && {
            label: "Marcar como atingida",
            disabled: running,
            onSelect: () => run(() => setGoalOutcome(item.id, "atingida")),
          },
        closed &&
          item.outcome !== "nao_atingida" && {
            label: "Marcar como não atingida",
            disabled: running,
            onSelect: () => run(() => setGoalOutcome(item.id, "nao_atingida")),
          },
        closed &&
          item.outcome && {
            label: "Tirar o resultado",
            disabled: running,
            onSelect: () => run(() => setGoalOutcome(item.id, null)),
          },
      ],
      [
        editable && {
          label: "Apagar…",
          destructive: true,
          disabled: running,
          onSelect: () =>
            run(() => deleteGoal(item.id), {
              title: "Apagar esta meta?",
              description:
                item.codes.length > 1
                  ? `Ela sai dos ${item.codes.length} indicadores em que está.`
                  : plainStatement(item.statement).slice(0, 120),
              confirmLabel: "Apagar",
            }),
        },
      ],
    ];
  };

  const changedMark = (item: PlanIndicator) => marks.has(`indicador:${item.code}`) && <Changed />;
  const editDiagnosis = (item: PlanIndicator) =>
    editable && (
      <Button
        variant="ghost"
        className="-mr-2 ml-auto"
        aria-label={`Editar o diagnóstico do indicador ${labels.get(item.code)}`}
        onClick={() => setDiagnosing(item)}
      >
        <IconPencil data-icon="inline-start" /> Diagnóstico
      </Button>
    );
  const addGoal = (item: PlanIndicator) =>
    editable && (
      <Button
        variant="outline"
        aria-label={`Nova meta no indicador ${labels.get(item.code)}`}
        onClick={() => setGoal({ goal: null, codes: [item.code] })}
      >
        <IconPlus data-icon="inline-start" /> Nova meta
      </Button>
    );
  const addTask = (item: PlanIndicator) =>
    taskContext.creates.some((kind) => kind !== "evento") && (
      <Button
        variant="outline"
        aria-label={`Nova ação no indicador ${labels.get(item.code)}`}
        onClick={() => setNewTask(item.code)}
      >
        <IconPlus data-icon="inline-start" /> Nova ação
      </Button>
    );
  const answerLine = (item: PlanIndicator, className?: string) => {
    const { icon: AnswerIcon, text } = ANSWER_LOOK[item.answer ?? "vazia"];
    return (
      <span className={cn("inline-flex items-center gap-2 text-lg font-semibold", text, className)}>
        <AnswerIcon size={22} aria-hidden className="shrink-0" />
        {answerLabel(item.answer)}
      </span>
    );
  };
  const situation = (item: PlanIndicator) => (
    <p
      className={cn(
        "m-0 leading-relaxed text-pretty break-words whitespace-pre-line",
        !item.situation && "text-muted-foreground",
      )}
      data-copy={item.situation ? "" : undefined}
    >
      {item.situation ?? "Situação ainda não descrita."}
    </p>
  );
  const goalList = (item: PlanIndicator) => {
    const own = goalsOf(item.code);
    if (!own.length) return <p className="m-0 text-muted-foreground">Nenhuma meta.</p>;
    return (
      <ul className="m-0 grid list-none divide-y p-0">
        {own.map((entry) => {
          const actions = goalActions(entry);
          const others = entry.codes.filter((code) => code !== item.code);
          const checking = checks.has(entry.id);
          const checkId = `verificacao-${item.code}-${entry.id}`;
          const [latest] = entry.results;
          const notes =
            entry.outcome ||
            latest ||
            marks.has(`meta:${entry.id}`) ||
            entry.dueYear !== usualDue ||
            entry.since ||
            entry.area ||
            others.length > 0;
          return (
            <RowContextMenu
              key={entry.id}
              groups={actions}
              render={<li className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0" />}
            >
              <div className="grid min-w-0 flex-1 gap-1">
                <p className="m-0 leading-relaxed text-pretty" data-copy>
                  <Statement text={entry.statement} />
                </p>
                {notes && (
                  <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {entry.outcome && (
                      <Badge variant={entry.outcome === "atingida" ? "success" : "muted"}>
                        {GOAL_OUTCOME_LABELS[entry.outcome]}
                      </Badge>
                    )}
                    {marks.has(`meta:${entry.id}`) && <Changed />}
                    {latest && (
                      <span className="num">
                        <strong className="font-semibold text-foreground">{latest.result}</strong> em{" "}
                        {dateBR(latest.date)}
                      </span>
                    )}
                    {entry.dueYear !== usualDue && (
                      <span className="num font-medium text-foreground">Prazo: fim de {entry.dueYear}</span>
                    )}
                    {entry.since && <span className="num">Desde o plano {entry.since}</span>}
                    {entry.area && <span>Responsável: {entry.area}</span>}
                    {others.length > 0 && (
                      <span>
                        Também em{" "}
                        {others.map((code, position) => (
                          <span key={code}>
                            {position > 0 && ", "}
                            <a href={`#indicador-${code}`} className="num underline underline-offset-2">
                              {labels.get(code) ?? code}
                            </a>
                          </span>
                        ))}
                      </span>
                    )}
                  </p>
                )}
                {entry.verification && checking && (
                  <p
                    id={checkId}
                    className="m-0 rounded-md bg-muted px-3 py-2 text-xs leading-relaxed whitespace-pre-line"
                    data-copy
                  >
                    <span className="font-semibold">Verificação:</span> {entry.verification}
                  </p>
                )}
              </div>
              <span className="-mt-1 flex shrink-0 items-center gap-1 max-sm:flex-col max-sm:gap-2 [&_.dots-button]:size-8 [&_.dots-button_svg]:size-5">
                {entry.verification && (
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    className={cn("touch-target", checking ? "bg-muted" : "text-muted-foreground")}
                    title="Forma de verificação"
                    aria-label={`Forma de verificação da meta ${plainStatement(entry.statement).slice(0, 60)}`}
                    aria-expanded={checking}
                    aria-controls={checking ? checkId : undefined}
                    onClick={() => toggleCheck(entry.id)}
                  >
                    <IconClipboardCheck aria-hidden className="size-5" />
                  </Button>
                )}
                {actions.flat().some(Boolean) && (
                  <RowActionsButton
                    groups={actions}
                    label={`Mais ações da meta ${plainStatement(entry.statement).slice(0, 60)}`}
                  />
                )}
              </span>
            </RowContextMenu>
          );
        })}
      </ul>
    );
  };
  /** Por mês, com as canceladas no fim. */
  const workOf = (item: PlanIndicator) =>
    [false, true].flatMap((cancelled) =>
      byMonth(
        tasks.filter((task) => task.codes.includes(item.code) && (task.state === "cancelada") === cancelled),
        plan.startYear,
      ),
    );
  const actionList = (item: PlanIndicator) => {
    const work = workOf(item);
    if (!work.length) return <p className="m-0 text-muted-foreground">Nenhuma ação com este indicador.</p>;
    return (
      <ul className="m-0 grid list-none p-0">
        {work.map(({ task, first, label: month, dueRepeats }) => {
          return (
            <li
              key={task.id}
              className={cn(
                "grid grid-cols-[3.5rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1 py-1.5 leading-relaxed",
                "md:grid-cols-[3.5rem_minmax(0,1fr)_10rem_10rem]",
                first && "border-t first:border-t-0",
              )}
            >
              <span className={cn("text-xs font-semibold", !first && "sr-only")}>{month}</span>
              <span className="col-start-2 min-w-0 text-pretty">
                <TrackingButton
                  taskId={task.id}
                  title="Acompanhar a ação"
                  className={cn(
                    "inline-grid cursor-pointer text-left",
                    task.state === "cancelada"
                      ? "text-muted-foreground line-through"
                      : "font-medium underline-offset-2 hover:underline",
                  )}
                >
                  {task.title}
                </TrackingButton>{" "}
                <StateBadge state={task.state} /> {marks.has(`acao:${task.id}`) && <Changed />}
              </span>
              <span className="max-md:col-start-2">
                <span className="sr-only">Responsáveis: </span>
                <span
                  className="rounded-sm box-decoration-clone px-1.5 py-0.5 text-xs font-semibold"
                  style={{ background: task.state === "cancelada" ? FILL_COLOR_HEX.cinza : task.fill }}
                >
                  {task.responsibles}
                </span>
              </span>
              <span className={cn("num text-xs text-muted-foreground", "max-md:col-start-2", dueRepeats && "sr-only")}>
                <span className="sr-only">Prazo: </span>
                {task.due}
              </span>
            </li>
          );
        })}
      </ul>
    );
  };
  const goalsTitle = (
    <>
      Metas <span className="num font-normal text-muted-foreground">até o fim de {usualDue}</span>
    </>
  );
  const actionsTitle = (item: PlanIndicator) => {
    // canceladas não contam
    const work = workOf(item).filter(({ task }) => task.state !== "cancelada");
    const done = work.filter(({ task }) => task.state === "feita").length;
    return (
      <>
        Ações de {plan.startYear}{" "}
        {work.length > 0 && (
          <span className="num font-normal text-muted-foreground">
            · {done > 0 ? `${done} de ${work.length} ${done === 1 ? "feita" : "feitas"}` : work.length}
          </span>
        )}
      </>
    );
  };
  /** Parte do cartão com título e botão na mesma linha. */
  const part = (name: string, title: ReactNode, action: ReactNode, body: ReactNode, className?: string) => (
    <section aria-label={name} className={cn("grid content-start gap-2 text-sm", className)}>
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h4 className="m-0 font-semibold">{title}</h4>
        {action}
      </div>
      {body}
    </section>
  );
  const groups = INDICATOR_AREAS.map((name) => ({ name, items: visible.filter((item) => item.area === name) })).filter(
    (group) => group.items.length > 0,
  );
  /** A área fica na coluna da esquerda e acompanha a rolagem, com o índice dela. */
  const codes = groups.flatMap((group) => group.items.map((item) => item.code));
  const areaSections = groups.map(({ name, items }) => {
    const AreaIcon = AREA_ICON[name];
    return (
      <section
        key={name}
        aria-label={name}
        className="mt-6 grid gap-4 border-t border-foreground pt-5 first:mt-0 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8"
      >
        <div className="grid content-start gap-3 self-start lg:sticky lg:top-28">
          <h2 className="m-0 flex items-center gap-2.5 text-xl leading-tight font-semibold text-balance">
            <AreaIcon size={28} stroke={1.75} aria-hidden className="shrink-0" />
            {name}
          </h2>
          <AreaIndex items={items} all={codes} />
        </div>
        <div className="grid gap-4">
          {items.map((item) => (
            <SectionCard
              key={item.code}
              id={`indicador-${item.code}`}
              aria-labelledby={`indicador-${item.code}-titulo`}
              className="scroll-mt-28"
            >
              <header className="border-b px-4 py-3">
                <h3
                  id={`indicador-${item.code}-titulo`}
                  className="m-0 grid gap-x-4 gap-y-1 text-base leading-snug font-semibold sm:grid-cols-[auto_minmax(0,1fr)]"
                  data-copy
                >
                  <span className="font-medium text-muted-foreground">
                    <CodeLabel code={item.code} merged={item.merged} />
                  </span>
                  <span className="text-pretty">{item.text}</span>
                </h3>
              </header>
              <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                {part(
                  `Diagnóstico do indicador ${labels.get(item.code)}`,
                  <span className="flex flex-wrap items-center gap-2">
                    {answerLine(item, cn("rounded-md px-2.5 py-1", ANSWER_LOOK[item.answer ?? "vazia"].panel))}
                    {changedMark(item)}
                  </span>,
                  editDiagnosis(item),
                  situation(item),
                  "px-4 pt-3 pb-4",
                )}
                {part(
                  `Metas do indicador ${labels.get(item.code)}`,
                  goalsTitle,
                  addGoal(item),
                  goalList(item),
                  "px-4 pt-3 pb-4 max-lg:border-t lg:border-l",
                )}
              </div>
              {part(
                `Ações do indicador ${labels.get(item.code)}`,
                actionsTitle(item),
                addTask(item),
                actionList(item),
                "border-t px-4 pt-3 pb-4",
              )}
            </SectionCard>
          ))}
        </div>
      </section>
    );
  });

  return (
    <>
      <FilterBar>
        <FilterField label="Área" htmlFor="goals-area">
          <OptionSelect
            id="goals-area"
            className="w-auto"
            value={area}
            emptyLabel="Todas"
            options={present.map((name) => ({ value: name, label: name }))}
            onValueChange={(value) => setFilters({ area: value || null })}
          />
        </FilterField>
        {drafting && (
          <>
            <FilterToggle
              pressed={missing === "diagnostico"}
              count={indicators.filter(lacks.diagnostico).length}
              onPressedChange={() => setFilters({ falta: missing === "diagnostico" ? null : "diagnostico" })}
            >
              Sem diagnóstico
            </FilterToggle>
            <FilterToggle
              pressed={missing === "metas"}
              count={indicators.filter(lacks.metas).length}
              onPressedChange={() => setFilters({ falta: missing === "metas" ? null : "metas" })}
            >
              Sem metas
            </FilterToggle>
            <FilterToggle
              pressed={missing === "acoes"}
              count={indicators.filter(lacks.acoes).length}
              onPressedChange={() => setFilters({ falta: missing === "acoes" ? null : "acoes" })}
            >
              Sem ações
            </FilterToggle>
          </>
        )}
        {verifiable.length > 0 && (
          <FilterToggle
            pressed={allChecks}
            onPressedChange={() => setChecks(new Set(allChecks ? [] : verifiable.map((item) => item.id)))}
          >
            Mostrar verificação
          </FilterToggle>
        )}
      </FilterBar>
      {visible.length === 0 && (
        <SectionCard>
          <EmptyState
            title="Nenhum indicador neste filtro"
            action={
              <Button variant="outline" onClick={() => setFilters({ area: null, falta: null })}>
                Ver todos
              </Button>
            }
          />
        </SectionCard>
      )}
      {areaSections}
      {diagnosing && (
        <DiagnosisDialog
          planId={plan.id}
          indicator={diagnosing}
          previous={
            previous
              ? {
                  year: previous.year,
                  answer: null,
                  situation: null,
                  ...previous.answers.find((item) => item.code === diagnosing.code),
                }
              : null
          }
          onClose={() => setDiagnosing(null)}
        />
      )}
      {measured && <ResultDialog goal={measured} today={today} onClose={() => setMeasuring(null)} />}
      {newTask && (
        <NewDialog
          open
          onOpenChange={(open) => !open && setNewTask(null)}
          defaultKind="mes"
          context={{ ...taskContext, defaultOrigins: newTask }}
        />
      )}
      {goal && (
        <GoalDialog
          planId={plan.id}
          goal={goal.goal}
          codes={goal.codes}
          indicators={indicators}
          areas={areas}
          planYear={plan.startYear}
          onClose={() => setGoal(null)}
        />
      )}
    </>
  );
}
