// Página (e documento) do mês: as ações ativas no mês, em blocos por tipo (como a planilha) ou por responsável, cada uma
// com a grade do acompanhamento (colunas = períodos até o mês, linhas = grupo, seções ou pessoas). Usada pela tela /acoes/mes/[mes] e pelo PDF do mês.

import { monthHeading } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, sectionFill, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import {
  CHECK_LABELS,
  MONTH_BLOCKS,
  SEMESTER_LABELS,
  type TaskCheck,
  type TaskPlan,
  type TaskRow,
} from "@/lib/tasks/model";
import { indexChecks, semesterOf, taskGrid, taskState, visibleIn, type TaskState } from "@/lib/tasks/periods";

/** Coluna da grade: "FEVEREIRO", "NOV/26", "1º SEMESTRE" ou vazio (única). */
export type GridColumn = { key: string; period: string | null; label: string; current: boolean; na: boolean };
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
  /** O que a célula mostra: "04.4", "OK", "NÃO", "-----" ou vazio. */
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
};

/** Texto da célula: a data feita ("04.4"), senão a marca, senão "-----" quando não se aplica. */
export function cellText(cell: { check: TaskCheck | null; na: boolean }): string {
  if (cell.check?.doneOn) return `${cell.check.doneOn.slice(8, 10)}.${Number(cell.check.doneOn.slice(5, 7))}`;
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
  currentMonth?: string;
}): MonthCard {
  const { task, month, checks, plan, today } = input;
  const gridView = () => {
    const grid = taskGrid(task, month, checks, plan, today);
    const person = new Map(task.people.map((p) => [p.associateId, p.nickname ?? p.name]));
    return {
      columns: grid.columns.map((c) => ({
        key: c.key ?? "unico",
        period: c.key,
        label:
          c.kind === "mes"
            ? monthHeading(c.key!, c.key! < `${plan.year}-01-01`)
            : c.kind === "semestre"
              ? SEMESTER_LABELS[semesterOf(c.key!)].toUpperCase()
              : "",
        current: input.currentMonth ? c.start <= input.currentMonth && input.currentMonth <= c.end : c.current,
        na: c.na,
      })),
      rows: grid.rows.map((u) => ({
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
        fill: u.sectionId ? sectionFill(input.branchOf(u.sectionId)) : null,
      })),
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
  };
}

/** Blocos da página do mês. */
export function monthBlocks(input: {
  tasks: TaskRow[];
  checks: TaskCheck[];
  plan: Pick<TaskPlan, "startsOn" | "year">;
  month: string;
  today: string;
  sectionName: (id: string) => string;
  branchOf: (id: string) => string | null;
  onlyMine?: boolean;
  byResponsible?: boolean;
}): MonthBlock[] {
  const index = indexChecks(input.checks);
  const cards = input.tasks
    .filter((t) => visibleIn(t, input.month, index, input.plan) && (!input.onlyMine || t.mine))
    .map((task) => monthCard({ ...input, task, checks: index }));
  if (input.byResponsible) {
    return [...new Set(cards.map((c) => c.responsible))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((label) => ({ label, cards: cards.filter((c) => c.responsible === label) }));
  }
  return MONTH_BLOCKS.filter(
    (block) => block.kinds.includes("evento") || cards.some((c) => block.kinds.includes(c.task.kind)),
  ).map((block) => ({ label: block.label, cards: cards.filter((c) => block.kinds.includes(c.task.kind)) }));
}
