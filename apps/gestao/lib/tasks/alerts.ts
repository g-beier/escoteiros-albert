// Avisos das Ações no Início: atrasadas, meses sem marca, datas chegando e inscrições fechando.
// O escopo (minhas, minha área, todas) e a janela em dias vêm da preferência de cada um (`task_alert_prefs`).

import { addDays, addMonths, daysBetween, monthOf } from "@/lib/tasks/dates";
import type { AlertPrefs, AlertScope, EventRow, TaskCheck, TaskPlan, TaskRow } from "@/lib/tasks/model";
import { DEFAULT_REMIND_DAYS } from "@/lib/tasks/model";
import { indexChecks, missingMonths, taskDate, taskState } from "@/lib/tasks/periods";

/** Ação no escopo: minhas = eu respondo diretamente; minha área = eu ou uma área minha; todas = todas. */
export function inScope(task: Pick<TaskRow, "mine" | "responsibles">, scope: AlertScope, myAssociateId: string | null) {
  if (scope === "todas") return true;
  if (scope === "area") return task.mine;
  return myAssociateId !== null && task.responsibles.some((r) => r.associateId === myAssociateId);
}

export type TaskAlert = {
  task: TaskRow;
  /** Dias até a data (negativo = passou). */
  days: number | null;
};

export type TasksOverview = {
  /** Únicas e por seção com o prazo vencido sem marca. */
  late: TaskAlert[];
  /** Mensais e contínuas com o mês passado sem marca. */
  unmarked: TaskAlert[];
  /** Data chegando (dentro da janela ou do "avisar N dias antes" da ação), ainda não feitas. */
  upcoming: TaskAlert[];
  /** Eventos com inscrição fechando na janela. */
  registrations: { event: EventRow; days: number }[];
};

export function tasksOverview(input: {
  tasks: TaskRow[];
  checks: TaskCheck[];
  events: EventRow[];
  plans: Pick<TaskPlan, "id" | "startsOn" | "year">[];
  myAssociateId: string | null;
  prefs: AlertPrefs;
  today: string;
}): TasksOverview {
  const { tasks, checks, events, plans, prefs, today, myAssociateId } = input;
  const index = indexChecks(checks);
  const planOf = new Map(plans.map((p) => [p.id, p]));
  const lastMonth = addMonths(monthOf(today), -1);
  const horizon = addDays(today, prefs.windowDays);
  const overview: TasksOverview = { late: [], unmarked: [], upcoming: [], registrations: [] };

  for (const task of tasks) {
    const plan = planOf.get(task.planId);
    if (!plan || !inScope(task, prefs.scope, myAssociateId)) continue;
    const date = taskDate(task);
    const days = date ? daysBetween(today, date) : null;
    const state = taskState(task, index, plan, today);
    if (state === "feita" || state === "cancelada") continue;
    if (state === "atrasada") overview.late.push({ task, days });
    else if (missingMonths(task, index, plan, today).includes(lastMonth)) overview.unmarked.push({ task, days });
    if (date && days !== null && days >= 0) {
      const remind = task.remindDays ?? DEFAULT_REMIND_DAYS[task.kind];
      if (date <= horizon || days <= remind) overview.upcoming.push({ task, days });
    }
  }
  overview.upcoming.sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  overview.late.sort((a, b) => (a.days ?? 0) - (b.days ?? 0));

  for (const event of events) {
    if (event.outcome === "cancelado") continue;
    if (event.registrationUntil && event.registrationUntil >= today && event.registrationUntil <= horizon) {
      overview.registrations.push({ event, days: daysBetween(today, event.registrationUntil) });
    }
  }
  overview.registrations.sort((a, b) => a.days - b.days);
  return overview;
}

/** Quantos avisos pedem ação (para "Precisa de atenção"). */
export const attentionCount = (o: TasksOverview) => o.late.length + o.unmarked.length;
