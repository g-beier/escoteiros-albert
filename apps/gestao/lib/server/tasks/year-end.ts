import type { Db } from "@/lib/server/db";
import { rows, rpc, run } from "@/lib/server/pg/db";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import * as tasksData from "@/lib/server/tasks/tasks";
import { diffPlans, type DiffNames, type ItemDiff } from "@/lib/tasks/group-plan-diff";
import type { TaskPlan, TaskRow } from "@/lib/tasks/model";
import { indexChecks } from "@/lib/tasks/periods";
import { openCells, type OpenCell } from "@/lib/tasks/year-end";

// Fim do ano: balanço, o que falta decidir e o que passa para o ano seguinte.

type Year = Pick<TaskPlan, "id" | "year" | "startsOn">;
export type CarriedEvent = { eventId: string; startsOn: string; pending: boolean; toReview: boolean };

/** As ações do ano e as marcas, por chave. */
export async function yearTasks(db: Db, groupId: string, planId: string) {
  const [tasks, marks] = await Promise.all([
    tasksData.list(db, groupId, { planId }),
    tasksData.checks(db, groupId, { planId }),
  ]);
  return { tasks, checks: indexChecks(marks) };
}

/** As ações com alguma caixa sem resposta: enquanto houver uma, o ano não encerra. */
export async function openTasks(db: Db, groupId: string, plan: Year): Promise<{ task: TaskRow; cells: OpenCell[] }[]> {
  const { tasks, checks } = await yearTasks(db, groupId, plan.id);
  return tasks.map((task) => ({ task, cells: openCells(task, checks, plan) })).filter(({ cells }) => cells.length > 0);
}

/** O que mudou no ano desde a primeira aprovação (a do Indaba). */
export async function changesSinceApproval(
  db: Db,
  plan: { id: string; startYear: number },
  names: DiffNames,
): Promise<ItemDiff[]> {
  const versions = await groupPlan.versions(db, plan.id);
  const first = versions.at(-1);
  const sides = first && (await groupPlan.comparison(db, plan.id, versions, first));
  return sides ? diffPlans(sides.before, sides.after, plan.startYear, names) : [];
}

/** Ids das ações e dos eventos de anos anteriores que já estão no ano. */
export async function broughtTo(db: Db, planId: string): Promise<Set<string>> {
  const found = await rows<{ id: string }>(
    db,
    (sql) => sql`
      select continues_id as id from public.tasks where plan_id = ${planId} and continues_id is not null
      union all select continues_id from public.task_events where plan_id = ${planId} and continues_id is not null`,
  );
  return new Set(found.map((row) => row.id));
}

/** A mesma ação nos anos vizinhos: de onde veio e onde continua. */
export async function neighbours(db: Db, taskId: string) {
  const found = await rows<{ id: string; year: number; before: boolean }>(
    db,
    (sql) => sql`
      select o.id, p.year, true as before from public.tasks t join public.tasks o on o.id = t.continues_id
        join public.task_plans p on p.id = o.plan_id where t.id = ${taskId}
      union all select o.id, p.year, false from public.tasks o join public.task_plans p on p.id = o.plan_id
        where o.continues_id = ${taskId}`,
  );
  const link = (row?: { id: string; year: number }) => (row ? { id: row.id, year: Number(row.year) } : null);
  return { before: link(found.find((row) => row.before)), after: link(found.find((row) => !row.before)) };
}

const eventRows = (events: CarriedEvent[]) =>
  events.map((event) => ({
    event_id: event.eventId,
    starts_on: event.startsOn,
    date_pending: event.pending,
    to_review: event.toReview,
  }));
const cellRows = (cells: OpenCell[]) =>
  cells.map((cell) => ({
    task_id: cell.taskId,
    period: cell.period,
    stage_id: cell.stageId,
    section_id: cell.sectionId,
    associate_id: cell.associateId,
  }));

/** Traz ações e eventos para o ano; devolve quantos criou. */
export const carry = (db: Db, planId: string, taskIds: string[], events: CarriedEvent[]) =>
  rpc(db, "task_year_carry", { p_plan_id: planId, p_task_ids: taskIds, p_events: eventRows(events) });

/** NÃO nas caixas sem marca. */
export const settle = (db: Db, planId: string, cells: OpenCell[]) =>
  rpc(db, "task_checks_settle", { p_plan_id: planId, p_cells: cellRows(cells) });

/** Leva para o ano seguinte e fecha neste, juntos ou nada. */
export const carryAndSettle = (
  db: Db,
  from: string,
  to: string,
  taskIds: string[],
  events: CarriedEvent[],
  cells: OpenCell[],
) =>
  run(db, async (sql) => {
    await sql`select public.task_year_carry(${to}, ${taskIds}::uuid[], ${sql.json(eventRows(events))})`;
    await sql`select public.task_checks_settle(${from}, ${sql.json(cellRows(cells))})`;
  });

/** Cancela várias de uma vez; a ação de um evento cancela o evento. */
export const cancelAll = (db: Db, tasks: Pick<TaskRow, "id" | "kind" | "eventId">[]) =>
  run(db, async (sql) => {
    for (const task of tasks)
      if (task.kind === "evento" && task.eventId)
        await sql`select public.task_event_outcome_set(${task.eventId}, 'cancelado')`;
      else await sql`select public.task_outcome_set(${task.id}, 'cancelada')`;
  });
