"use client";

import { useState } from "react";
import { IconPencil, IconPlus } from "@tabler/icons-react";
import { Badge } from "@geas/ui/components/badge";
import { Button } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar, FilterField, FilterToggle } from "@geas/ui/components/filter-bar";
import { Link } from "@geas/ui/components/link";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { SectionCard } from "@geas/ui/components/section-card";
import { deleteGoal, setGoalOutcome } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { useCatalogCommand } from "@/components/shell/catalog-row";
import { RowActionsButton, RowContextMenu, type RowActionGroups } from "@/components/shell/row-actions";
import { NewDialog } from "@/components/tasks/new-task-button";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { CodeLabel } from "@/components/tasks/group-plan/code-label";
import { ResultDialog } from "@/components/tasks/group-plan/result-dialog";
import { dateBR } from "@/lib/format";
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
  type Answer,
  type GroupPlan,
  type PlanGoal,
  type PlanIndicator,
} from "@/lib/tasks/group-plan";

const ANSWER_BADGE: Record<Answer, "success" | "caution" | "destructive"> = {
  sim: "success",
  parcial: "caution",
  nao: "destructive",
};

/** Entrou ou mudou desde a aprovação; o que mudou está na aba Alterações. */
function Changed() {
  return <Badge variant="info">Alterado</Badge>;
}

export type BoardTask = { id: string; title: string; responsibles: string; due: string; codes: string[] };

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
  hasYearPlan,
  areas,
  today,
  canEdit: editable,
  canPlan,
}: {
  plan: GroupPlan;
  indicators: PlanIndicator[];
  goals: PlanGoal[];
  previous?: { year: number; answers: { code: string; answer: Answer | null; situation: string | null }[] };
  /** `meta:<id>`, `acao:<id>`, `indicador:<código>`: o que entrou ou mudou desde a aprovação. */
  changed: string[];
  tasks: BoardTask[];
  /** Para "Nova ação"; nulo = não pode criar ou o ano não tem plano de ações. */
  taskContext: TaskFormContext | null;
  hasYearPlan: boolean;
  areas: { id: string; name: string; short: string }[];
  today: string;
  canEdit: boolean;
  canPlan: boolean;
}) {
  const [params, setFilters] = useUrlFilters();
  const area = params.get("area") ?? "";
  const missing = params.get("falta") ?? "";
  const [diagnosing, setDiagnosing] = useState<PlanIndicator | null>(null);
  const [goal, setGoal] = useState<{ goal: PlanGoal | null; codes: string[] } | null>(null);
  const [run, running] = useCatalogCommand();
  const [measuring, setMeasuring] = useState<string | null>(null);
  const [newTask, setNewTask] = useState<string | null>(null);
  const marks = new Set(changed);
  const measured = goals.find((item) => item.id === measuring);
  const started = canPlan && plan.status !== "rascunho";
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
      {visible.map((item, index) => {
        const label = labels.get(item.code)!;
        const own = goalsOf(item.code);
        const work = tasks.filter((task) => task.codes.includes(item.code));
        return (
          <div key={item.code} className="grid gap-2">
            {item.area !== visible[index - 1]?.area && (
              <h2 className="m-0 mt-2 text-sm font-semibold text-muted-foreground">{item.area}</h2>
            )}
            <SectionCard id={`indicador-${item.code}`} aria-labelledby={`indicador-${item.code}-titulo`}>
              <header className="grid gap-2 border-b px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-6">
                <h3
                  id={`indicador-${item.code}-titulo`}
                  className="m-0 grid gap-x-4 gap-y-0.5 text-sm font-semibold sm:grid-cols-[6.5rem_minmax(0,1fr)]"
                >
                  <span className="text-muted-foreground">
                    <CodeLabel code={item.code} merged={item.merged} />
                  </span>
                  <span className="max-w-prose text-pretty">{item.text}</span>
                </h3>
                <div className="flex items-start gap-2">
                  {marks.has(`indicador:${item.code}`) && <Changed />}
                  <Badge size="md" variant={item.answer ? ANSWER_BADGE[item.answer] : "muted"}>
                    {answerLabel(item.answer)}
                  </Badge>
                </div>
              </header>
              <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                <section
                  aria-label={`Diagnóstico do indicador ${label}`}
                  className="grid content-start gap-3 border-b p-4 text-sm lg:border-r lg:border-b-0"
                >
                  <div className="flex min-h-7 items-center justify-between gap-2">
                    <h4 className="m-0 text-xs font-semibold text-muted-foreground">Situação atual</h4>
                    {editable && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Editar o diagnóstico do indicador ${label}`}
                        onClick={() => setDiagnosing(item)}
                      >
                        <IconPencil data-icon="inline-start" /> Diagnóstico
                      </Button>
                    )}
                  </div>
                  <p
                    className={
                      item.situation ? "m-0 max-w-prose break-words whitespace-pre-line" : "m-0 text-muted-foreground"
                    }
                  >
                    {item.situation ?? "Ainda não descrita."}
                  </p>
                </section>
                <section aria-label={`Metas do indicador ${label}`} className="grid content-start gap-3 p-4 text-sm">
                  <div className="flex min-h-7 items-center justify-between gap-2">
                    <h4 className="m-0 text-xs font-semibold text-muted-foreground">Metas</h4>
                    {editable && (
                      <Button
                        variant="outline"
                        size="sm"
                        aria-label={`Nova meta no indicador ${label}`}
                        onClick={() => setGoal({ goal: null, codes: [item.code] })}
                      >
                        <IconPlus data-icon="inline-start" /> Nova meta
                      </Button>
                    )}
                  </div>
                  {own.length === 0 ? (
                    <p className="m-0 text-muted-foreground">Nenhuma meta.</p>
                  ) : (
                    <ul className="m-0 grid list-none divide-y p-0">
                      {own.map((entry) => {
                        const actions = goalActions(entry);
                        const others = entry.codes.filter((code) => code !== item.code);
                        return (
                          <RowContextMenu
                            key={entry.id}
                            groups={actions}
                            render={<li className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0" />}
                          >
                            <div className="grid min-w-0 gap-1">
                              <p className="m-0 max-w-prose leading-relaxed">
                                <Statement text={entry.statement} />
                              </p>
                              {entry.results[0] && (
                                <p className="m-0 max-w-prose">
                                  <span className="font-medium">{entry.results[0].result}</span>{" "}
                                  <span className="num text-muted-foreground">em {dateBR(entry.results[0].date)}</span>
                                </p>
                              )}
                              {entry.verification && (
                                <p className="m-0 max-w-prose text-xs whitespace-pre-line text-muted-foreground">
                                  <span className="font-medium">Verificação:</span> {entry.verification}
                                </p>
                              )}
                              <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                {entry.outcome && (
                                  <Badge variant={entry.outcome === "atingida" ? "success" : "muted"}>
                                    {GOAL_OUTCOME_LABELS[entry.outcome]}
                                  </Badge>
                                )}
                                {marks.has(`meta:${entry.id}`) && <Changed />}
                                <span className="num">Prazo: fim de {entry.dueYear}</span>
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
                            </div>
                            {actions.flat().some(Boolean) && (
                              <RowActionsButton
                                groups={actions}
                                label={`Mais ações da meta ${plainStatement(entry.statement).slice(0, 60)}`}
                              />
                            )}
                          </RowContextMenu>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
              <section aria-label={`Ações do indicador ${label}`} className="grid gap-2 border-t p-4 text-sm">
                <div className="flex min-h-7 items-center justify-between gap-2">
                  <h4 className="m-0 text-xs font-semibold text-muted-foreground">Ações para {plan.startYear}</h4>
                  {taskContext && (
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Nova ação no indicador ${label}`}
                      onClick={() => setNewTask(item.code)}
                    >
                      <IconPlus data-icon="inline-start" /> Nova ação
                    </Button>
                  )}
                </div>
                {work.length === 0 ? (
                  <p className="m-0 text-muted-foreground">
                    {hasYearPlan
                      ? "Nenhuma ação com este indicador."
                      : `Crie o Programa de Grupo de ${plan.startYear} em Configurações › Plano do ano para cadastrar ações.`}
                  </p>
                ) : (
                  <ul className="m-0 grid list-none divide-y p-0">
                    {work.map((task) => (
                      <li
                        key={task.id}
                        className="grid gap-x-4 gap-y-0.5 py-1.5 md:grid-cols-[minmax(0,1fr)_14rem_12rem]"
                      >
                        <span className="min-w-0">
                          <Link href={`/acoes/${task.id}`} className="underline-offset-2 hover:underline">
                            {task.title}
                          </Link>{" "}
                          {marks.has(`acao:${task.id}`) && <Changed />}
                        </span>
                        <span className="text-muted-foreground">
                          <span className="sr-only">Responsáveis: </span>
                          {task.responsibles}
                        </span>
                        <span className="num text-muted-foreground">
                          <span className="sr-only">Prazo: </span>
                          {task.due}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </SectionCard>
          </div>
        );
      })}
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
      {newTask && taskContext && (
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
