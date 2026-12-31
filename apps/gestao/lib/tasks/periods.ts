// Acompanhamento das ações (035): cada ação combina PERÍODOS (as colunas da grade) com UNIDADES (as linhas), e cada
// célula é um campo só (data feita, OK, NÃO ou "-----"). É o "carregar o acompanhamento para os próximos meses" da
// planilha mensal: a página do mês M mostra, de cada ação ativa em M, as colunas até M, sem copiar nada.
//
//   cadência  mensal     uma coluna por mês, do início ao mês da data
//             continua   uma coluna por mês de `months`; os outros meses do ano não se aplicam e não aparecem na grade
//             etapas     uma coluna por etapa de `stages` (nome e meses próprios; semestre = jan–jul / ago–dez)
//             unica      uma coluna (ação do mês: o mês; sem data fixa: do primeiro ao último mês marcado)
//   unidade   grupo (uma linha), secao (uma por seção, + a do grupo com `groupLine`), pessoa (uma por pessoa)

import { addDays, addMonths, monthOf, monthRange } from "@/lib/tasks/dates";
import type { TaskCheck, TaskOutcome, TaskPlan, TaskRow } from "@/lib/tasks/model";

export type Task = Pick<
  TaskRow,
  "id" | "cadence" | "startsOn" | "dueOn" | "months" | "sectionIds" | "eventStartsOn" | "eventEndsOn" | "planYear"
> &
  Partial<
    Pick<
      TaskRow,
      | "kind"
      | "eventRegistrationUntil"
      | "unit"
      | "groupLine"
      | "stages"
      | "dueKind"
      | "people"
      | "outcome"
      | "outcomeOn"
      | "eventOutcome"
    >
  >;
type Plan = Pick<TaskPlan, "startsOn" | "year">;

/**
 * Fora do acompanhamento: cancelada; a ação de um evento cancelado também. Continua nas
 * listas com a situação, mas não atrasa, não avisa e não recebe marcas (`task_check_set`).
 */
export function closedAs(
  task: { kind?: string } & Partial<Pick<TaskRow, "outcome" | "eventOutcome">>,
): TaskOutcome | null {
  return task.outcome ?? (task.kind === "evento" && task.eventOutcome === "cancelado" ? "cancelada" : null);
}

/** Último mês do plano (dezembro do ano). */
export const planEndMonth = (plan: Pick<TaskPlan, "year">) => `${plan.year}-12-01`;

/** Meses do plano: do início do acompanhamento (pode ser no ano anterior, a "transição") a dezembro. */
export const planMonths = (plan: Plan) => monthRange(plan.startsOn, planEndMonth(plan));

/** Sem data fixa, uma vez: os meses marcados fazem o papel do prazo (sem `dueOn`). */
function hasSingleMonths(task: Pick<Task, "kind" | "cadence">) {
  return task.kind === "sem_data" && task.cadence === "unica";
}

/** Último dia do mês. */
const monthEnd = (month: string) => addDays(addMonths(month, 1), -1);

/**
 * Data da ação: na sem data fixa feita uma vez, o fim do último mês marcado; senão o prazo explícito, ou a data do
 * evento quando ela define a duração do acompanhamento.
 */
export const taskDate = (task: Task) => {
  if (hasSingleMonths(task)) {
    const last = task.months.length ? Math.max(...task.months) : 12;
    return monthEnd(`${task.planYear}-${String(last).padStart(2, "0")}-01`);
  }
  return task.dueOn ?? task.eventEndsOn ?? task.eventStartsOn ?? null;
};

/** Mês em que a ação começa a ser acompanhada. */
export function startMonth(task: Task, plan: Plan): string {
  if (task.dueKind === "mes" && task.dueOn) return monthOf(task.dueOn);
  const start = task.startsOn ? monthOf(task.startsOn) : monthOf(plan.startsOn);
  return start < monthOf(plan.startsOn) ? monthOf(plan.startsOn) : start;
}

/**
 * Meses marcados da sem data fixa feita uma vez, como datas do ano do plano (nenhum marcado = todos, do início do
 * plano a dezembro).
 */
export function selectedSingleMonths(task: Task, plan: Plan): string[] {
  if (!hasSingleMonths(task)) return [];
  return monthRange(`${plan.year}-01-01`, planEndMonth(plan)).filter(
    (month) =>
      month >= monthOf(plan.startsOn) && (!task.months.length || task.months.includes(Number(month.slice(5, 7)))),
  );
}

// Períodos (colunas) ---------------------------------------------------------------------------------------------------

export type Period = {
  /** Valor gravado em `task_checks.period`: 1º dia do mês; nulo na única e nas etapas. */
  key: string | null;
  /** Etapa (`task_checks.stage_id`), nas ações por etapas. */
  stageId: string | null;
  /** Nome da etapa. */
  label?: string;
  kind: "mes" | "etapa" | "unico";
  /** Meses que o período cobre (inclusive). */
  start: string;
  end: string;
  /** Mês fora dos meses da contínua: "-----", não se aplica. */
  na: boolean;
};

/** Colunas da ação no ano todo, em ordem. */
export function taskPeriods(task: Task, plan: Plan): Period[] {
  const y = plan.year;
  if (task.cadence === "mensal") {
    const date = taskDate(task);
    const first = startMonth(task, plan);
    const end = date ? monthOf(date) : planEndMonth(plan);
    return monthRange(first, end < first ? first : end).map((m) => ({
      key: m,
      stageId: null,
      kind: "mes",
      start: m,
      end: m,
      na: false,
    }));
  }
  if (task.cadence === "continua") {
    return monthRange(`${y}-01-01`, `${y}-12-01`).map((m) => ({
      key: m,
      stageId: null,
      kind: "mes",
      start: m,
      end: m,
      na: !task.months.includes(Number(m.slice(5, 7))),
    }));
  }
  if (task.cadence === "etapas") {
    return (task.stages ?? []).map((st) => ({
      key: null,
      stageId: st.id,
      label: st.label,
      kind: "etapa" as const,
      start: st.startsOn,
      end: st.endsOn,
      na: false,
    }));
  }
  const selected = selectedSingleMonths(task, plan);
  if (selected.length) {
    return [{ key: null, stageId: null, kind: "unico", start: selected[0], end: selected.at(-1)!, na: false }];
  }
  const date = taskDate(task);
  const start = startMonth(task, plan);
  const end = date ? monthOf(date) : planEndMonth(plan);
  return [{ key: null, stageId: null, kind: "unico", start, end: end < start ? start : end, na: false }];
}

/** Meses acompanhados (mensal; contínua sem os que não se aplicam), em ordem. Mantido para os avisos. */
export function trackedMonths(task: Task, plan: Plan): string[] {
  if (task.cadence !== "mensal" && task.cadence !== "continua") return [];
  return taskPeriods(task, plan)
    .filter((p) => !p.na)
    .map((p) => p.key!);
}

// Unidades (linhas) ----------------------------------------------------------------------------------------------------

export type Unit = { kind: "grupo" | "secao" | "pessoa"; sectionId: string | null; associateId: string | null };

export function taskUnits(task: Task): Unit[] {
  const unit = task.unit ?? "grupo";
  if (unit === "secao")
    return [
      ...task.sectionIds.map((sectionId) => ({ kind: "secao" as const, sectionId, associateId: null })),
      ...(task.groupLine ? [{ kind: "grupo" as const, sectionId: null, associateId: null }] : []),
    ];
  if (unit === "pessoa")
    return (task.people ?? []).map((p) => ({ kind: "pessoa" as const, sectionId: null, associateId: p.associateId }));
  return [{ kind: "grupo", sectionId: null, associateId: null }];
}

// Marcas ---------------------------------------------------------------------------------------------------------------

export type CheckKey = {
  period: string | null;
  stageId?: string | null;
  sectionId: string | null;
  associateId?: string | null;
};
export const checkKey = (taskId: string, key: CheckKey) =>
  `${taskId}|${key.period ?? ""}|${key.stageId ?? ""}|${key.sectionId ?? ""}|${key.associateId ?? ""}`;

/** Marcas por chave (`checkKey`). */
export function indexChecks(checks: TaskCheck[]): Map<string, TaskCheck> {
  return new Map(checks.map((c) => [checkKey(c.taskId, c), c]));
}

/** Marca conta como feita: OK, "-----" (não se aplica) ou data feita. */
/** Feita: OK, ----- ou com data; a marca prevista (data futura, 050) ainda não conta até ser confirmada. */
export const isDone = (check: TaskCheck | undefined) =>
  !!check && !check.planned && (check.value === "ok" || check.value === "na" || check.doneOn !== null);

const cellCheck = (task: Task, period: Period, unit: Unit, index: Map<string, TaskCheck>) =>
  index.get(
    checkKey(task.id, {
      period: period.key,
      stageId: period.stageId,
      sectionId: unit.sectionId,
      associateId: unit.associateId,
    }),
  );

/** O período está feito: todas as linhas marcadas (os meses que não se aplicam contam como feitos). */
function periodDone(task: Task, period: Period, units: Unit[], index: Map<string, TaskCheck>) {
  return period.na || units.every((u) => isDone(cellCheck(task, period, u, index)));
}

/**
 * Mês em que o período ficou feito: a data feita mais recente das linhas; marca sem data conta no mês em que foi gravada
 * (a data só aparece quando informada).
 */
function periodDoneMonth(task: Task, period: Period, units: Unit[], index: Map<string, TaskCheck>) {
  let last = period.start;
  for (const u of units) {
    const check = cellCheck(task, period, u, index);
    const done = check ? (check.doneOn ?? check.markedOn) : undefined;
    if (done && monthOf(done) > last) last = monthOf(done);
  }
  return last;
}

/**
 * O período aparece na página do mês `month`?
 * - mês (mensal, contínua): só no próprio mês e nos seguintes como histórico (`visibleIn` decide pela ação);
 * - etapa e única: em todos os meses do período, feito ou não (etapa "fev-mar" aparece em fevereiro e em março, mesmo
 *   com tudo OK em fevereiro); depois do fim, só se ficou sem marca (atrasado) ou até o mês em que ficou feito.
 */
function spanVisible(task: Task, period: Period, units: Unit[], index: Map<string, TaskCheck>, month: string) {
  if (month < period.start) return false;
  if (month <= period.end) return true;
  if (periodDone(task, period, units, index)) return month <= periodDoneMonth(task, period, units, index);
  return true;
}

/**
 * A ação aparece na página do mês `month`?
 * - mensal: do mês de início ao mês da data;
 * - contínua: no ano do plano, a partir do primeiro mês que se aplica;
 * - sem data fixa feita uma vez: nos meses marcados; depois de um mês marcado que passou sem ficar feita, também nos
 *   meses seguintes, marcados ou não (fica "em aberto"), até o mês em que ficou feita (ou até dezembro);
 * - etapas e única: nos meses de cada período; depois do fim, enquanto não ficou feito (feito, até o mês em que ficou);
 * - cancelada: nos meses dela, sem passar adiante depois do mês em que foi cancelada.
 */
export function visibleIn(task: Task, month: string, checks: Map<string, TaskCheck>, plan: Plan): boolean {
  if (month < monthOf(plan.startsOn) || month > planEndMonth(plan)) return false;
  const selected = selectedSingleMonths(task, plan);
  if (closedAs(task)) {
    const until = task.outcomeOn ? monthOf(task.outcomeOn) : "";
    const spans = taskPeriods(task, plan).filter((p) => !p.na);
    if (task.cadence === "continua") return spans.length > 0 && month >= spans[0].start && month <= until;
    if (!spans.some((p) => month >= p.start)) return false;
    if (month <= until) return true;
    return hasSingleMonths(task) ? selected.includes(month) : spans.some((p) => month >= p.start && month <= p.end);
  }
  if (hasSingleMonths(task)) {
    if (!selected.length || month < selected[0]) return false;
    const period = taskPeriods(task, plan)[0];
    const units = taskUnits(task);
    const done = periodDone(task, period, units, checks);
    const doneMonth = done ? periodDoneMonth(task, period, units, checks) : null;
    if (doneMonth && month > doneMonth) return false;
    if (selected.includes(month) || month === doneMonth) return true;
    // mês não marcado: aparece se um mês marcado anterior passou sem a ação feita
    const previous = selected.filter((m) => m < month).at(-1);
    return !!previous && (!doneMonth || doneMonth > previous);
  }
  const periods = taskPeriods(task, plan);
  if (task.cadence === "mensal") return periods.length > 0 && month >= periods[0].start && month <= periods.at(-1)!.end;
  if (task.cadence === "continua") {
    const first = periods.find((p) => !p.na);
    return !!first && month >= first.start;
  }
  const units = taskUnits(task);
  return periods.some((p) => spanVisible(task, p, units, checks, month));
}

// Grade ----------------------------------------------------------------------------------------------------------------

export type GridCell = {
  check: TaskCheck | null;
  /** Não se aplica (mês fora da contínua). */
  na: boolean;
  done: boolean;
  /** Passou do período (ou do prazo) sem marca. */
  late: boolean;
};

export type Grid = {
  columns: (Period & { current: boolean })[];
  rows: Unit[];
  /** cells[linha][coluna] */
  cells: GridCell[][];
};

/**
 * Grade da ação na página de `month` (`month` = fim do plano mostra o ano todo): colunas = períodos que se aplicam e já
 * começaram até `month`; linhas = unidades. Atrasada = período encerrado (ou prazo vencido, na única) sem marca.
 */
export function taskGrid(task: Task, month: string, checks: Map<string, TaskCheck>, plan: Plan, today: string): Grid {
  const current = monthOf(today);
  const units = taskUnits(task);
  // meses que não se aplicam (fora da contínua) não viram coluna
  const columns = taskPeriods(task, plan)
    .filter((p) => !p.na && p.start <= month)
    .map((p) => ({ ...p, current: p.start <= month && month <= p.end }));
  const date = taskDate(task);
  const closed = closedAs(task) !== null;
  const cells = units.map((u) =>
    columns.map((p) => {
      const check = cellCheck(task, p, u, checks) ?? null;
      const done = p.na || isDone(check ?? undefined);
      const overdue = p.kind === "unico" ? !!date && date < today : p.end < current;
      return { check, na: p.na, done, late: !done && !closed && overdue };
    }),
  );
  return { columns, rows: units, cells };
}

// Situação -------------------------------------------------------------------------------------------------------------

export type TaskState = "feita" | "atrasada" | "sem_marca" | "em_dia" | TaskOutcome;
export const TASK_STATE_LABELS: Record<TaskState, string> = {
  feita: "Feita",
  atrasada: "Atrasada",
  sem_marca: "Sem marca",
  em_dia: "Em dia",
  cancelada: "Cancelada",
};

/**
 * Situação da ação hoje:
 * - cancelada: foi tirada do acompanhamento (`closedAs`), qualquer que seja a marca;
 * - feita: todas as células de todos os períodos feitas (mensal: o mês da data feito em todas as linhas: OK, "-----"
 *   ou data feita);
 * - atrasada: única ou por etapas com algum período encerrado (ou o prazo vencido) sem marca;
 * - sem_marca: mensal/contínua com algum mês anterior ao atual sem marca;
 * - em_dia: o resto.
 */
export function taskState(task: Task, checks: Map<string, TaskCheck>, plan: Plan, today: string): TaskState {
  const closed = closedAs(task);
  if (closed) return closed;
  const units = taskUnits(task);
  const periods = taskPeriods(task, plan);
  if (task.cadence === "mensal" && periods.length > 0) {
    if (periodDone(task, periods.at(-1)!, units, checks)) return "feita";
  }
  if (task.cadence === "unica" || task.cadence === "etapas") {
    if (periods.every((p) => periodDone(task, p, units, checks))) return "feita";
    const grid = taskGrid(task, planEndMonth(plan), checks, plan, today);
    return grid.cells.some((row) => row.some((c) => c.late)) ? "atrasada" : "em_dia";
  }
  return missingMonths(task, checks, plan, today).length ? "sem_marca" : "em_dia";
}

/**
 * Meses anteriores ao atual com alguma linha sem marca (mensal e contínua; os que não se aplicam não contam). Na sem
 * data fixa feita uma vez: os meses marcados que já passaram enquanto ela não está feita.
 */
export function missingMonths(task: Task, checks: Map<string, TaskCheck>, plan: Plan, today: string): string[] {
  if (closedAs(task)) return [];
  const current = monthOf(today);
  const units = taskUnits(task);
  if (hasSingleMonths(task)) {
    const period = taskPeriods(task, plan)[0];
    if (!period || periodDone(task, period, units, checks)) return [];
    return selectedSingleMonths(task, plan).filter((m) => m < current);
  }
  if (task.cadence !== "mensal" && task.cadence !== "continua") return [];
  return taskPeriods(task, plan)
    .filter((p) => !p.na && p.start < current && units.some((u) => !cellCheck(task, p, u, checks)))
    .map((p) => p.key!);
}

/**
 * Sem data fixa feita uma vez: o primeiro mês marcado que já passou com a ação por fazer ("em aberto desde mar."), ou
 * nulo. Depois do último mês marcado a ação está atrasada.
 */
export function openSince(task: Task, checks: Map<string, TaskCheck>, plan: Plan, today: string): string | null {
  if (!hasSingleMonths(task)) return null;
  return missingMonths(task, checks, plan, today)[0] ?? null;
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
