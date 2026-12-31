import {
  provisionalRegistrationExpiries,
  registrationExpiries,
  scouterSections,
  transitions,
  upcomingDates,
  type Expiry,
  type ScouterSection,
  type Transition,
  type UpcomingDate,
} from "@/lib/associates/alerts";
import {
  associateAudiences,
  DIRECTORATES,
  itemApplies,
  matrixGroups,
  pendingCount,
  statusKey,
  statusMap,
  type ControlItem,
  type ControlStatusRow,
  type Directorate,
  type MatrixAudience,
  type MatrixPerson,
} from "@/lib/associates/controls";
import { activeRelativeIds, linksByAssociate, relativeRows } from "@/lib/associates/relatives";
import { lifeSummary, type Star } from "@/lib/associates/scout-life";
import { calendarRange } from "@/lib/home-calendar";
import type { Db } from "@/lib/server/db";
import type { Member } from "@/lib/server/session";
import { rpc, value } from "@/lib/server/pg/db";
import { daysBetween } from "@/lib/tasks/dates";
import { list as listAssociates } from "./associates";
import { items as listItems, statuses as listStatuses } from "./controls";
import { listOf as functionsOf } from "./functions";
import { links as listLinks } from "./relatives";
import { ofGroup as lifeOfGroup, ofMySections as sectionLife, type StarLife } from "./scout-life";

/** Estrela de atividade a entregar (aviso 15 dias antes, até a entrega). */
export type StarDue = { associateId: string; name: string; star: Star };

type ExpiryControl = { item: ControlItem; row?: ControlStatusRow };
export type HomeExpiry = Expiry & {
  provisional?: boolean;
  validity?: ExpiryControl;
  baseYear?: ExpiryControl;
};

export type AssociatesOverview = {
  dates: UpcomingDate[];
  /** As mesmas datas no prazo do calendário do Início, que vai além do da lista. */
  calendarDates: UpcomingDate[];
  transitions: Transition[];
  /** Pendências da matriz de controle (mesma conta da tela Controle), por aba. */
  pending: Record<MatrixAudience, number>;
  /** Registros de associados ativos vencidos ou com validade nos próximos dias. */
  expiries: HomeExpiry[];
  /** ATVs vencidos ou perto do término. */
  agreements: Expiry[];
  /** Estrelas de atividade a entregar, das mais antigas para as mais novas. */
  stars: StarDue[];
  /** Seções em que quem está logado é escotista hoje (vazio: não é escotista ou não tem associado ligado). */
  sections: ScouterSection[];
  /** Datas, transições e estrelas só dos jovens dessas seções (`true`) ou do grupo todo. */
  sectionOnly: boolean;
  /** Diretorias de controle associadas às áreas de planejamento do usuário. */
  controlDirectorates: Directorate[];
  hiddenControlDirectorates: Directorate[];
};

/** Escotista com acesso ao Associados: avisos da própria seção (padrão) ou do grupo todo. */
export type OverviewScope = { associateId: string | null; wholeGroup: boolean };

/** O que o Associados mostra no Início geral. */
export async function overview(
  db: Db,
  groupId: string,
  today: string,
  scope: OverviewScope,
): Promise<AssociatesOverview> {
  const [associates, allItems, statuses, links, life, functions, directorates] = await Promise.all([
    listAssociates(db, groupId),
    listItems(db, groupId),
    listStatuses(db, groupId),
    listLinks(db, groupId),
    lifeOfGroup(db, groupId),
    scope.associateId ? functionsOf(db, scope.associateId) : Promise.resolve([]),
    scope.associateId
      ? value<Directorate[]>(
          db,
          (sql) => sql`select to_json(public.associates_my_control_directorates(${groupId}::uuid))`,
        )
      : null,
  ]);
  // Escotista: datas, transições e estrelas só dos jovens das suas seções, como o chefe sem acesso (sectionOverview),
  // a menos que peça o grupo todo. O controle usa as diretorias das áreas do planejamento.
  const linked = associates.find((associate) => associate.id === scope.associateId);
  const sections = linked?.active
    ? scouterSections(
        functions.filter((fn) => !fn.started_on || fn.started_on <= today),
        today,
      )
    : [];
  const controlDirectorates = directorates ?? [];
  const hiddenControlDirectorates =
    !scope.wholeGroup && controlDirectorates.length > 0
      ? DIRECTORATES.filter((directorate) => !controlDirectorates.includes(directorate))
      : [];
  const sectionOnly = sections.length > 0 && !scope.wholeGroup;
  const sectionIds = new Set(sections.map((section) => section.id));
  const people = sectionOnly
    ? associates.filter((a) => a.active && a.branch !== "adulto" && a.section_id && sectionIds.has(a.section_id))
    : associates;
  const map = statusMap(statuses);
  const activeAssociates = new Set(associates.filter((a) => a.active).map((a) => a.id));
  const activeRelatives = activeRelativeIds(links, activeAssociates);
  const linksOf = linksByAssociate(links);

  const pendingFor = (audience: MatrixAudience) => {
    const items = matrixGroups(allItems, audience, hiddenControlDirectorates).flatMap((group) => group.items);
    const people = associates
      .filter((a) => a.active)
      .map((a): MatrixPerson => ({
        id: a.id,
        name: a.name,
        active: true,
        audiences: associateAudiences(a.branch),
        detail: "",
      }))
      .filter((p) => p.audiences.includes(audience))
      .flatMap((p) => [
        p,
        ...(audience === "jovem" ? relativeRows(linksOf.get(p.id) ?? [], activeRelatives, activeAssociates) : []),
      ]);
    return pendingCount(people, items, map);
  };

  const activeItems = allItems.filter((item) => item.active);
  const byItem = new Map(activeItems.map((item) => [item.id, item]));
  const byAssociate = new Map(associates.map((associate) => [associate.id, associate]));
  const isNamed = (item: ControlItem, name: string) => item.name.trim().toLocaleLowerCase("pt-BR") === name;
  const registrationItems = activeItems.filter(
    (item) => item.value_kind === "data" && isNamed(item, "validade do registro"),
  );
  const showsAllRegistrations = scope.wholeGroup || controlDirectorates.includes("administrativa");
  const validityItems = registrationItems.filter(
    (item) => showsAllRegistrations || controlDirectorates.includes(item.directorate),
  );
  const yearItems = activeItems.filter((item) => item.value_kind === "ano" && isNamed(item, "ano-base do registro"));
  const withControls = (expiry: Expiry, item: ControlItem | undefined): HomeExpiry => {
    const associate = byAssociate.get(expiry.associateId)!;
    const applicableYearItems = yearItems.filter((year) => itemApplies(year, associateAudiences(associate.branch)));
    const baseYear =
      applicableYearItems.find((year) => year.directorate === item?.directorate) ?? applicableYearItems[0];
    return {
      ...expiry,
      validity: item ? { item, row: map.get(statusKey(expiry.associateId, item.id)) } : undefined,
      baseYear: baseYear ? { item: baseYear, row: map.get(statusKey(expiry.associateId, baseYear.id)) } : undefined,
    };
  };
  const expiries = registrationExpiries(statuses, associates, validityItems, today).map((expiry) =>
    withControls(expiry, byItem.get(expiry.itemId)),
  );
  if (showsAllRegistrations || validityItems.length > 0) {
    for (const expiry of provisionalRegistrationExpiries(associates, today)) {
      const associate = byAssociate.get(expiry.associateId)!;
      const item = validityItems.find((candidate) => itemApplies(candidate, associateAudiences(associate.branch)));
      expiries.push({ ...withControls(expiry, item), provisional: true });
    }
  }
  // ATV (experiência ou seguintes): perto do fim, conversa de avaliação e novo acordo, pelo Controle de dados
  const agreements = registrationExpiries(
    statuses,
    associates.filter((associate) => associate.branch === "adulto"),
    activeItems.filter(
      (item) => isNamed(item, "atv") && (scope.wholeGroup || controlDirectorates.includes(item.directorate)),
    ),
    today,
  );
  expiries.sort((a, b) => a.validUntil.localeCompare(b.validUntil) || a.name.localeCompare(b.name, "pt-BR"));

  return {
    dates: upcomingDates(people, today),
    calendarDates: calendarDates(people, today),
    transitions: transitions(people, today),
    pending: { jovem: pendingFor("jovem"), adulto: pendingFor("adulto") },
    expiries,
    agreements,
    stars: starsDue(people, life, today),
    sections,
    sectionOnly,
    controlDirectorates,
    hiddenControlDirectorates,
  };
}

function calendarDates(people: Parameters<typeof upcomingDates>[0], today: string): UpcomingDate[] {
  const { from, to } = calendarRange(today);
  return upcomingDates(people, today, daysBetween(from, today), daysBetween(today, to));
}

/** Estrelas a entregar (aviso `STAR_NOTICE_DAYS` antes, até a entrega), das mais antigas para as mais novas. */
function starsDue(
  people: { id: string; name: string; promise_date: string | null }[],
  life: StarLife,
  today: string,
): StarDue[] {
  return people
    .flatMap((a) => {
      const pending = lifeSummary({
        periods: life.periods.get(a.id) ?? [],
        promiseDate: a.promise_date,
        records: life.stars.get(a.id) ?? [],
        exclusions: life.exclusions.get(a.id) ?? [],
        today,
      }).pending;
      return pending ? [{ associateId: a.id, name: a.name, star: pending }] : [];
    })
    .sort((x, y) => x.star.dueOn.localeCompare(y.star.dueOn) || x.name.localeCompare(y.name, "pt-BR"));
}

/**
 * Para quem não vê o Associados (chefes): só aniversários, promessas, transições e estrelas de atividade dos jovens das
 * seções em que a pessoa é escotista (associado ligado ao acesso em /usuarios). Sem controle nem vencimentos de registro.
 */
export async function sectionOverview(db: Db, groupId: string, today: string): Promise<AssociatesOverview> {
  const [people, life] = await Promise.all([
    rpc(db, "associates_section_alert_rows", { p_group_id: groupId }),
    sectionLife(db, groupId),
  ]);
  return {
    dates: upcomingDates(people, today),
    calendarDates: calendarDates(people, today),
    transitions: transitions(people, today),
    pending: { jovem: 0, adulto: 0 },
    expiries: [],
    agreements: [],
    stars: starsDue(people, life, today),
    sections: [],
    sectionOnly: true,
    controlDirectorates: [],
    hiddenControlDirectorates: [],
  };
}

/**
 * Avisos do Início pelo que a pessoa pode: com as fichas, do grupo; sem elas, as datas e estrelas só da própria seção,
 * mais o controle de quem o vê.
 */
export async function homeAssociates(member: Member, today: string, wholeGroup: boolean): Promise<AssociatesOverview> {
  const { db, groupId, associateId, can } = member;
  const scope = { associateId, wholeGroup };
  if (can("associados:ver-fichas")) return overview(db, groupId, today, scope);
  if (!can("controle:ver")) return sectionOverview(db, groupId, today);
  const [all, section] = await Promise.all([overview(db, groupId, today, scope), sectionOverview(db, groupId, today)]);
  const { dates, calendarDates, transitions, stars } = section;
  return { ...all, dates, calendarDates, transitions, stars, sectionOnly: true };
}
