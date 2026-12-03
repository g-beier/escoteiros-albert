// Página (e documento) do mês: as ações ativas no mês, em blocos por tipo (como a planilha) ou por responsável, cada uma
// com a grade do acompanhamento (colunas = períodos até o mês, linhas = grupo, seções ou pessoas). Usada pela tela /acoes/mes/[mes] e pelo PDF do mês.

import { compareSections } from "@/lib/associates/model";
import { dayMonth, monthHeading, monthName } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, sectionFill, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import {
  AREA_COLOR_FILL,
  type AreaColor,
  CHECK_LABELS,
  MONTH_BLOCKS,
  type TaskCheck,
  type TaskPlan,
  type TaskRow,
} from "@/lib/tasks/model";
import { indexChecks, planMonths, taskGrid, taskState, visibleIn, type TaskState } from "@/lib/tasks/periods";

/** Coluna da grade: "FEVEREIRO", "NOV/26", a etapa ("1º SEMESTRE", com os meses em `sub`: "JAN–JUL") ou vazio (única). */
export type GridColumn = {
  key: string;
  period: string | null;
  stageId: string | null;
  label: string;
  sub?: string;
  current: boolean;
  na: boolean;
};

const shortMonth = (month: string) => monthName(month).slice(0, 3).toUpperCase();
/** Meses de uma etapa: "JAN–JUL", ou só "JUL". */
export const stageWindow = (start: string, end: string) =>
  start === end ? shortMonth(start) : `${shortMonth(start)}–${shortMonth(end)}`;
/** Linha da grade: seção (com a cor do ramo), grupo ou pessoa. */
export type GridRow = {
  key: string;
  label: string;
  sectionId: string | null;
  associateId: string | null;
  /** Cor da seção (nulo no grupo e nas pessoas). */
  fill: string | null;
};
export type GridCellView = {
  check: TaskCheck | null;
  na: boolean;
  done: boolean;
  late: boolean;
  /** O que a célula mostra: "4.4", "OK", "NÃO", "-----" ou vazio. */
  text: string;
};

export type MonthCard = {
  task: TaskRow;
  fill: string;
  responsible: string;
  date: string;
  origin: string;
  columns: GridColumn[];
  rows: GridRow[];
  /** cells[linha][coluna] */
  cells: GridCellView[][];
  state: TaskState;
  /** Hoje (São Paulo) no servidor: a caixa decide "prevista" / "a confirmar" (050). */
  today: string;
};

/** Texto da célula: a data feita ("4.4"), senão a marca, senão "-----" quando não se aplica. */
export function cellText(cell: { check: Pick<TaskCheck, "doneOn" | "value"> | null; na: boolean }): string {
  if (cell.check?.doneOn) return dayMonth(cell.check.doneOn);
  if (cell.check?.value) return CHECK_LABELS[cell.check.value];
  return cell.na ? CHECK_LABELS.na : "";
}

export type MonthBlock = { label: string; cards: MonthCard[] };

/** Cartão de uma ação na página de `month` (`month` = fim do plano mostra o ano todo, como no detalhe). */
export function monthCard(input: {
  task: TaskRow;
  month: string;
  checks: Map<string, TaskCheck>;
  plan: Pick<TaskPlan, "startsOn" | "year">;
  today: string;
  sectionName: (id: string) => string;
  branchOf: (id: string) => string | null;
  groupRowColor?: AreaColor;
  scouterBranchOf?: (associateId: string) => string | null;
  currentMonth?: string;
}): MonthCard {
  const { task, month, checks, plan, today } = input;
  const gridView = () => {
    const sections = task.sectionIds
      .map((id) => ({ id, branch: input.branchOf(id), name: input.sectionName(id) }))
      .sort(compareSections);
    const grid = taskGrid({ ...task, sectionIds: sections.map((section) => section.id) }, month, checks, plan, today);
    const person = new Map(
      task.people.map((p) => [p.associateId, p.nickname?.trim() || p.name.trim().split(/\s+/)[0]]),
    );
    return {
      columns: grid.columns.map((c) => ({
        key: c.key ?? c.stageId ?? "unico",
        period: c.key,
        stageId: c.stageId,
        label:
          c.kind === "mes"
            ? monthHeading(c.key!, c.key! < `${plan.year}-01-01`)
            : c.kind === "etapa"
              ? (c.label ?? "").toUpperCase()
              : "",
        sub: c.kind === "etapa" ? stageWindow(c.start, c.end) : undefined,
        current: input.currentMonth ? c.start <= input.currentMonth && input.currentMonth <= c.end : c.current,
        na: c.na,
      })),
      rows: grid.rows.map((u) => {
        const scouterBranch = u.associateId ? input.scouterBranchOf?.(u.associateId) : null;
        return {
          key: `${u.sectionId ?? ""}|${u.associateId ?? ""}`,
          label: u.sectionId
            ? input.sectionName(u.sectionId)
            : u.associateId
              ? (person.get(u.associateId) ?? "?")
              : task.unit === "secao"
                ? "Grupo"
                : "",
          sectionId: u.sectionId,
          associateId: u.associateId,
          fill: u.sectionId
            ? sectionFill(input.branchOf(u.sectionId))
            : u.kind === "grupo" && task.unit === "secao"
              ? AREA_COLOR_FILL[input.groupRowColor ?? "azul"]
              : scouterBranch
                ? sectionFill(scouterBranch)
                : null,
        };
      }),
      cells: grid.cells.map((row) => row.map((c) => ({ ...c, text: cellText(c) }))),
    };
  };
  return {
    task,
    fill: taskFill(task.responsibles, input.branchOf),
    responsible: responsiblesLabel(task.responsibles),
    date: taskDateLabel(task, plan.year),
    origin: originsLabel(task.origins),
    ...gridView(),
    state: taskState(task, checks, plan, today),
    today,
  };
}

/** Meses civis em que existe pelo menos uma ação visível, considerando todos os planos. */
export function monthsWithActions(tasks: TaskRow[], checks: TaskCheck[], plans: TaskPlan[]): string[] {
  const index = indexChecks(checks);
  const months = new Set<string>();
  const byPlan = new Map(plans.map((plan) => [plan.id, { plan, months: planMonths(plan) }]));
  for (const task of tasks) {
    const owner = byPlan.get(task.planId);
    if (!owner) continue;
    for (const month of owner.months) {
      if (!months.has(month) && visibleIn(task, month, index, owner.plan)) months.add(month);
    }
  }
  return [...months].sort();
}

/** Blocos da página do mês. */
export function monthBlocks(input: {
  tasks: TaskRow[];
  checks: TaskCheck[];
  plans: TaskPlan[];
  month: string;
  today: string;
  sectionName: (id: string) => string;
  branchOf: (id: string) => string | null;
  groupRowColor?: AreaColor;
  scouterBranchOf?: (associateId: string) => string | null;
  onlyMine?: boolean;
  byResponsible?: boolean;
}): MonthBlock[] {
  const index = indexChecks(input.checks);
  const byPlan = new Map(input.plans.map((plan) => [plan.id, plan]));
  const cards = input.tasks.flatMap((task) => {
    const plan = byPlan.get(task.planId);
    if (!plan || (input.onlyMine && !task.mine) || !visibleIn(task, input.month, index, plan)) return [];
    return [monthCard({ ...input, task, plan, checks: index })];
  });
  if (input.byResponsible) {
    return [...new Set(cards.map((c) => c.responsible))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((label) => ({ label, cards: cards.filter((c) => c.responsible === label) }));
  }
  return MONTH_BLOCKS.filter(
    (block) => block.kinds.includes("evento") || cards.some((c) => block.kinds.includes(c.task.kind)),
  ).map((block) => {
    const inBlock = cards.filter((c) => block.kinds.includes(c.task.kind));
    // Datas: eventos e ações do mês por data (a ação do mês, com prazo no último dia, fica depois dos eventos do mês)
    if (block.kinds.includes("evento")) {
      const when = (c: MonthCard) => c.task.eventStartsOn ?? c.task.dueOn ?? "9999-12-31";
      inBlock.sort((a, b) => when(a).localeCompare(when(b)));
    }
    return { label: block.label, cards: inBlock };
  });
}
