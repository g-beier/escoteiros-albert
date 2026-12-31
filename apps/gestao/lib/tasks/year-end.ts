// Fim do ano e montagem do seguinte: o que ficou em aberto, o resultado de cada ação e a data de cada evento no ano novo.
// Puro. Trazer e gravar são de `task_year_carry` e `task_checks_settle`.
import { easter } from "@/lib/finance/fees";
import { samePosition } from "@/lib/tasks/duplicate";
import { addDays, daysBetween, monthOf, weekday } from "@/lib/tasks/dates";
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

/** Datas especiais que mudam de dia todo ano, pelo nome. Contadas da Páscoa (dias aceitos) ou "2º domingo de maio". */
const MOVABLE: { name: RegExp; easter?: readonly [number, number]; sunday?: { month: string; nth: number } }[] = [
  { name: /\bcarnaval\b/, easter: [-51, -46] },
  { name: /\bcinzas\b/, easter: [-46, -46] },
  { name: /\bdomingo de ramos\b/, easter: [-7, -7] },
  { name: /\bpaixao\b|\bsexta(-feira)? santa\b/, easter: [-2, -2] },
  { name: /\bpascoa\b/, easter: [0, 0] },
  { name: /\bcorpus christi\b/, easter: [60, 60] },
  { name: /\bdia das maes\b/, sunday: { month: "05", nth: 2 } },
  { name: /\bdia dos pais\b/, sunday: { month: "08", nth: 2 } },
];

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const easterDay = (year: number) => easter(year).toISOString().slice(0, 10);

/**
 * A data de um evento no ano `year` (de um evento de `from`), e se ela fica a definir:
 * - data especial móvel (`MOVABLE`): calculada para o ano novo. Fora do dia esperado no ano de origem, a conta segue o
 *   mesmo deslocamento, a definir;
 * - outra data especial: o mesmo dia do mês, certa (só 29 de fevereiro fica a definir);
 * - o resto: o mesmo dia da semana na mesma posição do mês (2º sábado de maio), a definir.
 */
export function carriedDate(
  event: { title: string; startsOn: string; commemorative: boolean },
  from: number,
  year: number,
): { startsOn: string; pending: boolean } {
  const { startsOn } = event;
  // a transição (novembro e dezembro do ano anterior) continua no ano anterior ao novo
  const source = Number(startsOn.slice(0, 4));
  const target = source + year - from;
  const position = () => samePosition(startsOn, monthOf(`${target}-${startsOn.slice(5, 7)}-01`));
  if (!event.commemorative) return { startsOn: position(), pending: true };

  const title = plain(event.title);
  const movable = MOVABLE.find(({ name }) => name.test(title));
  if (movable?.easter) {
    const [first, last] = movable.easter;
    const offset = daysBetween(easterDay(source), startsOn);
    return { startsOn: addDays(easterDay(target), offset), pending: offset < first || offset > last };
  }
  if (movable?.sunday) {
    const { month, nth } = movable.sunday;
    const expected =
      startsOn.slice(5, 7) === month && weekday(startsOn) === 0 && Math.ceil(Number(startsOn.slice(8)) / 7) === nth;
    return { startsOn: position(), pending: !expected };
  }
  const leap = startsOn.slice(5) === "02-29";
  return { startsOn: `${target}-${leap ? "02-28" : startsOn.slice(5)}`, pending: leap };
}

/**
 * Evento trazido de outro ano fica para revisar? Os do grupo e os de outros órgãos, sempre: data, local e horário são do
 * ano anterior. Data especial, só com a data a definir ou um número no nome ("58 Anos do GEAS"), que muda todo ano.
 */
export const carriedToReview = (event: { title: string; commemorative: boolean }, pending: boolean) =>
  !event.commemorative || pending || /\d/.test(event.title);
