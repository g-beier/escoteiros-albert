// Cartão de acompanhamento de uma ação só (cabeçalho + grade do ano), montado quando alguém o abre: o Calendário não
// leva os cartões de todas as ações na página (eram ~2 KB por ação), pede este ao abrir a janela e de novo depois de
// cada marca gravada.

import { todayInSaoPaulo } from "@/lib/finance/fees";
import type { Member } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import * as tasksData from "@/lib/server/tasks/tasks";
import { serviceResolver } from "@/lib/tasks/labels";
import { monthOf } from "@/lib/tasks/dates";
import { monthCard, type MonthCard } from "@/lib/tasks/monthly";
import { indexChecks, planEndMonth } from "@/lib/tasks/periods";

export type TrackingCard = { card: MonthCard; canMark: boolean; canEdit: boolean; canReview: boolean };

/** O cartão da ação com as marcas do plano inteiro (colunas até dezembro), ou `null` se ela não existe ou não se lê. */
export async function trackingCard(member: Member, taskId: string): Promise<TrackingCard | null> {
  const { db, groupId } = member;
  const [tasks, plans, sections, adults, groupRowColor, areas, serviceMonths] = await Promise.all([
    tasksData.list(db, groupId, { ids: [taskId] }),
    catalog.plans(db, groupId),
    catalog.sections(db, groupId),
    catalog.adults(db, groupId),
    catalog.groupRowColor(db, groupId),
    catalog.areas(db, groupId),
    catalog.serviceMonths(db, groupId),
  ]);
  const task = tasks[0];
  const plan = task && plans.find((p) => p.id === task.planId);
  if (!task || !plan) return null;
  const checks = indexChecks(await tasksData.checks(db, groupId, { taskIds: [task.id] }));
  const today = todayInSaoPaulo();
  const sectionName = new Map(sections.map((s) => [s.id, s.name]));
  const branchOf = new Map(sections.map((s) => [s.id, s.branch]));
  const active = sections.filter((s) => s.active);
  const scouterBranch = new Map(
    adults.map((a) => [a.id, active.find((s) => a.scouterSectionIds.includes(s.id))?.branch ?? null]),
  );
  const card = monthCard({
    task,
    month: planEndMonth(plan),
    checks,
    plan,
    today,
    currentMonth: monthOf(today),
    sectionName: (id) => sectionName.get(id) ?? "Seção",
    branchOf: (id) => branchOf.get(id) ?? null,
    groupRowColor,
    scouterBranchOf: (id) => scouterBranch.get(id) ?? null,
    service: serviceResolver(serviceMonths, areas),
    serviceLabel: false,
  });
  const { canReview, canWrite } = member.tasks;
  return {
    card,
    canMark: canReview || (canWrite && task.mine),
    canEdit: canReview || (canWrite && (task.mine || task.createdBy === member.user.id)),
    canReview,
  };
}
