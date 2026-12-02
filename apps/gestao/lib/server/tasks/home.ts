import { todayInSaoPaulo } from "@/lib/finance/fees";
import type { Member } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import * as events from "@/lib/server/tasks/events";
import * as tasksData from "@/lib/server/tasks/tasks";
import { tasksOverview, type TasksOverview } from "@/lib/tasks/alerts";
import type { AlertPrefs } from "@/lib/tasks/model";

/**
 * Avisos das Ações para o Início, com a preferência de quem está logado (escopo e janela). Nulo sem acesso ao módulo
 * ou sem plano em andamento. Lê os planos ainda abertos (a transição pode deixar dois ao mesmo tempo).
 */
export async function overview(member: Member): Promise<{ overview: TasksOverview; prefs: AlertPrefs } | null> {
  if (!member.tasks.canRead) return null;
  const { db, groupId } = member;
  const today = todayInSaoPaulo();
  const [plans, prefs] = await Promise.all([
    catalog.plans(db, groupId),
    catalog.alertPrefs(db, groupId, member.user.id),
  ]);
  const open = plans.filter((p) => p.status !== "encerrado" && p.startsOn <= today && `${p.year}-12-31` >= today);
  if (open.length === 0) return null;
  const lists = await Promise.all(
    open.map(async (p) => {
      const [t, c, e] = await Promise.all([
        tasksData.list(db, groupId, { planId: p.id }),
        tasksData.checks(db, groupId, { planId: p.id }),
        events.list(db, groupId, { planId: p.id }),
      ]);
      return { t, c, e };
    }),
  );
  const allEvents = lists.flatMap((l) => l.e);
  const answers = member.associateId
    ? await events.attendance(
        db,
        groupId,
        allEvents.filter((e) => e.attendance).map((e) => e.id),
      )
    : [];
  return {
    prefs,
    overview: tasksOverview({
      tasks: lists.flatMap((l) => l.t),
      checks: lists.flatMap((l) => l.c),
      events: allEvents,
      plans: open,
      answeredEventIds: new Set(answers.filter((a) => a.associateId === member.associateId).map((a) => a.eventId)),
      myAssociateId: member.associateId,
      prefs,
      today,
    }),
  };
}
