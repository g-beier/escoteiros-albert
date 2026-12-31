// Cartões de acompanhamento de uma ação ou das de um evento (cabeçalho + grade do ano), montados quando alguém os abre: o Calendário não
// leva os cartões de todas as ações na página (eram ~2 KB por ação), pede estes ao abrir a janela e de novo depois de
// cada marca gravada.

import { todayInSaoPaulo } from "@/lib/finance/fees";
import type { Member } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import * as tasksData from "@/lib/server/tasks/tasks";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import { cardAccess } from "@/lib/tasks/access";
import { taskMotives, type TaskMotive } from "@/lib/tasks/group-plan";
import { scouterBranches, serviceResolver } from "@/lib/tasks/labels";
import { monthOf } from "@/lib/tasks/dates";
import { monthCard, type MonthCard } from "@/lib/tasks/monthly";
import type { TaskRow } from "@/lib/tasks/model";
import { indexChecks, planEndMonth } from "@/lib/tasks/periods";

export type TrackingCard = {
  card: MonthCard & ReturnType<typeof cardAccess>;
  canReview: boolean;
  /** Os indicadores da origem, com a pergunta, o diagnóstico e as metas do ano. */
  motives: TaskMotive[];
};

/** Os indicadores da origem da ação, com o diagnóstico e as metas do ano dela. */
export async function motivesOf({ db, groupId }: Member, task: TaskRow): Promise<TaskMotive[]> {
  if (!task.origins.some((o) => o.kind === "indicador")) return [];
  const [catalogue, indicators, goals] = await Promise.all([
    groupPlan.indicators(db, groupId),
    groupPlan.planIndicators(db, task.planId),
    groupPlan.goals(db, task.planId),
  ]);
  return taskMotives(task.origins, { catalog: catalogue, indicators, goals });
}

/** O que a janela de acompanhamento mostra: uma ação, ou todas as de um evento. */
export type TrackingTarget = { taskId: string } | { eventId: string };

/**
 * Os cartões das ações pedidas, com as marcas do plano inteiro (colunas até dezembro). Num evento, a ação que o
 * acompanha vem primeiro e depois as vinculadas. Vazio se nada existe ou não se lê.
 */
export async function trackingCards(member: Member, target: TrackingTarget): Promise<TrackingCard[]> {
  const { db, groupId } = member;
  const [tasks, plans, sections, adults, groupRowColor, areas, serviceMonths] = await Promise.all([
    tasksData.list(db, groupId, "taskId" in target ? { ids: [target.taskId] } : { eventIds: [target.eventId] }),
    catalog.plans(db, groupId),
    catalog.sections(db, groupId),
    catalog.adults(db, groupId),
    catalog.groupRowColor(db, groupId),
    catalog.areas(db, groupId),
    catalog.serviceMonths(db, groupId),
  ]);
  const found = tasks
    .flatMap((task) => {
      const plan = plans.find((p) => p.id === task.planId);
      return plan ? [{ task, plan }] : [];
    })
    .sort((a, b) => Number(b.task.kind === "evento") - Number(a.task.kind === "evento"));
  if (!found.length) return [];
  const [marks, motives] = await Promise.all([
    tasksData.checks(db, groupId, { taskIds: found.map(({ task }) => task.id) }),
    Promise.all(found.map(({ task }) => motivesOf(member, task))),
  ]);
  const checks = indexChecks(marks);
  const today = todayInSaoPaulo();
  const sectionName = new Map(sections.map((s) => [s.id, s.name]));
  const branchOf = new Map(sections.map((s) => [s.id, s.branch]));
  const scouterBranchOf = scouterBranches(adults, sections);
  const service = serviceResolver(serviceMonths, areas);
  return found.map(({ task, plan }, index) => ({
    card: {
      ...monthCard({
        task,
        month: planEndMonth(plan),
        checks,
        plan,
        today,
        currentMonth: monthOf(today),
        sectionName: (id) => sectionName.get(id) ?? "Seção",
        branchOf: (id) => branchOf.get(id) ?? null,
        groupRowColor,
        scouterBranchOf,
        service,
        serviceLabel: false,
      }),
      ...cardAccess(member, task),
    },
    motives: motives[index]!,
    canReview: member.can("acoes:revisar-acoes"),
  }));
}
