// Página (e documento) do mês: as ações ativas no mês, em blocos por tipo (como a planilha) ou por responsável, cada uma
// com o acompanhamento dos meses anteriores e o do mês. Usada pela tela /acoes/mes/[mes] e pelo PDF do mês.

import { monthHeading } from "@/lib/tasks/dates";
import { originsLabel, responsiblesLabel, taskDateLabel, taskFill } from "@/lib/tasks/labels";
import { MONTH_BLOCKS, type TaskCheck, type TaskPlan, type TaskRow } from "@/lib/tasks/model";
import { indexChecks, rowsFor, taskState, visibleIn, type TaskState } from "@/lib/tasks/periods";

export type MonthRow = {
  key: string;
  /** "FEVEREIRO", "NOV/26" ou o nome da seção. */
  label: string;
  period: string | null;
  sectionId: string | null;
  check: TaskCheck | null;
  current: boolean;
};

export type MonthCard = {
  task: TaskRow;
  fill: string;
  responsible: string;
  date: string;
  origin: string;
  rows: MonthRow[];
  state: TaskState;
};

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
  return {
    task,
    fill: taskFill(task.responsibles, input.branchOf),
    responsible: responsiblesLabel(task.responsibles),
    date: taskDateLabel(task, plan.year),
    origin: originsLabel(task.origins),
    rows: rowsFor(task, month, checks, plan).map((row) => ({
      key: `${row.period ?? ""}|${row.sectionId ?? ""}`,
      label: row.period
        ? monthHeading(row.period, row.period < `${plan.year}-01-01`)
        : row.sectionId
          ? input.sectionName(row.sectionId)
          : "Feita",
      period: row.period,
      sectionId: row.sectionId,
      check: row.check ?? null,
      current: input.currentMonth && row.period ? row.period === input.currentMonth : row.current,
    })),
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
