import { completeBaseline, type PlanSnapshot } from "@/lib/tasks/group-plan-diff";
import type { Db } from "@/lib/server/db";
import { rows, rpc } from "@/lib/server/pg/db";
import {
  compareIndicators,
  type Answer,
  type GoalOutcome,
  type PlanVersion,
  type GroupIndicator,
  type GroupPlan,
  type PlanGoal,
  type PlanIndicator,
} from "@/lib/tasks/group-plan";
import type { PlanStatus } from "@/lib/tasks/model";

// Plano de Grupo (Doc 02): indicadores do grupo e, no ano das Ações (`task_plans`), diagnóstico, metas e versões. Escritas pelas funções auditadas `group_*`.

/** Indicadores do grupo; os códigos unidos a outro vêm dentro dele (`merged`). */
export async function indicators(db: Db, groupId: string): Promise<GroupIndicator[]> {
  const list = await rows<GroupIndicator>(
    db,
    (sql) => sql`
      select i.code, i.area, i.text, i.priority, i.edition, i.active,
        coalesce(array_agg(m.code order by m.code) filter (where m.code is not null), '{}') as merged,
        (select count(distinct o.task_id)::int from public.task_origins o where o.group_id = i.group_id
          and (o.indicator_code = i.code or o.indicator_code = any(array_agg(m.code)))) as tasks,
        coalesce((select jsonb_agg(jsonb_build_object('year', g.year, 'text', p.text) order by g.year desc)
          from public.group_plan_indicators p join public.task_plans g on g.id = p.plan_id
          where p.group_id = i.group_id and p.code = i.code), '[]') as plans
      from public.group_indicators i
      left join public.group_indicators m on m.group_id = i.group_id and m.merged_into = i.code
      where i.group_id = ${groupId} and i.merged_into is null
      group by i.group_id, i.code`,
  );
  return list.sort(compareIndicators);
}

export async function plans(db: Db, groupId: string): Promise<GroupPlan[]> {
  return rows<GroupPlan>(
    db,
    (sql) =>
      sql`select p.id, p.year as "startYear", p.status,
        (select count(*)::int from public.group_plan_indicators i where i.plan_id = p.id) as indicators
        from public.task_plans p where p.group_id = ${groupId} order by p.year desc`,
  );
}

export async function planIndicators(db: Db, planId: string): Promise<PlanIndicator[]> {
  const list = await rows<PlanIndicator>(
    db,
    (sql) => sql`
      select i.code, i.area, i.text, i.answer, i.situation,
        (select c.text from public.group_indicators c where c.group_id = i.group_id and c.code = i.code and c.text <> i.text) as "currentText",
        array(select m.code from public.group_indicators m where m.group_id = i.group_id and m.merged_into = i.code order by m.code) as merged
      from public.group_plan_indicators i where i.plan_id = ${planId}`,
  );
  return list.sort(compareIndicators);
}

export async function goals(db: Db, planId: string): Promise<PlanGoal[]> {
  const list = await rows<Omit<PlanGoal, "since" | "results"> & { line: Pick<PlanGoal, "since" | "results"> }>(
    db,
    (sql) => sql`
      select g.id, g.statement, g.area_id as "areaId", a.short as area, g.outcome, g.due_year as "dueYear", g.verification,
        (with recursive line as (
          select g.id, g.continues_id, 0 as depth
          union all select o.id, o.continues_id, l.depth + 1 from line l join public.group_plan_goals o on o.id = l.continues_id where l.depth < 20
        ) select jsonb_build_object(
          'since', (select p.year from line l join public.group_plan_goals o on o.id = l.id join public.task_plans p on p.id = o.plan_id
            where l.depth > 0 order by l.depth desc limit 1),
          'results', coalesce((select jsonb_agg(jsonb_build_object('date', r.noted_on, 'result', r.result, 'comment', r.comment, 'own', l.depth = 0)
            order by r.noted_on desc, l.depth) from line l join public.group_plan_goal_results r on r.goal_id = l.id), '[]'))) as line,
        array(select x.code from public.group_plan_goal_indicators x where x.goal_id = g.id order by x.code) as codes
      from public.group_plan_goals g left join public.task_areas a on a.id = g.area_id
      where g.plan_id = ${planId} order by g.position, g.id`,
  );
  return list.map(({ line, ...goal }) => ({ ...goal, ...line }));
}

export async function versions(db: Db, planId: string): Promise<PlanVersion[]> {
  return rows<PlanVersion>(
    db,
    (sql) => sql`
      select v.id, v.number, v.label, v.content->>'scope' is not distinct from 'ano' as "wholeYear", to_char(v.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as "createdAt"
      from public.group_plan_versions v where v.plan_id = ${planId} order by v.number desc`,
  );
}
async function versionContent(db: Db, planId: string, versionId: string): Promise<PlanSnapshot | null> {
  const [found] = await rows<{ content: PlanSnapshot }>(
    db,
    (sql) => sql`select content from public.group_plan_versions where id = ${versionId} and plan_id = ${planId}`,
  );
  return found?.content ?? null;
}
const snapshot = async (db: Db, planId: string) =>
  (await rpc(db, "group_plan_snapshot", { p_plan_id: planId })) as unknown as PlanSnapshot;
/**
 * As duas pontas de uma comparação (`to` nulo = agora). A versão de antes do ano único é completada pela primeira completa,
 * se ela não for depois da outra ponta (`completeBaseline`).
 */
export async function comparison(db: Db, planId: string, versions: PlanVersion[], from: PlanVersion, to?: PlanVersion) {
  const full = from.wholeYear
    ? undefined
    : versions.findLast((v) => v.wholeYear && v.number > from.number && (!to || v.number <= to.number));
  const [before, after, whole] = await Promise.all([
    versionContent(db, planId, from.id),
    to ? versionContent(db, planId, to.id) : snapshot(db, planId),
    full ? versionContent(db, planId, full.id) : null,
  ]);
  return before && after ? { before: whole && after.scope ? completeBaseline(before, whole) : before, after } : null;
}
export const saveVersion = (db: Db, planId: string, label: string) =>
  rpc(db, "group_plan_version_save", { p_plan_id: planId, p_label: label });

export const saveIndicator = (
  db: Db,
  groupId: string,
  i: { code: string | null; area: string; text: string; priority: number | null; edition: string | null },
) =>
  rpc(db, "group_indicator_save", {
    p_group_id: groupId,
    p_code: i.code,
    p_area: i.area,
    p_text: i.text,
    p_priority: i.priority,
    p_edition: i.edition,
  });
export const setIndicatorActive = (db: Db, groupId: string, code: string, active: boolean) =>
  rpc(db, "group_indicator_set_active", { p_group_id: groupId, p_code: code, p_active: active });
export const deleteIndicator = (db: Db, groupId: string, code: string) =>
  rpc(db, "group_indicator_delete", { p_group_id: groupId, p_code: code });

export const createPlan = (db: Db, groupId: string, startYear: number, copyFrom: string | null, codes: string[]) =>
  rpc(db, "group_plan_create", {
    p_group_id: groupId,
    p_start_year: startYear,
    p_copy_from: copyFrom,
    p_codes: codes,
  });
export const setPlanStatus = (db: Db, planId: string, status: PlanStatus) =>
  rpc(db, "group_plan_set_status", { p_plan_id: planId, p_status: status });
export const deletePlan = (db: Db, planId: string) => rpc(db, "group_plan_delete", { p_plan_id: planId });
export const replaceIndicators = (db: Db, planId: string, codes: string[]) =>
  rpc(db, "group_plan_indicators_replace", { p_plan_id: planId, p_codes: codes });
export const saveDiagnosis = (
  db: Db,
  planId: string,
  code: string,
  d: { answer: Answer | null; situation: string | null; refresh: boolean },
) =>
  rpc(db, "group_plan_diagnosis_save", {
    p_plan_id: planId,
    p_code: code,
    p_answer: d.answer,
    p_situation: d.situation,
    p_refresh: d.refresh,
  });
export const saveGoal = (
  db: Db,
  planId: string,
  g: {
    id: string | null;
    statement: string;
    codes: string[];
    areaId: string | null;
    dueYear: number;
    verification: string | null;
  },
) =>
  rpc(db, "group_plan_goal_save", {
    p_plan_id: planId,
    p_id: g.id,
    p_statement: g.statement,
    p_codes: g.codes,
    p_area_id: g.areaId,
    p_due_year: g.dueYear,
    p_verification: g.verification,
  });
export const deleteGoal = (db: Db, id: string) => rpc(db, "group_plan_goal_delete", { p_id: id });
export const setGoalOutcome = (db: Db, id: string, outcome: GoalOutcome | null) =>
  rpc(db, "group_plan_goal_set_outcome", { p_id: id, p_outcome: outcome });
export const saveGoalResult = (db: Db, goalId: string, r: { date: string; result: string; comment: string | null }) =>
  rpc(db, "group_plan_goal_result_save", {
    p_goal_id: goalId,
    p_noted_on: r.date,
    p_result: r.result,
    p_comment: r.comment,
  });
export const deleteGoalResult = (db: Db, goalId: string, date: string) =>
  rpc(db, "group_plan_goal_result_delete", { p_goal_id: goalId, p_noted_on: date });
