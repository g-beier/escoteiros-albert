import { todayInSaoPaulo } from "@/lib/finance/fees";
import { calendarRange } from "@/lib/home-calendar";
import type { Member } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import * as events from "@/lib/server/tasks/events";
import * as tasksData from "@/lib/server/tasks/tasks";
import { tasksOverview, type TasksOverview } from "@/lib/tasks/alerts";
import { daysBetween, monthOf } from "@/lib/tasks/dates";
import { homeEvents, nextSaturday, saturdayAgenda, type SaturdayAgenda } from "@/lib/tasks/home-agenda";
import type { AlertPrefs, EventRow } from "@/lib/tasks/model";
import { reviewQueue } from "@/lib/tasks/review";

export type TasksHome = {
  overview: TasksOverview;
  /** Prazos e inscrições no prazo do calendário do Início. */
  calendar: Pick<TasksOverview, "upcoming" | "registrations">;
  /** Preferência já com o escopo que vale nesta visão. */
  prefs: AlertPrefs;
  /** Escopo escolhido para "Meus avisos". */
  personalScope: "minhas" | "area";
  review: { toReview: number; toConfirm: number };
  /** Eventos do calendário do Início. */
  events: EventRow[];
  saturday: SaturdayAgenda;
};

/**
 * Avisos das Ações para o Início. O escopo segue a página: "Grupo todo" = todas; "Meus avisos" = as minhas ou as da
 * minha área, conforme a preferência de quem está logado, que também guarda a janela em dias. Sem adulto ligado ao
 * acesso não há "minhas": mostra todas. Nulo sem acesso ao módulo ou sem plano em andamento. Lê os planos ainda abertos
 * (a transição pode deixar dois ao mesmo tempo).
 */
export async function overview(member: Member, wholeGroup: boolean): Promise<TasksHome | null> {
  if (!member.tasks.canRead) return null;
  const { db, groupId } = member;
  const today = todayInSaoPaulo();
  const saturday = nextSaturday(today);
  const [plans, saved, organizers, bookings, spaces, sections] = await Promise.all([
    catalog.plans(db, groupId),
    catalog.alertPrefs(db, groupId, member.user.id),
    catalog.organizers(db, groupId),
    events.bookings(db, groupId, { from: saturday, to: saturday }),
    catalog.spaces(db, groupId),
    catalog.sections(db, groupId),
  ]);
  const personalScope = saved.scope === "minhas" ? "minhas" : "area";
  const prefs: AlertPrefs = { ...saved, scope: wholeGroup || !member.associateId ? "todas" : personalScope };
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
  const allTasks = lists.flatMap((l) => l.t);
  const commemorative = new Set(organizers.filter((o) => o.commemorative).map((o) => o.id));
  const shownEvents = homeEvents(
    allEvents,
    new Set(allTasks.flatMap((t) => (t.kind === "evento" && t.eventId ? [t.eventId] : []))),
    commemorative,
  );
  const saturdayMonth = monthOf(saturday);
  const saturdayPlan = catalog.planForMonth(plans, saturdayMonth);
  const months = saturdayPlan ? await catalog.planMonths(db, saturdayPlan.id) : [];
  // para revisar (Editor) e a confirmar (quem responde ou Editor), 050
  const queue = reviewQueue({
    tasks: allTasks,
    events: allEvents,
    checks: lists.flatMap((l) => l.c),
    today,
    commemorative,
    sectionName: () => "",
    canReview: member.tasks.canReview,
  });
  const overviewWithin = (windowDays: number) =>
    tasksOverview({
      tasks: allTasks,
      checks: lists.flatMap((l) => l.c),
      events: allEvents,
      plans: open,
      myAssociateId: member.associateId,
      prefs: { ...prefs, windowDays },
      today,
    });
  // o calendário mostra tudo até o último dia dele, sem o prazo escolhido para o cartão
  const calendar = overviewWithin(daysBetween(today, calendarRange(today).to));
  return {
    prefs,
    personalScope,
    events: shownEvents,
    saturday: saturdayAgenda({
      date: saturday,
      events: shownEvents,
      bookings,
      spaces,
      sections,
      month: months.find((m) => m.month === saturdayMonth),
    }),
    review: {
      toReview: queue.toReview.length,
      toConfirm: queue.confirmEvents.length + queue.confirmChecks.length,
    },
    overview: overviewWithin(prefs.windowDays),
    calendar: { upcoming: calendar.upcoming, registrations: calendar.registrations },
  };
}
