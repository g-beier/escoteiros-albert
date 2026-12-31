import { todayInSaoPaulo } from "@/lib/finance/fees";
import type { Member } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import * as events from "@/lib/server/tasks/events";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import { formAccess } from "@/lib/tasks/access";
import type { TaskPlan } from "@/lib/tasks/model";
import { questionResolver } from "@/lib/tasks/group-plan";
import { scouterBranches, serviceResolver } from "@/lib/tasks/labels";

const shorten = (text: string) => (text.length > 110 ? `${text.slice(0, 109).trimEnd()}…` : text);

/** O que quase toda tela das Ações precisa: o plano escolhido (`?ano=`), os cadastros e os eventos do plano. */
export async function tasksContext(member: Member, year?: string | null) {
  const { db, groupId } = member;
  const today = todayInSaoPaulo();
  const [plans, areas, adults, sections, organizers, groupRowColor, serviceMonths, originNames, indicators] =
    await Promise.all([
      catalog.plans(db, groupId),
      catalog.areas(db, groupId),
      catalog.adults(db, groupId),
      catalog.sections(db, groupId),
      catalog.organizers(db, groupId),
      catalog.groupRowColor(db, groupId),
      catalog.serviceMonths(db, groupId),
      catalog.originNames(db, groupId),
      groupPlan.indicators(db, groupId),
    ]);
  const wanted = year && /^\d{4}$/.test(year) ? Number(year) : null;
  const plan = catalog.choosePlan(plans, today, wanted);
  const [planEvents, months] = plan
    ? await Promise.all([events.list(db, groupId, { planId: plan.id }), catalog.planMonths(db, plan.id)])
    : [[], []];
  const branchOf = new Map(sections.map((s) => [s.id, s.branch]));
  // áreas já vêm na ordem de Configurações › Áreas (position, name)
  const areaRank = new Map(areas.map((area, index) => [area.id, index]));
  return {
    today,
    plans,
    plan,
    areas,
    adults,
    sections,
    organizers,
    groupRowColor,
    /** O que o campo Origem oferece: os nomes já usados e os indicadores em uso (o texto só para achar e conferir). */
    origins: {
      names: originNames,
      indicators: indicators
        .filter((i) => i.active)
        .map(({ code, merged, text }) => ({ code, merged, text: shorten(text) })),
    },
    /** Perguntas dos indicadores de uma ação, no texto do ano dela. */
    questions: questionResolver(indicators),
    events: planEvents,
    /** Supersábado de cada mês do plano ("2027-02-01" → "2027-02-20"); o diálogo do evento liga e desliga. */
    superSaturdays: Object.fromEntries(months.flatMap((m) => (m.superSaturday ? [[m.month, m.superSaturday]] : []))),
    branchOf: (sectionId: string) => branchOf.get(sectionId) ?? null,
    scouterBranchOf: scouterBranches(adults, sections),
    /** Posição da área em Configurações › Áreas (ordem dos grupos de responsável no Acompanhamento). */
    areaRank: (areaId: string) => areaRank.get(areaId),
    /** Área da seção de serviço do mês (responsável "Seção de serviço"). */
    service: serviceResolver(serviceMonths, areas),
  };
}

export type TasksContext = Awaited<ReturnType<typeof tasksContext>>;

/** O que os formulários e a janela de acompanhamento precisam, no ano do plano. */
export const formContext = (ctx: TasksContext, plan: TaskPlan, member: Member) => ({
  plan,
  areas: ctx.areas,
  adults: ctx.adults,
  sections: ctx.sections,
  events: ctx.events,
  organizers: ctx.organizers,
  today: ctx.today,
  superSaturdays: ctx.superSaturdays,
  origins: ctx.origins,
  ...formAccess(member, plan.status),
});

/** `?ano=` para links que mantêm o plano escolhido (vazio quando é o plano padrão). */
export const yearQuery = (requested: string | undefined | null) =>
  requested && /^\d{4}$/.test(requested) ? `ano=${requested}` : "";
