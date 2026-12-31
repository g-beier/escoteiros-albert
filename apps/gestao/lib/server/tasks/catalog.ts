import type { HomeAlertModule } from "@/lib/tasks/home-alert-modules";
import type { Directorate } from "@/lib/associates/controls";
import { compareSections } from "@/lib/associates/model";
import type { Db } from "@/lib/server/db";
import { rows, rpc, run } from "@/lib/server/pg/db";
import {
  DEFAULT_ALERT_PREFS,
  isAreaColor,
  isAreaMembersFrom,
  isSaturdayPlace,
  type Adult,
  type AlertPrefs,
  type AlertScope,
  type Area,
  type AreaColor,
  type Organizer,
  type PlanMonth,
  type PlanStatus,
  type SaturdayPlace,
  type SectionInfo,
  type Space,
  type TaskPlan,
} from "@/lib/tasks/model";

// Configurações das Ações (032): planos, seção de serviço por mês, órgãos, áreas, espaços; e o que as telas precisam para
// mostrar nomes (seções, adultos, indicadores). Escritas pelas funções auditadas `task_*`.

type PlanRow = { id: string; year: number; title: string; starts_on: string; status: PlanStatus; notes: string | null };
const toPlan = (p: PlanRow): TaskPlan => ({
  id: p.id,
  year: Number(p.year),
  title: p.title,
  startsOn: p.starts_on,
  status: p.status,
  notes: p.notes,
});

export async function plans(db: Db, groupId: string): Promise<TaskPlan[]> {
  const list = await rows<PlanRow>(
    db,
    (sql) =>
      sql`select id, year, title, starts_on, status, notes from public.task_plans where group_id = ${groupId} order by year desc`,
  );
  return list.map(toPlan);
}

/**
 * Plano pedido (`?ano=`), senão o do ano de hoje; em novembro e dezembro, o do ano seguinte se já existir e estiver em
 * transição (começa antes do ano); senão o mais recente.
 */
export function choosePlan(list: TaskPlan[], today: string, year?: number | null): TaskPlan | null {
  if (year) return list.find((p) => p.year === year) ?? null;
  const current = Number(today.slice(0, 4));
  const next = list.find((p) => p.year === current + 1);
  if (next && next.startsOn <= today) return next;
  return list.find((p) => p.year === current) ?? list[0] ?? null;
}

/**
 * Plano de uma página do mês. Novembro e dezembro podem ser do plano do ano e da transição do seguinte: `?ano=` vence;
 * sem ele, vale o plano do próprio ano do mês e, na falta dele, o plano que contém o mês.
 */
export function planForMonth(list: TaskPlan[], month: string, year?: number | null): TaskPlan | null {
  const inside = (p: TaskPlan) => month >= `${p.startsOn.slice(0, 7)}-01` && month <= `${p.year}-12-01`;
  if (year) return list.find((p) => p.year === year) ?? null;
  return list.find((p) => p.year === Number(month.slice(0, 4)) && inside(p)) ?? list.find(inside) ?? null;
}

/** O mês está no período do plano (do início do acompanhamento a dezembro). */
export const monthInPlan = (plan: TaskPlan, month: string) =>
  month >= `${plan.startsOn.slice(0, 7)}-01` && month <= `${plan.year}-12-01`;

export async function planMonths(db: Db, planId: string): Promise<PlanMonth[]> {
  const list = await rows<{
    month: string;
    service_section_id: string | null;
    notes: string | null;
    super_saturday: string | null;
  }>(
    db,
    (sql) =>
      sql`select month, service_section_id, notes, super_saturday from public.task_plan_months
          where plan_id = ${planId} order by month`,
  );
  return list.map((m) => ({
    month: m.month,
    serviceSectionId: m.service_section_id,
    notes: m.notes,
    superSaturday: m.super_saturday,
  }));
}

/** Onde é a atividade de cada sábado do plano que tem local definido ("2027-02-27" → "extrassede"). */
export async function saturdayPlaces(db: Db, planId: string): Promise<Record<string, SaturdayPlace>> {
  const list = await rows<{ saturday: string; place: string }>(
    db,
    (sql) => sql`select saturday, place from public.task_plan_saturdays where plan_id = ${planId}`,
  );
  return Object.fromEntries(list.flatMap((s) => (isSaturdayPlace(s.place) ? [[s.saturday, s.place]] : [])));
}

/** Local de um sábado do plano (nulo tira). Só quem planeja o ano. */
export async function setSaturdayPlace(db: Db, planId: string, day: string, place: SaturdayPlace | null) {
  await rpc(db, "task_plan_saturday_place_set", { p_plan_id: planId, p_day: day, p_place: place ?? "" });
}

/** Seção de serviço de cada mês de todos os planos do grupo (para o responsável "Seção de serviço"). */
export async function serviceMonths(
  db: Db,
  groupId: string,
): Promise<{ planId: string; month: string; serviceSectionId: string | null }[]> {
  const list = await rows<{ plan_id: string; month: string; service_section_id: string | null }>(
    db,
    (sql) =>
      sql`select plan_id, month, service_section_id from public.task_plan_months
          where group_id = ${groupId} and service_section_id is not null order by month`,
  );
  return list.map((m) => ({ planId: m.plan_id, month: m.month, serviceSectionId: m.service_section_id }));
}

export async function savePlan(
  db: Db,
  groupId: string,
  plan: { id: string | null; year: number; title: string; startsOn: string; notes: string },
) {
  return rpc(db, "task_plan_save", {
    p_group_id: groupId,
    p_plan_id: plan.id,
    p_year: plan.year,
    p_title: plan.title,
    p_starts_on: plan.startsOn,
    p_notes: plan.notes,
  });
}

/** Meses do plano alterados juntos (seção de serviço, supersábado e observação; vazios apagam), numa transação. */
export async function savePlanMonths(
  db: Db,
  planId: string,
  months: { month: string; serviceSectionId: string | null; notes: string; superSaturday: string | null }[],
) {
  await rpc(db, "task_plan_months_save", {
    p_plan_id: planId,
    p_months: months.map((m) => ({
      month: m.month,
      service_section_id: m.serviceSectionId,
      notes: m.notes,
      super_saturday: m.superSaturday,
    })),
  });
}

/**
 * Liga ou desliga o supersábado do mês num dia (o evento que começa num sábado). Ligar troca o do mês (um por mês);
 * desligar só tira se o do mês for este dia. Só quem planeja o ano (`task_plan_month_save`).
 */
export async function setSuperSaturday(db: Db, planId: string, day: string, on: boolean) {
  await rpc(db, "task_plan_super_saturday_set", { p_plan_id: planId, p_day: day, p_on: on });
}

/**
 * Troca só a seção de serviço de um mês do plano (nula tira), mantendo o supersábado e a observação do mês. Só quem planeja o ano
 * (`task_plan_month_save`).
 */
export async function setServiceSection(db: Db, planId: string, month: string, sectionId: string | null) {
  const current = (await planMonths(db, planId)).find((m) => m.month === month);
  await rpc(db, "task_plan_month_save", {
    p_plan_id: planId,
    p_month: month,
    p_service_section_id: sectionId,
    p_notes: current?.notes ?? null,
    p_super_saturday: current?.superSaturday ?? null,
  });
}

export async function organizers(db: Db, groupId: string): Promise<Organizer[]> {
  const list = await rows<{
    id: string;
    name: string;
    short: string | null;
    external: boolean;
    position: number;
    commemorative: boolean;
    courses: boolean;
  }>(
    db,
    (sql) =>
      sql`select id, name, short, external, position, commemorative, courses from public.task_organizers
          where group_id = ${groupId} order by position, name`,
  );
  return list.map((o) => ({
    id: o.id,
    name: o.name,
    short: o.short,
    external: o.external,
    position: Number(o.position),
    commemorative: o.commemorative,
    courses: o.courses,
  }));
}

export async function areas(db: Db, groupId: string): Promise<Area[]> {
  const { list, members } = await run(db, async (sql) => {
    const [list, members] = await Promise.all([
      sql`select id, name, short, color, section_id, position, members_from, home_alert_modules, to_json(control_directorates) as control_directorates from public.task_areas where group_id = ${groupId}
          order by position, name`,
      // membros de hoje: a lista escolhida, os escotistas da seção ou os automáticos pelas funções ativas
      sql`select p.area_id, p.associate_id
          from public.task_area_people(${groupId}) p
          join public.task_areas a on a.id = p.area_id
          left join public.tasks_adults(${groupId}) person on person.id = p.associate_id
          left join public.task_area_members m on m.area_id = p.area_id and m.associate_id = p.associate_id
          order by p.area_id,
            case when a.section_id is not null or a.members_from is not null
              then array_position(a.member_order, p.associate_id)
              else m.position
            end nulls last,
            coalesce(person.nickname, person.name), p.associate_id`,
    ]);
    return {
      list: [...list] as unknown as {
        id: string;
        name: string;
        short: string;
        color: string | null;
        section_id: string | null;
        position: number;
        members_from: string | null;
        control_directorates: Directorate[];
        home_alert_modules: HomeAlertModule[];
      }[],
      members: [...members] as unknown as { area_id: string; associate_id: string }[],
    };
  });
  return list.map((a) => ({
    id: a.id,
    name: a.name,
    short: a.short,
    color: isAreaColor(a.color) ? a.color : null,
    sectionId: a.section_id,
    position: Number(a.position),
    controlDirectorates: a.control_directorates,
    homeAlertModules: a.home_alert_modules,
    memberIds: members.filter((m) => m.area_id === a.id).map((m) => m.associate_id),
    membersFrom: isAreaMembersFrom(a.members_from) ? a.members_from : null,
  }));
}

export async function myHomeAlertModules(db: Db, groupId: string): Promise<HomeAlertModule[]> {
  const [row] = await rows<{ modules: HomeAlertModule[] }>(
    db,
    (sql) => sql`
    select public.tasks_my_home_alert_modules(${groupId}::uuid) as modules`,
  );
  return row?.modules ?? [];
}

export async function spaces(db: Db, groupId: string): Promise<Space[]> {
  const list = await rows<{
    id: string;
    name: string;
    needs_request: boolean;
    request_url: string | null;
    position: number;
  }>(
    db,
    (sql) =>
      sql`select id, name, needs_request, request_url, position from public.task_spaces where group_id = ${groupId} order by position, name`,
  );
  return list.map((s) => ({
    id: s.id,
    name: s.name,
    needsRequest: s.needs_request,
    requestUrl: s.request_url,
    position: Number(s.position),
  }));
}

/** Seções do grupo (abertas a todo membro), por ramo e nome. */
export async function sections(db: Db, groupId: string): Promise<SectionInfo[]> {
  const sections = await rows<SectionInfo>(
    db,
    (sql) => sql`select id, name, branch::text as branch, active from public.sections where group_id = ${groupId}`,
  );
  return sections.sort(compareSections);
}

/** Adultos como as Ações os mostram (função `tasks_adults`: também para quem não lê o Associados). */
export async function adults(db: Db, groupId: string): Promise<Adult[]> {
  const list = await rpc(db, "tasks_adults", { p_group_id: groupId });
  return list.map((a) => ({
    id: a.id,
    name: a.name,
    nickname: a.nickname ?? null,
    active: a.active,
    scouterSectionIds: (a.scouter_section_ids ?? []) as string[],
    dirigente: a.dirigente,
  }));
}

/** Nomes de origem já usados pelo grupo, que não são indicador: as sugestões do campo Origem, dos mais usados. */
export async function originNames(db: Db, groupId: string): Promise<string[]> {
  const list = await rows<{ label: string }>(
    db,
    (sql) => sql`
      select label from public.task_origins where group_id = ${groupId} and label is not null
      group by label order by count(*) desc, label`,
  );
  return list.map((row) => row.label);
}

export async function saveOrganizer(
  db: Db,
  groupId: string,
  o: { id: string | null; name: string; short: string; external: boolean; commemorative: boolean; courses: boolean },
) {
  return rpc(db, "task_organizer_save", {
    p_group_id: groupId,
    p_id: o.id,
    p_name: o.name,
    p_short: o.short,
    p_external: o.external,
    p_commemorative: o.commemorative,
    p_courses: o.courses,
  });
}
export const deleteOrganizer = (db: Db, id: string) => rpc(db, "task_organizer_delete", { p_id: id });

export async function saveArea(
  db: Db,
  groupId: string,
  a: {
    id: string | null;
    name: string;
    short: string;
    color: AreaColor | null;
    memberIds: string[];
    memberOrder: string[] | null;
    controlDirectorates: Directorate[];
    homeAlertModules: HomeAlertModule[];
  },
) {
  await run(db, async (sql) => {
    const [saved] = await sql<{ id: string }[]>`
      select public.task_area_save_home_settings(${groupId}::uuid, ${a.id}::uuid, ${a.name}, ${a.short},
        ${a.color}, ${a.memberIds}::uuid[],
        array(select jsonb_array_elements_text(${sql.json(a.controlDirectorates)})::public.directorate),
        ${a.homeAlertModules}::text[]) as id`;
    if (a.memberOrder) {
      await sql`select public.task_area_save_member_order(${groupId}::uuid, ${saved.id}::uuid, ${a.memberOrder}::uuid[])`;
    }
  });
}
export const deleteArea = (db: Db, id: string) => rpc(db, "task_area_delete", { p_id: id });

export async function saveSpace(
  db: Db,
  groupId: string,
  /** `requestUrl`: nulo = não muda; vazio = tira o link. */
  s: { id: string | null; name: string; needsRequest: boolean; requestUrl: string | null },
) {
  return rpc(db, "task_space_save", {
    p_group_id: groupId,
    p_id: s.id,
    p_name: s.name,
    p_needs_request: s.needsRequest,
    p_request_url: s.requestUrl,
  });
}
export const deleteSpace = (db: Db, id: string) => rpc(db, "task_space_delete", { p_id: id });

export async function order(db: Db, groupId: string, kind: "orgaos" | "areas" | "espacos", ids: string[]) {
  await rpc(db, "tasks_order", { p_group_id: groupId, p_kind: kind, p_ids: ids });
}

export async function alertPrefs(db: Db, groupId: string, userId: string): Promise<AlertPrefs> {
  const [row] = await rows<{ scope: AlertScope; window_days: number }>(
    db,
    (sql) =>
      sql`select scope, window_days from public.task_alert_prefs where group_id = ${groupId} and user_id = ${userId}`,
  );
  return row ? { scope: row.scope, windowDays: Number(row.window_days) } : DEFAULT_ALERT_PREFS;
}

export async function saveAlertPrefs(db: Db, groupId: string, prefs: AlertPrefs) {
  await rpc(db, "task_alert_prefs_save", {
    p_group_id: groupId,
    p_scope: prefs.scope,
    p_window_days: prefs.windowDays,
  });
}

/** Cor da linha adicional Grupo, compartilhada pelas telas e pelo PDF. */
export async function groupRowColor(db: Db, groupId: string): Promise<AreaColor> {
  const [row] = await rows<{ group_row_color: AreaColor }>(
    db,
    (sql) => sql`select group_row_color from public.task_display_settings where group_id = ${groupId}`,
  );
  return row?.group_row_color ?? "azul";
}

export const saveGroupRowColor = (db: Db, groupId: string, color: AreaColor) =>
  rpc(db, "task_group_row_color_save", { p_group_id: groupId, p_color: color });
