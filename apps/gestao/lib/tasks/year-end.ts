// Fim do ano e montagem do seguinte: o que ficou em aberto, o resultado de cada ação e a data de cada evento no ano novo.
// Puro. Trazer e gravar são de `task_year_carry` e `task_checks_settle`.
import { brazilHolidays } from "@/lib/finance/fees";
import { samePosition } from "@/lib/tasks/duplicate";
import { monthOf, weekday } from "@/lib/tasks/dates";
import type { TaskCheck, TaskPlan } from "@/lib/tasks/model";
import { checkKey, closedAs, isDone, taskPeriods, taskUnits, type CheckKey, type Task } from "@/lib/tasks/periods";

type Plan = Pick<TaskPlan, "startsOn" | "year">;
export type OpenCell = Required<CheckKey> & { taskId: string; month: string };
export type YearResult = "feita" | "em_parte" | "nao_feita" | "cancelada" | "em_aberto";

export const YEAR_RESULTS: readonly YearResult[] = ["feita", "em_parte", "nao_feita", "cancelada", "em_aberto"];
/** Um e vários: "1 feita", "3 feitas". */
export const YEAR_RESULT_LABELS: Record<YearResult, readonly [string, string]> = {
  feita: ["feita", "feitas"],
  em_parte: ["feita em parte", "feitas em parte"],
  nao_feita: ["não feita", "não feitas"],
  cancelada: ["cancelada", "canceladas"],
  em_aberto: ["em aberto", "em aberto"],
};

/** Respondida: feita ou NÃO. Só a observação, ou a data futura que ninguém confirmou, não responde. */
const isAnswered = (check: TaskCheck | undefined) =>
  !!check && !check.planned && (check.value !== null || check.doneOn !== null);

/** As caixas do ano todo, com a marca de cada uma. */
function cellsOf(task: Task, checks: Map<string, TaskCheck>, plan: Plan) {
  const units = taskUnits(task);
  return taskPeriods(task, plan)
    .filter((period) => !period.na)
    .flatMap((period) =>
      units.map((unit) => {
        const key = {
          period: period.key,
          stageId: period.stageId,
          sectionId: unit.sectionId,
          associateId: unit.associateId,
        };
        return { key, period, check: checks.get(checkKey(task.id, key)) };
      }),
    );
}

/**
 * O que falta responder na ação para o ano encerrar: as caixas sem marca, inclusive as dos meses que ainda não chegaram.
 * Nada na cancelada, nem na preparação cujo último mês (o do evento) já está feito.
 */
export function openCells(task: Task, checks: Map<string, TaskCheck>, plan: Plan): OpenCell[] {
  if (closedAs(task)) return [];
  const cells = cellsOf(task, checks, plan);
  if (task.cadence === "mensal") {
    const last = cells.at(-1)?.period;
    if (cells.filter((cell) => cell.period === last).every((cell) => isDone(cell.check))) return [];
  }
  return cells
    .filter((cell) => !isAnswered(cell.check))
    .map(({ key, period }) => ({ taskId: task.id, ...key, month: period.end }));
}

/** O resultado da ação no ano: em aberto enquanto falta resposta; depois, por quantas caixas foram feitas. */
export function yearResult(task: Task, checks: Map<string, TaskCheck>, plan: Plan): YearResult {
  if (closedAs(task)) return "cancelada";
  if (openCells(task, checks, plan).length) return "em_aberto";
  const { done, total } = progress(task, checks, plan);
  const last = task.cadence === "mensal" ? taskPeriods(task, plan).at(-1) : undefined;
  const finished = last && cellsOf(task, checks, plan).filter((cell) => cell.period.key === last.key);
  if (done === total || finished?.every((cell) => isDone(cell.check))) return "feita";
  return done ? "em_parte" : "nao_feita";
}

/** Caixas feitas e o total do ano. */
export function progress(task: Task, checks: Map<string, TaskCheck>, plan: Plan) {
  const cells = cellsOf(task, checks, plan);
  return { done: cells.filter((cell) => isDone(cell.check)).length, total: cells.length };
}

/**
 * A data de um evento no ano `year` (de um evento de `from`), e se ela fica a definir:
 * - feriado conhecido: a data dele no ano novo, também os móveis (Carnaval, Corpus Christi);
 * - outra data especial: o mesmo dia do mês. As de domingo podem ser móveis (Páscoa, Dia das Mães): ficam a definir;
 * - o resto: o mesmo dia da semana na mesma posição do mês (2º sábado de maio), a definir.
 */
export function carriedDate(
  event: { startsOn: string; commemorative: boolean },
  from: number,
  year: number,
): { startsOn: string; pending: boolean } {
  // a transição (novembro e dezembro do ano anterior) continua no ano anterior ao novo
  const target = Number(event.startsOn.slice(0, 4)) + year - from;
  if (event.commemorative) {
    const before = [...brazilHolidays(Number(event.startsOn.slice(0, 4)))];
    const after = [...brazilHolidays(target)];
    const index = before.indexOf(event.startsOn);
    // as duas listas têm a mesma ordem; com tamanhos diferentes, dois feriados caíram no mesmo dia
    if (index >= 0 && before.length === after.length) return { startsOn: after[index]!, pending: false };
    const day = event.startsOn.slice(5) === "02-29" ? "02-28" : event.startsOn.slice(5);
    return { startsOn: `${target}-${day}`, pending: weekday(event.startsOn) === 0 };
  }
  return {
    startsOn: samePosition(event.startsOn, monthOf(`${target}-${event.startsOn.slice(5, 7)}-01`)),
    pending: true,
  };
}
