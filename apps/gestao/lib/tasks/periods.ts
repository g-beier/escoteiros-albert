// Acompanhamento das ações: que linhas cada ação tem, em que meses aparece e em que pé está. É o "carregar o
// acompanhamento para os próximos meses" da planilha mensal: a página do mês M mostra, de cada ação ativa em M, as
// marcas dos meses anteriores (só leitura) e a do mês M (editável), sem copiar nada.

import { addMonths, monthOf, monthRange } from "@/lib/tasks/dates";
import type { TaskCheck, TaskPlan, TaskRow } from "@/lib/tasks/model";

type Task = Pick<
  TaskRow,
  "id" | "cadence" | "startsOn" | "dueOn" | "months" | "sectionIds" | "eventStartsOn" | "eventEndsOn" | "planYear"
> &
  Partial<Pick<TaskRow, "kind" | "eventRegistrationUntil">>;
type Plan = Pick<TaskPlan, "startsOn" | "year">;

/** Último mês do plano (dezembro do ano). */
export const planEndMonth = (plan: Pick<TaskPlan, "year">) => `${plan.year}-12-01`;

/** Meses do plano: do início do acompanhamento (pode ser no ano anterior, a "transição") a dezembro. */
export const planMonths = (plan: Plan) => monthRange(plan.startsOn, planEndMonth(plan));

/** Data da ação: o prazo; senão, numa inscrição, o fim das inscrições do evento; senão o fim (ou início) do evento. */
export const taskDate = (
  task: Pick<Task, "dueOn" | "eventEndsOn" | "eventStartsOn"> &
    Partial<Pick<TaskRow, "kind" | "eventRegistrationUntil">>,
) =>
  task.dueOn ??
  (task.kind === "inscricao" ? task.eventRegistrationUntil : null) ??
  task.eventEndsOn ??
  task.eventStartsOn ??
  null;

/** Mês em que a ação começa a ser acompanhada. */
export function startMonth(task: Task, plan: Plan): string {
  const start = task.startsOn ? monthOf(task.startsOn) : monthOf(plan.startsOn);
  return start < monthOf(plan.startsOn) ? monthOf(plan.startsOn) : start;
}

/** Meses acompanhados (mensal e contínua), em ordem. */
export function trackedMonths(task: Task, plan: Plan): string[] {
  if (task.cadence === "mensal") {
    const date = taskDate(task);
    const end = date ? monthOf(date) : planEndMonth(plan);
    return monthRange(startMonth(task, plan), end < startMonth(task, plan) ? startMonth(task, plan) : end);
  }
  if (task.cadence === "continua") {
    return [...task.months].sort((a, b) => a - b).map((m) => `${plan.year}-${String(m).padStart(2, "0")}-01`);
  }
  return [];
}

export type CheckKey = { period: string | null; sectionId: string | null };
export const checkKey = (taskId: string, key: CheckKey) => `${taskId}|${key.period ?? ""}|${key.sectionId ?? ""}`;

/** Marcas por chave (`checkKey`). */
export function indexChecks(checks: TaskCheck[]): Map<string, TaskCheck> {
  return new Map(checks.map((c) => [checkKey(c.taskId, c), c]));
}

/** Marca conta como feita: OK, "não se aplica" ou data feita. */
export const isDone = (check: TaskCheck | undefined) =>
  !!check && (check.value === "ok" || check.value === "na" || check.doneOn !== null);

export type TrackRow = CheckKey & {
  /** Mês ou seção (rótulo resolvido pela tela). */
  check: TaskCheck | undefined;
  /** Linha do mês da página (as anteriores são histórico). */
  current: boolean;
};

/** Mês em que a ação ficou feita (a última marca feita; OK sem data conta no mês de início), ou nulo. A tela grava a
 * data de hoje junto com o OK das ações únicas e por seção (`setCheck`). */
function doneMonth(task: Task, index: Map<string, TaskCheck>, plan: Plan): string | null {
  if (task.cadence === "unica") {
    const c = index.get(checkKey(task.id, { period: null, sectionId: null }));
    if (!isDone(c)) return null;
    return c?.doneOn ? monthOf(c.doneOn) : startMonth(task, plan);
  }
  if (task.cadence === "por_secao") {
    if (task.sectionIds.length === 0) return null;
    let last: string | null = null;
    for (const sectionId of task.sectionIds) {
      const c = index.get(checkKey(task.id, { period: null, sectionId }));
      if (!isDone(c)) return null;
      const m = c?.doneOn ? monthOf(c.doneOn) : startMonth(task, plan);
      if (!last || m > last) last = m;
    }
    return last;
  }
  return null;
}

/**
 * A ação aparece na página do mês `month`?
 * - mensal: do mês de início ao mês da data;
 * - contínua: a partir do primeiro mês marcado (as linhas são os meses marcados até `month`);
 * - por seção e única: do início até o mês em que ficou feita; sem marca, continua aparecendo (atrasada).
 */
export function visibleIn(task: Task, month: string, checks: Map<string, TaskCheck>, plan: Plan): boolean {
  if (month < monthOf(plan.startsOn) || month > planEndMonth(plan)) return false;
  if (task.cadence === "mensal") {
    const months = trackedMonths(task, plan);
    return months.length > 0 && month >= months[0] && month <= months[months.length - 1];
  }
  if (task.cadence === "continua") {
    const months = trackedMonths(task, plan);
    return months.length > 0 && month >= months[0];
  }
  if (month < startMonth(task, plan)) return false;
  const done = doneMonth(task, checks, plan);
  if (done) return month <= done;
  return true;
}

/** Linhas do cartão da ação na página de `month`: meses até `month` (mensal, contínua), seções ou a marca única. */
export function rowsFor(task: Task, month: string, checks: Map<string, TaskCheck>, plan: Plan): TrackRow[] {
  const get = (key: CheckKey) => checks.get(checkKey(task.id, key));
  if (task.cadence === "mensal" || task.cadence === "continua") {
    return trackedMonths(task, plan)
      .filter((m) => m <= month)
      .map((period) => ({
        period,
        sectionId: null,
        check: get({ period, sectionId: null }),
        current: period === month,
      }));
  }
  if (task.cadence === "por_secao") {
    return task.sectionIds.map((sectionId) => ({
      period: null,
      sectionId,
      check: get({ period: null, sectionId }),
      current: true,
    }));
  }
  return [{ period: null, sectionId: null, check: get({ period: null, sectionId: null }), current: true }];
}

export type TaskState = "feita" | "atrasada" | "sem_marca" | "em_dia";
export const TASK_STATE_LABELS: Record<TaskState, string> = {
  feita: "Feita",
  atrasada: "Atrasada",
  sem_marca: "Sem marca",
  em_dia: "Em dia",
};

/**
 * Situação da ação hoje:
 * - feita: única/por seção com todas as marcas feitas; mensal com a marca do mês da data OK;
 * - atrasada: única/por seção com o prazo vencido e sem marca feita;
 * - sem_marca: mensal/contínua com algum mês anterior ao atual sem marca;
 * - em_dia: o resto.
 */
export function taskState(task: Task, checks: Map<string, TaskCheck>, plan: Plan, today: string): TaskState {
  const current = monthOf(today);
  if (task.cadence === "unica" || task.cadence === "por_secao") {
    if (doneMonth(task, checks, plan) !== null) return "feita";
    const date = taskDate(task);
    return date && date < today ? "atrasada" : "em_dia";
  }
  const months = trackedMonths(task, plan);
  if (task.cadence === "mensal" && months.length > 0) {
    const last = checks.get(checkKey(task.id, { period: months[months.length - 1], sectionId: null }));
    if (last?.value === "ok") return "feita";
  }
  const missing = months.some((m) => m < current && !checks.get(checkKey(task.id, { period: m, sectionId: null })));
  return missing ? "sem_marca" : "em_dia";
}

/** Meses anteriores ao atual sem marca (mensal e contínua). */
export function missingMonths(task: Task, checks: Map<string, TaskCheck>, plan: Plan, today: string): string[] {
  const current = monthOf(today);
  return trackedMonths(task, plan).filter(
    (m) => m < current && !checks.get(checkKey(task.id, { period: m, sectionId: null })),
  );
}

/** Mês anterior e seguinte (navegação da página do mês), dentro do plano. */
export function neighbourMonths(month: string, plan: Plan): { previous: string | null; next: string | null } {
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  return {
    previous: previous >= monthOf(plan.startsOn) ? previous : null,
    next: next <= planEndMonth(plan) ? next : null,
  };
}

/** Mês da página quando nenhum é pedido: o atual, se estiver no plano; senão o primeiro (ou último) dele. */
export function defaultMonth(plan: Plan, today: string): string {
  const current = monthOf(today);
  if (current < monthOf(plan.startsOn)) return monthOf(plan.startsOn);
  if (current > planEndMonth(plan)) return planEndMonth(plan);
  return current;
}
