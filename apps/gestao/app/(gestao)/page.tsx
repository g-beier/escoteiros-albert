import { canImportInventory } from "@/lib/inventory/access";
import { canSeeRecords } from "@/lib/associates/access";
import { canCreateDebts } from "@/lib/finance/access";
import { ClearParams } from "@/components/shell/clear-params";
import { homeForecasts, type PendingForecast } from "@/lib/server/associates/attendance-forecast";
import { pendingBookings } from "@/lib/server/tasks/bookings";
import { myHomeAlertModules } from "@/lib/server/tasks/catalog";
import { HOME_ALERT_MODULE_LABELS as MODULE_LABEL, type HomeAlertModule } from "@/lib/tasks/home-alert-modules";
import { directorateLabels, hiddenParam } from "@/lib/associates/controls";
import { Link } from "@geas/ui/components/link";
import { upperCaseName } from "@geas/ui/lib/text";
import { BrandCorners, EmptyState } from "@geas/ui/components/empty-state";
import { HOME_LIST_MAX, HOME_ROW, placeHomeCards, type HomeCard } from "@/lib/home-layout";
import type { CSSProperties, ReactNode } from "react";
import {
  IconArrowRight,
  IconAward,
  IconBox,
  IconCalendarCheck,
  IconChecklist,
  IconCircleCheck,
  IconCoin,
  IconExternalLink,
  IconId,
  IconLock,
} from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@geas/ui/components/alert";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { Badge } from "@geas/ui/components/badge";
import { ListCard } from "@geas/ui/components/stat-card";
import { cn } from "@geas/ui/lib/utils";
import { RegistrationExpiryRow } from "@/components/associates/registration-expiry-row";
import { HomeAssociateAlertRow } from "@/components/associates/home-alert-row";
import {
  NO_ATTENDANCE_ALERTS,
  attendanceAlerts,
  sectionAttendanceAlerts,
} from "@/lib/server/associates/attendance-alerts";
import { AlignBottoms } from "@/components/shell/align-bottoms";
import { DateTile } from "@/components/shell/date-tile";
import { QueryChoice } from "@/components/shell/query-filters";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { HomeCalendar } from "@/components/shell/home-calendar";
import { HomeList } from "@/components/shell/home-list";
import { ChartSwatch, YearChart } from "@/components/finance/year-chart";
import { GlobalSearch } from "@/components/shell/global-search";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { STATUS_MODULES, type StatusModule } from "@/components/shell/status-page";
import { ALL_DATES, currentYear } from "@/lib/finance/filters";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import { monthStart } from "@/lib/finance/receipts";
import * as receiptsData from "@/lib/server/finance/receipts";
import { dateBR, formatCents, MONTHS_SHORT } from "@/lib/format";
import { calendarDays, type CalendarItem } from "@/lib/home-calendar";
import { addDays } from "@/lib/tasks/dates";
import { EXPIRY_WARNING_DAYS } from "@/lib/inventory/vocabulary";
import { DATES_AFTER_DAYS, relativeDay, transitionUrgency, VALIDITY_WARNING_DAYS } from "@/lib/associates/alerts";
import { ageYearsMonthsLabel, nextBranch } from "@/lib/associates/model";
import { lifeBranchShort } from "@/lib/associates/scout-life";
import { homeAssociates } from "@/lib/server/associates/home";
import { alerts as trainingAlerts } from "@/lib/server/associates/training";
import { COMMON_SCREENS, menuScreens, moduleMenus } from "@/lib/navigation";
import { REVIEW_HREF } from "@/lib/quick";
import { USEFUL_LINKS } from "@/lib/useful-links";
import { catalog as associateCatalog } from "@/lib/server/associates/sections";
import { countToReview as associatesToReview } from "@/lib/server/associates/associates";
import { countToReview as entriesToReview } from "@/lib/server/finance/entries";
import * as financeHome from "@/lib/server/finance/home";
import { overview as inventoryOverview } from "@/lib/server/inventory/overview";
import { pageSession } from "@/lib/server/session";
import { open as openEnrollmentList } from "@/lib/server/associates/enrollment";
import { open as openVolunteerList } from "@/lib/server/associates/volunteer";
import { VolunteerRow } from "@/components/associates/volunteer/volunteer-list";
import { enrollmentFlowLabels, pendingOf } from "@/lib/associates/enrollment";
import { overview as tasksOverview } from "@/lib/server/tasks/home";
import { AlertPrefsButton } from "@/components/tasks/alert-prefs";
import { SaturdayCard } from "@/components/tasks/saturday-card";
import { SectionPresence } from "@/components/associates/section-presence";
import { eventDays, eventHref, nextSaturday } from "@/lib/tasks/home-agenda";
import { ALERT_SCOPE_LABELS, TASK_KIND_LABELS } from "@/lib/tasks/model";
import { responsiblesLabel, shortTitle } from "@/lib/tasks/labels";

type Module = Exclude<HomeAlertModule, "educativos"> | "acoes";
/** Assunto do aviso: os grupos de "Precisa de atenção", nesta ordem. */
const ALERT_GROUPS = ["Frequência", "Cadastro e formação", "Financeiro", "Inventário", "Ações"] as const;
/** `urgent` = prazo vencido; `todo` = a fazer; `backlog` = volume que se resolve aos poucos. */
const ALERT_TONES = { urgent: "destructive", todo: "caution", backlog: "muted" } as const;
const ALERT_ICONS = {
  Frequência: IconCalendarCheck,
  "Cadastro e formação": IconId,
  Financeiro: IconCoin,
  Inventário: IconBox,
  Ações: IconChecklist,
} satisfies Record<(typeof ALERT_GROUPS)[number], unknown>;
type Alert = {
  group: (typeof ALERT_GROUPS)[number];
  tone: keyof typeof ALERT_TONES;
  count: number;
  label: string;
  detail?: string;
  href?: string;
};
const TRANSITION_BADGE = { urgent: "destructive", soon: "caution", later: "info" } as const;
/** Linhas à vista em cada lista (`HomeList`), antes das que ocupam a sobra da coluna. */
const HOME_ROWS = 5;
/** Altura do botão "Mostrar todos". */
const MORE_BUTTON = 36;
/** Vão entre os cartões (`gap-5`). */
const GAP = 20;
type HomeCardKey = "expiries" | "inventory" | "enrollments" | "stars" | "dates" | "links";
/** Estrela vencida há mais que isso é atraso antigo: no Início vira contagem quando a lista não cabe. */
const STAR_LATE_DAYS = 30;
const FORECASTS_SHOWN = 3;
const LONG_DATE = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const longDate = (iso: string) => LONG_DATE.format(new Date(`${iso}T12:00:00Z`));
const shortDate = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]}`;
const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Início geral, em painel: à esquerda, o que precisa de atenção (avisos por assunto) e os números dos módulos; à direita,
 * a agenda (calendário das próximas semanas, prazos das Ações, aniversários); embaixo, quem acompanhar (registros,
 * inscrições, estrelas), datas e links úteis, encaixados para as três colunas terminarem juntas. O que tem lista própria na página não vira aviso; o calendário é
 * outra leitura das mesmas datas, não uma lista a mais.
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ avisos?: string; "sem-acesso"?: string }>;
}) {
  const { avisos, "sem-acesso": deniedParam } = await searchParams;
  // veio de um módulo que a pessoa não pode abrir (requireModule): explica em vez de só trocar de tela
  const denied = deniedParam && deniedParam in STATUS_MODULES ? STATUS_MODULES[deniedParam as StatusModule] : null;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const year = currentYear();
  const today = todayInSaoPaulo();

  const wholeGroup = avisos === "grupo";
  const personalModules = !wholeGroup && member.associateId ? await myHomeAlertModules(db, groupId) : [];
  const includesModule = (module: HomeAlertModule) => wholeGroup || personalModules.includes(module);
  const finance = member.can("financeiro:ver-resumo") && includesModule("financeiro");
  const seesEntries = finance && member.can("financeiro:ver-lancamentos");
  const showInventory = member.can("inventario:ver") && includesModule("inventario");
  const showTasks = member.can("acoes:ver");
  const showAssociateReview = includesModule("associados");
  const showEducationalAlerts = includesModule("educativos");
  // com as fichas, avisos do grupo; sem elas, só os da própria seção (funções do banco). O controle é à parte
  const associatesFull = member.can("associados:ver-fichas");
  const seesControls = member.can("controle:ver");
  const seesRecords = canSeeRecords(member);
  const [
    months,
    pendingDocs,
    accounts,
    overdue,
    openLines,
    inventory,
    associates,
    entriesReview,
    associatesReview,
    tasks,
    donationsWithoutReceipt,
    openDebts,
  ] = await Promise.all([
    finance ? financeHome.yearMonths(db, groupId, year) : Promise.resolve([]),
    seesEntries ? financeHome.pendingDocuments(db, groupId) : Promise.resolve(0),
    finance ? financeHome.accountBalances(db, groupId, today) : Promise.resolve([]),
    finance ? financeHome.overdueFees(db, groupId, year) : Promise.resolve([]),
    finance && member.can("extrato:conciliar") ? financeHome.openStatementLines(db, groupId) : Promise.resolve(0),
    showInventory ? inventoryOverview(db, groupId, today, member.can("inventario:revisar-movimentacoes")) : null,
    homeAssociates(member, today, wholeGroup),
    finance && member.can("financeiro:revisar-lancamentos") ? entriesToReview(db, groupId) : Promise.resolve(0),
    showAssociateReview && member.can("associados:revisar-cadastro")
      ? associatesToReview(db, groupId)
      : Promise.resolve(0),
    showTasks ? tasksOverview(member, wholeGroup) : null,
    // ao fechar o mês, doação sem recibo vira pendência (o mês corrente só aparece na tela de recibos)
    seesEntries && member.can("recibos:emitir")
      ? receiptsData.pendingBefore(db, groupId, monthStart(today))
      : Promise.resolve(0),
    finance && member.can("dividas:ver") ? financeHome.openDebtTotals(db, groupId) : { openCents: 0, debtors: 0 },
  ]);
  // Frequência: a DME (área "educativos" nos avisos) vê todas as seções, os adultos e dá OK nas faltas; o escotista,
  // só as próprias seções (com ou sem acesso ao Associados).
  const seesAttendance = member.can("frequencia:ver");
  const attendanceDme = seesAttendance && showEducationalAlerts;
  const attendanceSections = seesAttendance && !attendanceDme ? associates.sections.map((section) => section.id) : [];
  const attendance = attendanceDme
    ? await attendanceAlerts(db, groupId, today, { sectionIds: null, adults: true })
    : attendanceSections.length
      ? await attendanceAlerts(db, groupId, today, { sectionIds: new Set(attendanceSections), adults: false })
      : !(associatesFull && seesAttendance) && member.associateId
        ? await sectionAttendanceAlerts(db, groupId, today)
        : NO_ATTENDANCE_ALERTS;
  // Plano de formação: pendências da DME, para quem as resolve
  const training =
    showEducationalAlerts && member.can("formacao:editar")
      ? await trainingAlerts(db, groupId, today)
      : { withoutAdvisor: 0, late: 0, toReview: 0 };
  // a grade (com o OK das faltas) é do Associados; o chefe sem acesso só vê a contagem
  const youthAttendanceHref = seesAttendance ? "/associados/frequencia/jovens" : undefined;
  const income = months.reduce((sum, m) => sum + m.income, 0);
  const expense = months.reduce((sum, m) => sum + m.expense, 0);
  const inAccounts = accounts.reduce((sum, a) => sum + (a.balanceCents ?? 0), 0);
  // Nada no ano e nenhum saldo: em vez de quatro R$ 0,00, o primeiro passo.
  const financeEmpty = accounts.length === 0 || (income === 0 && expense === 0 && inAccounts === 0);
  // Ano sem movimento (começo de janeiro): o gráfico seria só um eixo vazio; no lugar dele, o saldo de cada conta.
  const yearWithoutEntries = months.every((m) => m.income === 0 && m.expense === 0);
  const accountsWithBalance = accounts.filter((account) => account.balanceCents);

  const plural = (count: number, one: string, many: string) => `${count === 1 ? one : many}`;
  const hasPersonalControl = associates.controlDirectorates.length > 0;
  const showControl = seesControls && (wholeGroup || hasPersonalControl);
  const expiryCount = associates.expiries.length + associates.agreements.length;
  const showRegistration =
    seesControls && (wholeGroup || associates.controlDirectorates.includes("administrativa") || expiryCount > 0);
  const showDates = associatesFull || associates.dates.length > 0;
  // POP 01 e POP 03: inscrições de jovens e de voluntários em andamento, com o que falta e o prazo mais perto
  const [openEnrollments, openVolunteers] = associatesFull
    ? await Promise.all([openEnrollmentList(db, groupId), openVolunteerList(db, groupId)])
    : [[], []];
  const enrollmentCount = openEnrollments.length + openVolunteers.length;
  // as que vencem agora primeiro, depois as atrasadas; se não couberem, as atrasadas ficam só na contagem
  const starsLateBefore = addDays(today, -STAR_LATE_DAYS);
  const currentStars = associates.stars.filter((s) => s.star.dueOn >= starsLateBefore);
  const lateStars = associates.stars.filter((s) => s.star.dueOn < starsLateBefore);
  const foldLateStars = associatesFull && associates.stars.length > HOME_ROWS && lateStars.length > 0;
  const passageCatalog =
    showEducationalAlerts && member.can("associados:movimentar") && associates.transitions.length
      ? await associateCatalog(db, groupId)
      : null;
  const transitionRows = associates.transitions.map((transition) => {
    const next = nextBranch(transition.branch);
    return (
      <HomeAssociateAlertRow
        key={transition.associateId}
        id={transition.associateId}
        name={upperCaseName(transition.name)}
        today={today}
        canRead={seesRecords}
        action={
          passageCatalog && next ? { kind: "passage", branch: transition.branch, next, catalog: passageCatalog } : null
        }
      >
        <PersonLink
          href={seesRecords ? `/associados/${transition.associateId}` : undefined}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm"
        >
          <span className="min-w-40 flex-1">
            <span className="block truncate">{upperCaseName(transition.name)}</span>
            <span className="block text-xs text-muted-foreground">
              {transition.label} · <span className="num">{ageYearsMonthsLabel(transition.age)}</span>
            </span>
          </span>
          <Badge
            variant={TRANSITION_BADGE[transitionUrgency(transition, today)]}
            className="shrink-0"
            title={transition.text}
          >
            {transition.level === "critico" ? (
              "passagem atrasada"
            ) : transition.level === "iniciada" ? (
              "em transição"
            ) : (
              <span>
                {/* nas colunas mais estreitas, o lugar é do nome e da idade */}
                <span className="xl:max-[1400px]:sr-only">passar </span>até {dateBR(transition.dueOn)}
              </span>
            )}
          </Badge>
        </PersonLink>
      </HomeAssociateAlertRow>
    );
  });
  const controlScope =
    associates.hiddenControlDirectorates.length > 0
      ? associates.controlDirectorates.map((directorate) => directorateLabels[directorate]).join(", ")
      : undefined;
  const hiddenControlQuery = hiddenParam(associates.hiddenControlDirectorates);
  const controlFilter = hiddenControlQuery ? `&ocultar=${encodeURIComponent(hiddenControlQuery)}` : "";
  const scopeChoice = (
    <QueryChoice
      param="avisos"
      label="Escopo dos avisos"
      options={[
        { value: "meus", label: "Meus avisos" },
        { value: "grupo", label: "Grupo todo" },
      ]}
    />
  );
  const scopeNote =
    associates.sectionOnly && associates.sections.length > 0
      ? ` (${associates.sections.map((s) => s.name).join(", ")})`
      : "";
  const saturday = nextSaturday(today);
  const [{ pending: forecasts, saturday: saturdayAttendance }, bookingRequests] = await Promise.all([
    homeForecasts(db, groupId, member.associateId, today, saturday),
    member.can("espacos:confirmar-reservas") ? pendingBookings(db, groupId, today) : { count: 0, day: null },
  ]);
  // só o que é meu: a lista completa abre com o mesmo recorte
  const mineFilter = tasks && tasks.prefs.scope !== "todas" ? "&minhas=1" : "";
  const unmarkedSaturdays = attendance.sections.reduce((sum, pending) => sum + pending.days.length, 0);
  const alerts: Alert[] = (
    [
      {
        group: "Financeiro",
        tone: "todo",
        count: entriesReview,
        label: plural(entriesReview, "lançamento para revisar", "lançamentos para revisar"),
        href: REVIEW_HREF.financeiro,
      },
      {
        group: "Financeiro",
        tone: "todo",
        count: pendingDocs,
        label: plural(pendingDocs, "lançamento sem documento na pasta", "lançamentos sem documento na pasta"),
        href: `/financeiro/lancamentos/movimentacoes?pasta=pendente&de=${ALL_DATES}`,
      },
      {
        group: "Financeiro",
        tone: "todo",
        count: donationsWithoutReceipt,
        label: plural(
          donationsWithoutReceipt,
          "doação de mês fechado sem recibo",
          "doações de meses fechados sem recibo",
        ),
        href: "/financeiro/comprovantes#sem-recibo",
      },
      {
        group: "Financeiro",
        tone: "urgent",
        count: overdue.length,
        label: plural(overdue.length, "associado com mensalidade atrasada", "associados com mensalidade atrasada"),
        // sem ver quem paga, só a contagem do Resumo
        href: member.can("mensalidades:ver") ? "/financeiro/mensalidades/controle?atrasados=1" : "/financeiro",
      },
      {
        group: "Financeiro",
        tone: "todo",
        count: openLines,
        label: plural(openLines, "linha do extrato a conciliar", "linhas do extrato a conciliar"),
        href: "/financeiro/extrato",
      },
      {
        group: "Inventário",
        tone: "todo",
        count: inventory?.pendingReview ?? 0,
        label: plural(inventory?.pendingReview ?? 0, "movimentação para revisar", "movimentações para revisar"),
        href: "/inventario/movimentacoes?revisao=para_revisar",
      },
      {
        group: "Inventário",
        tone: "todo",
        count: inventory?.belowMinimum ?? 0,
        label: plural(inventory?.belowMinimum ?? 0, "material abaixo do mínimo", "materiais abaixo do mínimo"),
        href: "/inventario/materiais?alerta=1",
      },
      {
        group: "Inventário",
        tone: "urgent",
        count: inventory?.expired ?? 0,
        label: plural(inventory?.expired ?? 0, "lote vencido", "lotes vencidos"),
        href: "/inventario/materiais?validade=vencido",
      },
      {
        group: "Cadastro e formação",
        tone: "todo",
        count: associatesReview,
        label: plural(associatesReview, "cadastro para revisar", "cadastros para revisar"),
        href: REVIEW_HREF.associados,
      },
      {
        group: "Cadastro e formação",
        tone: "backlog",
        count: showControl ? associates.pending.jovem : 0,
        label: plural(
          associates.pending.jovem,
          "pendência no controle dos jovens",
          "pendências no controle dos jovens",
        ),
        detail: controlScope,
        href: `/associados/controle?pendencias=1${controlFilter}`,
      },
      {
        group: "Cadastro e formação",
        tone: "backlog",
        count: showControl ? associates.pending.adulto : 0,
        label: plural(
          associates.pending.adulto,
          "pendência no controle dos adultos",
          "pendências no controle dos adultos",
        ),
        detail: controlScope,
        href: `/associados/controle?publico=adultos&pendencias=1${controlFilter}`,
      },
      {
        group: "Frequência",
        tone: "todo",
        count: unmarkedSaturdays,
        label: plural(unmarkedSaturdays, "frequência pendente dos jovens", "frequências pendentes dos jovens"),
        detail: attendance.sections.map((pending) => `${pending.section.name} ${pending.days.length}`).join(" · "),
        href: youthAttendanceHref,
      },
      {
        group: "Frequência",
        tone: "todo",
        count: attendance.adults.length,
        label: plural(attendance.adults.length, "frequência pendente dos adultos", "frequências pendentes dos adultos"),
        href: "/associados/frequencia/adultos",
      },
      {
        group: "Frequência",
        tone: "todo",
        count: attendance.absences.length,
        label: plural(attendance.absences.length, "jovem com faltas a verificar", "jovens com faltas a verificar"),
        href: youthAttendanceHref,
      },
      {
        group: "Cadastro e formação",
        tone: "backlog",
        count: training.withoutAdvisor,
        label: plural(training.withoutAdvisor, "adulto sem APF", "adultos sem APF"),
        href: "/associados/formacao/adultos?apf=sem",
      },
      {
        group: "Cadastro e formação",
        tone: "todo",
        count: training.late,
        label: plural(training.late, "passo do plano de formação sem marca", "passos do plano de formação sem marca"),
        href: "/associados/formacao/previsao?aviso=marcar",
      },
      {
        group: "Cadastro e formação",
        tone: "todo",
        count: training.toReview,
        label: plural(training.toReview, "inscrição em curso a conferir", "inscrições em cursos a conferir"),
        href: "/associados/formacao/previsao?aviso=conferir",
      },
      {
        group: "Inventário",
        tone: "todo",
        count: inventory?.expiringSoon ?? 0,
        label: plural(
          inventory?.expiringSoon ?? 0,
          `lote vence nos próximos ${EXPIRY_WARNING_DAYS} dias`,
          `lotes vencem nos próximos ${EXPIRY_WARNING_DAYS} dias`,
        ),
        href: "/inventario/materiais?validade=valido&ordem=validade",
      },
      {
        group: "Ações",
        tone: "todo",
        count: bookingRequests.count,
        label: plural(
          bookingRequests.count,
          "reserva de espaço aguardando confirmação",
          "reservas de espaço aguardando confirmação",
        ),
        href: `/espacos?dia=${bookingRequests.day}`,
      },
      ...(tasks
        ? ([
            {
              group: "Ações",
              tone: "urgent",
              count: tasks.overview.late.length,
              label: plural(tasks.overview.late.length, "ação atrasada", "ações atrasadas"),
              href: `/acoes/lista?situacao=atrasada${mineFilter}`,
            },
            {
              group: "Ações",
              tone: "todo",
              count: tasks.notices?.unread ?? 0,
              label: plural(tasks.notices?.unread ?? 0, "comentário para você ler", "comentários para você ler"),
              href: tasks.notices?.href ?? "/acoes/mes",
            },
            {
              group: "Ações",
              tone: "todo",
              count: tasks.overview.unmarked.length,
              label: plural(
                tasks.overview.unmarked.length,
                "ação sem marca no mês passado",
                "ações sem marca no mês passado",
              ),
              href: "/acoes/mes",
            },
            {
              group: "Ações",
              tone: "todo",
              count: tasks.review.toConfirm,
              label: plural(tasks.review.toConfirm, "data a confirmar nas Ações", "datas a confirmar nas Ações"),
              href: "/acoes/revisar",
            },
            {
              group: "Ações",
              tone: "todo",
              count: tasks.review.toReview,
              label: plural(
                tasks.review.toReview,
                "registro das Ações para revisar",
                "registros das Ações para revisar",
              ),
              href: "/acoes/revisar",
            },
          ] satisfies Alert[])
        : []),
    ] satisfies Alert[]
  ).filter((alert) => alert.count > 0);
  const toneOrder = Object.keys(ALERT_TONES);
  // o assunto com o aviso mais urgente vem primeiro; no empate, a ordem de `ALERT_GROUPS`
  const alertGroups = ALERT_GROUPS.map((title) => ({
    title,
    alerts: alerts
      .filter((alert) => alert.group === title)
      .sort((a, b) => toneOrder.indexOf(a.tone) - toneOrder.indexOf(b.tone)),
  }))
    .filter((group) => group.alerts.length > 0)
    .sort((a, b) => toneOrder.indexOf(a.alerts[0].tone) - toneOrder.indexOf(b.alerts[0].tone));

  // Listas vazias viram uma linha só, em vez de uma caixa vazia cada.
  const quiet = [
    ...(showRegistration && expiryCount === 0
      ? [{ title: "Vencimentos", text: `nada vence nos próximos ${VALIDITY_WARNING_DAYS} dias` }]
      : []),
    ...(showEducationalAlerts && associates.stars.length === 0
      ? [
          {
            title: "Estrelas de atividade",
            text: `nenhuma a entregar${scopeNote}`,
          },
        ]
      : []),
    ...(showDates && associates.dates.length === 0
      ? [
          {
            title: "Aniversários e promessas",
            text: `nenhum nos próximos ${DATES_AFTER_DAYS} dias${scopeNote}`,
          },
        ]
      : []),
    ...(showEducationalAlerts && associates.transitions.length === 0
      ? [{ title: "Transição de ramo", text: `nenhum jovem em período de transição${scopeNote}` }]
      : []),
  ];

  const upcoming = tasks?.overview.upcoming.slice(0, 8) ?? [];
  const yearsLabel = (date: (typeof associates.dates)[number]) =>
    date.kind === "aniversario"
      ? `${date.years} anos`
      : `${date.years} ${date.years === 1 ? "ano" : "anos"} de promessa`;
  const beyondWindow = upcoming.some(({ days }) => (days ?? 0) > (tasks?.prefs.windowDays ?? 0));
  const calendarEvents = eventDays(tasks?.events ?? []);
  const eventsInCalendar = new Set(calendarEvents.map((event) => event.eventId));
  // lembretes do grupo; a previsão de presença, que cada um responde por si, fica só no pé do calendário
  const calendarItems: CalendarItem[] = [
    ...calendarEvents.map(({ date, title, detail, href }) => ({
      date,
      mark: "agenda" as const,
      kind: detail,
      title,
      href,
    })),
    ...(tasks?.calendar.registrations ?? []).map(({ event, days }) => ({
      date: addDays(today, days),
      mark: "agenda" as const,
      kind: "Fim das inscrições",
      title: shortTitle(event),
      href: eventHref(event),
    })),
    // a ação de um evento tem a data dele, que já está no calendário
    ...(tasks?.calendar.upcoming ?? [])
      .filter(({ task }) => task.kind !== "evento" || !task.eventId || !eventsInCalendar.has(task.eventId))
      .map(({ task, days }) => ({
        date: addDays(today, days ?? 0),
        mark: "agenda" as const,
        kind: TASK_KIND_LABELS[task.kind],
        title: task.title,
        href: `/acoes/${task.id}`,
      })),
    ...associates.calendarDates.map((date) => ({
      date: date.on,
      mark: "lembrete" as const,
      kind: `${date.kind === "aniversario" ? "Aniversário" : "Promessa"} · ${yearsLabel(date)}`,
      title: upperCaseName(date.name),
      href: seesRecords ? `/associados/${date.associateId}` : undefined,
    })),
    ...(showRegistration ? [...associates.expiries, ...associates.agreements] : []).map((expiry) => ({
      date: expiry.validUntil,
      mark: "lembrete" as const,
      kind: `Vencimento · ${expiry.item}`,
      title: upperCaseName(expiry.name),
      href: `/associados/${expiry.associateId}`,
    })),
  ];
  const calendar = calendarDays(calendarItems, today);
  const showTransitions = showEducationalAlerts && transitionRows.length > 0;
  const showPresence = attendance.presence.length > 0;
  const followUps = [
    showRegistration && expiryCount > 0,
    enrollmentCount > 0,
    showEducationalAlerts && associates.stars.length > 0,
    showTransitions,
  ].filter(Boolean).length;

  const inventoryCard = inventory && (
    <ModuleCard key="inventory" module="inventario" href="/inventario/materiais" linkLabel="Materiais">
      {inventory.materials === 0 ? (
        <EmptyState
          className="py-6"
          title="Nenhum material cadastrado ainda."
          description={
            member.can("inventario:editar-materiais")
              ? "Cadastre o primeiro material ou carregue a planilha do inventário."
              : "Quando os materiais forem cadastrados, o resumo aparece aqui."
          }
          action={
            member.can("inventario:editar-materiais") && (
              <div className="flex flex-wrap justify-center gap-2">
                {canImportInventory(member) && member.can("dados:importar") && (
                  <Link href="/importar" className={buttonVariants({ variant: "outline" })}>
                    Importar planilha
                  </Link>
                )}
                <Link href="/inventario/materiais/novo" className={buttonVariants()}>
                  Novo material
                </Link>
              </div>
            )
          }
        />
      ) : (
        <div className="@container px-4 pt-3 pb-4">
          {/* mínimo e validade já estão em "Precisa de atenção" */}
          <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3">
            <Figure label="Materiais" value={INTEGER.format(inventory.materials)} href="/inventario/materiais" />
            <Figure label="Valor estimado" value={formatCents(inventory.estimatedValueCents)} />
          </dl>
        </div>
      )}
    </ModuleCard>
  );

  // Cartões que completam as três colunas da tela larga (lib/home-layout.ts): as alturas são estimativas em px.
  const listHeight = (count: number) =>
    43 + Math.min(count, HOME_ROWS) * HOME_ROW + (count > HOME_ROWS ? MORE_BUTTON : 0);
  const spareRows = (count: number) => Math.min(Math.max(0, count - HOME_ROWS), HOME_LIST_MAX - HOME_ROWS);
  const homeCards: HomeCard<HomeCardKey>[] = [
    ...(showRegistration && expiryCount > 0
      ? [
          {
            key: "expiries" as const,
            height: listHeight(expiryCount),
            home: 0 as const,
            spare: spareRows(expiryCount),
          },
        ]
      : []),
    ...(inventoryCard ? [{ key: "inventory" as const, height: 120, home: 0 as const }] : []),
    ...(enrollmentCount > 0
      ? [
          {
            key: "enrollments" as const,
            height: listHeight(enrollmentCount),
            home: 1 as const,
            spare: spareRows(enrollmentCount),
          },
        ]
      : []),
    ...(showEducationalAlerts && associates.stars.length > 0
      ? [
          {
            key: "stars" as const,
            height: listHeight(foldLateStars ? currentStars.length : associates.stars.length),
            home: 1 as const,
            spare: spareRows(associates.stars.length),
          },
        ]
      : []),
    ...(showDates && associates.dates.length > 0
      ? [
          {
            key: "dates" as const,
            height: listHeight(associates.dates.length),
            home: 2 as const,
            spare: spareRows(associates.dates.length),
          },
        ]
      : []),
    { key: "links", height: 43 + USEFUL_LINKS.length * 39, home: 2 },
  ];
  const groupHeights = alertGroups.map((group) =>
    group.alerts.reduce((sum, alert) => sum + (alert.detail ? 66 : 48), 42),
  );
  const alertsHeight = 43 + Math.max(24, ...groupHeights, groupHeights.reduce((sum, height) => sum + height, 0) / 3);
  const transitionsHeight = showTransitions ? 20 + listHeight(transitionRows.length) : 0;
  const presenceHeight = showPresence ? 20 + 78 + attendance.presence.length * 67 : 0;
  // Só uma das duas: em tela larga ela fica com uma coluna, e o Financeiro, com a outra; cada coluna segue por si.
  const split = showTransitions !== showPresence;
  const financeBody = yearWithoutEntries ? accountsWithBalance.length * 33 : 208;
  const financeHeight = !finance ? 0 : 20 + (financeEmpty ? 178 : split ? 209 + financeBody : 330);
  const mainHeights = split
    ? [alertsHeight + transitionsHeight + presenceHeight, alertsHeight + financeHeight]
    : Array<number>(2).fill(alertsHeight + Math.max(transitionsHeight, presenceHeight) + financeHeight);
  const deadlines = tasks ? tasks.overview.registrations.length + upcoming.length : 0;
  const agendaHeight =
    (tasks || saturdayAttendance.length > 0
      ? 82 + (tasks?.saturday?.events.length ?? 0) * 40 + saturdayAttendance.length * 48
      : 0) +
    425 +
    forecasts.length * 20 +
    (tasks ? 99 + Math.min(deadlines, HOME_ROWS) * 79 + (deadlines > HOME_ROWS ? MORE_BUTTON : 0) : 0);
  const { columns, extra } = placeHomeCards([mainHeights[0], mainHeights[1], agendaHeight], homeCards);
  const rowsOf = (key: HomeCardKey) => HOME_ROWS + (extra[key] ?? 0);

  // as atrasadas há muito entram só nas linhas que sobram; as que não couberem ficam na contagem
  const starRows = rowsOf("stars");
  const shownCurrent = currentStars.slice(0, starRows);
  const homeStars = foldLateStars
    ? [...shownCurrent, ...lateStars.slice(0, Math.min(extra.stars ?? 0, starRows - shownCurrent.length))]
    : [...currentStars, ...lateStars].slice(0, associatesFull ? starRows : undefined);
  const hiddenStars = associates.stars.length - homeStars.length;
  const hiddenLateStars = foldLateStars ? lateStars.length - (homeStars.length - shownCurrent.length) : 0;

  const cards: Record<HomeCardKey, ReactNode> = {
    expiries: (
      <ListCard
        key="expiries"
        title="Vencimentos"
        titleId="expiries-title"
        count={expiryCount}
        href={`/associados/controle${hiddenControlQuery ? `?ocultar=${encodeURIComponent(hiddenControlQuery)}` : ""}`}
        linkLabel="Controle de dados"
      >
        <HomeList count={expiryCount} visible={rowsOf("expiries")}>
          {associates.expiries.map((e) => (
            <RegistrationExpiryRow
              key={`${e.associateId}-${e.itemId}`}
              expiry={e}
              today={today}
              canEditControl={member.can("controle:editar")}
              canLaunch={member.can("financeiro:lancar")}
              canCreateDebt={canCreateDebts(member)}
              canEffectuate={member.can("associados:inscrever")}
            >
              <span className="min-w-40 flex-1">
                <span className="block truncate">{upperCaseName(e.name)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {e.item} · <span className="num">{dateBR(e.validUntil)}</span>
                </span>
              </span>
              <Badge variant={e.days < 0 ? "destructive" : "caution"} className="shrink-0">
                {e.days < 0 ? `venceu ${relativeDay(e.days)}` : `vence ${relativeDay(e.days)}`}
              </Badge>
            </RegistrationExpiryRow>
          ))}
          {associates.agreements.map((e) => (
            <li key={`agreement-${e.associateId}`} className="border-t first:border-t-0">
              <Link
                href={`/associados/${e.associateId}`}
                className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted focus-visible:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{upperCaseName(e.name)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {e.item} · <span className="num">{dateBR(e.validUntil)}</span>
                  </span>
                </span>
                <Badge variant={e.days < 0 ? "destructive" : "caution"} className="shrink-0">
                  {e.days < 0 ? `venceu ${relativeDay(e.days)}` : `vence ${relativeDay(e.days)}`}
                </Badge>
              </Link>
            </li>
          ))}
        </HomeList>
      </ListCard>
    ),
    inventory: inventoryCard,
    enrollments: (
      <ListCard key="enrollments" title="Inscrições em andamento" titleId="enrollments-title" count={enrollmentCount}>
        <HomeList count={enrollmentCount} visible={rowsOf("enrollments")}>
          {openEnrollments.map((e) => {
            const pending = pendingOf(e, { branch: e.branch, birth_date: e.birthDate }, today);
            const due = [
              ...pending.filter((p) => p.due).map((p) => p.due!),
              ...(e.provisionalDueOn ? [e.provisionalDueOn] : []),
            ].sort()[0];
            return (
              <li key={e.id} className="border-t first:border-t-0">
                <Link
                  href={`/associados/inscricao/${e.id}`}
                  className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted focus-visible:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{upperCaseName(e.name)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {enrollmentFlowLabels[e.flow]} ·{" "}
                      {pending.length
                        ? `${pending.length} ${pending.length === 1 ? "item" : "itens"} sem marcar`
                        : "pronta para concluir"}
                    </span>
                  </span>
                  {due && (
                    <Badge variant={due < today ? "destructive" : "caution"} className="shrink-0 num">
                      até {dateBR(due).slice(0, 5)}
                    </Badge>
                  )}
                </Link>
              </li>
            );
          })}
          {openVolunteers.map((volunteer) => (
            <li key={`volunteer-${volunteer.id}`} className="border-t first:border-t-0">
              <VolunteerRow volunteer={volunteer} today={today} />
            </li>
          ))}
        </HomeList>
      </ListCard>
    ),
    stars: (
      <ListCard
        key="stars"
        title="Estrelas de atividade a entregar"
        titleId="stars-title"
        count={associates.stars.length}
        href={seesRecords ? "/associados/vida-escoteira?ver=entregar" : undefined}
        linkLabel="Vida escoteira"
      >
        <HomeList count={homeStars.length} visible={starRows} expandable={hiddenStars === 0}>
          {homeStars.map((s) => (
            <HomeAssociateAlertRow
              key={s.associateId}
              id={s.associateId}
              name={upperCaseName(s.name)}
              today={today}
              canRead={seesRecords}
              action={
                member.can("associados:editar-vida-escoteira") && s.star.dueOn <= today
                  ? { kind: "star", star: s.star }
                  : null
              }
            >
              <PersonLink
                href={seesRecords ? `/associados/${s.associateId}/vida-escoteira` : undefined}
                className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm"
              >
                <IconAward className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="min-w-40 flex-1">
                  <span className="block truncate">{upperCaseName(s.name)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {s.star.n}ª estrela{s.star.branch && ` · ${lifeBranchShort(s.star.branch)}`}
                  </span>
                </span>
                <Badge variant={s.star.dueOn <= today ? "caution" : "info"} className="shrink-0">
                  {s.star.dueOn <= today ? `desde ${dayMonth(s.star.dueOn)}` : `em ${dateBR(s.star.dueOn)}`}
                </Badge>
              </PersonLink>
            </HomeAssociateAlertRow>
          ))}
        </HomeList>
        {hiddenLateStars > 0 && (
          <Link
            href="/associados/vida-escoteira?ver=entregar"
            className="flex items-center gap-3 border-t px-4 py-2 text-sm first:border-t-0 hover:bg-muted focus-visible:bg-muted"
          >
            <Badge variant="caution" className="num">
              {hiddenLateStars}
            </Badge>
            {homeStars.length > currentStars.length && "outras "}
            {hiddenLateStars === 1 ? "atrasada" : "atrasadas"} há mais de {STAR_LATE_DAYS} dias
          </Link>
        )}
      </ListCard>
    ),
    dates: (
      <ListCard key="dates" title="Aniversários e promessas" titleId="dates-title">
        <HomeList count={associates.dates.length} visible={rowsOf("dates")}>
          {associates.dates.map((date) => (
            <li key={`${date.associateId}-${date.kind}`} className="border-t first:border-t-0">
              <PersonLink
                href={seesRecords ? `/associados/${date.associateId}` : undefined}
                className={cn(
                  "flex items-center gap-3 px-4 py-2 text-sm",
                  associatesFull && "hover:bg-muted",
                  date.days < 0 && "text-muted-foreground",
                )}
              >
                <DateTile iso={date.on} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{upperCaseName(date.name)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {date.kind === "aniversario" ? `faz ${yearsLabel(date)}` : yearsLabel(date)}
                  </span>
                </span>
                <span
                  className={cn("shrink-0 text-right num text-xs", date.days === 0 && "font-semibold text-primary")}
                >
                  {relativeDay(date.days)}
                </span>
              </PersonLink>
            </li>
          ))}
        </HomeList>
      </ListCard>
    ),
    // no celular e em tela média, os links ficam no rodapé
    links: (
      <ListCard key="links" title="Links úteis" titleId="links-card-title" className="max-xl:hidden">
        <ul className="m-0 grid flex-1 list-none p-0">
          {USEFUL_LINKS.map((link) => (
            <li key={link.href} className="border-t first:border-t-0">
              <a
                href={link.href}
                title={link.description}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-full items-center justify-between gap-3 px-4 py-2 text-sm hover:bg-muted focus-visible:bg-muted"
              >
                {link.label}
                <IconExternalLink className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="sr-only">(abre em outra aba)</span>
              </a>
            </li>
          ))}
        </ul>
      </ListCard>
    ),
  };
  const band = columns[0].length + columns[1].length > 0;

  // "Links úteis" só existe como cartão em tela larga: abaixo dela, a coluna que só tem ele some
  const bandColumns = [columns[0], columns[1]].filter((keys) => keys.some((key) => key !== "links")).length;

  // Em tela média, os cartões encaixados vão para baixo da agenda, na largura toda, ou para o lado dela, se ela for bem
  // mais comprida que o resto: o que deixar menos sobra.
  const cardHeight = (key: HomeCardKey) =>
    key === "links"
      ? 0
      : GAP + (homeCards.find((card) => card.key === key)?.height ?? 0) + (extra[key] ?? 0) * HOME_ROW;
  const stackHeight = (keys: HomeCardKey[]) => keys.reduce((sum, key) => sum + cardHeight(key), 0);
  const agendaExcess =
    agendaHeight + stackHeight(columns[2]) - (alertsHeight + transitionsHeight + presenceHeight + financeHeight);
  const bandHeight = Math.max(stackHeight(columns[0]), stackHeight(columns[1]));
  const bandCards = [...columns[0], ...columns[1]].filter((key) => key !== "links").length;
  // um cartão só não preenche a largura toda: fica ao lado da agenda
  const bandBeside =
    bandCards === 1 || (bandColumns > 0 && Math.abs(agendaExcess - bandHeight) < Math.abs(agendaExcess));
  const agendaEndsInTasks = !bandBeside && stackHeight(columns[2]) === 0;

  // Linhas ao lado da agenda: avisos, transição e frequência (lado a lado em tela grande), Financeiro e os cartões
  // encaixados; a última fica com a sobra. Com `split`, em tela grande são duas colunas independentes: a linha 3, a única
  // flexível, absorve a diferença de altura entre elas, e nenhum cartão espera o vizinho acabar.
  const rowTemplate = (count: number) => [...Array<string>(count - 1).fill("auto"), "1fr"].join(" ");
  const rows = 1 + Number(showTransitions) + Number(showPresence) + Number(finance) + Number(bandBeside);
  const rowsXl = split ? 4 : 1 + Number(showTransitions) + Number(finance) + Number(band);
  const gridRows = {
    "--rows": rows,
    "--rows-xl": rowsXl,
    "--template": rowTemplate(rows),
    "--template-xl": split ? "auto auto 1fr auto" : rowTemplate(rowsXl),
  } as CSSProperties;

  return (
    <div className="shell flex min-h-dvh flex-col overflow-clip">
      <GestaoHeader current="/" member={member} />
      <PageBody className="flex-1">
        {/* As telas ficam no Menu, e os cadastros, na tela de cada um: aqui, só o dia, os avisos e a busca. */}
        <PageHeader
          title={
            <>
              <span className="sr-only">Início: </span>
              <span className="block text-2xl first-letter:uppercase">{longDate(today)}</span>
            </>
          }
          tabs={
            <>
              {scopeChoice}
              <GlobalSearch
                // em tela grande, termina junto da coluna larga (a agenda, ao lado, tem 23rem e 1.25rem de vão)
                className="min-w-60 flex-1 max-sm:basis-full xl:mr-[24.25rem]"
                screens={menuScreens(moduleMenus(member, "/"), COMMON_SCREENS)}
              />
            </>
          }
        />

        {denied && (
          <Alert className="mb-5 px-3 py-2">
            <ClearParams names={["sem-acesso"]} />
            <IconLock aria-hidden />
            <AlertTitle>Você não tem acesso {denied.to}</AlertTitle>
            <AlertDescription>
              Por isso voltou ao Início. Se precisa dele, peça a um administrador do Gestão para liberar.
            </AlertDescription>
          </Alert>
        )}

        {/* O que fazer e, embaixo, os números dos módulos ; ao lado, na coluna estreita, o que vem aí. No código e no
            celular, a agenda vem antes dos números. */}
        <AlignBottoms
          className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem] lg:grid-rows-(--template) xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_23rem] xl:grid-rows-(--template-xl)"
          style={gridRows}
        >
          <div className="flex min-w-0 flex-col gap-5 xl:col-span-2">
            <ListCard
              title="Precisa de atenção"
              titleId="attention-title"
              empty={
                <span className="inline-flex items-center gap-1.5 text-success">
                  <IconCircleCheck className="size-4 shrink-0" aria-hidden />
                  {followUps > 0
                    ? "Nada mais pendente além das listas desta página."
                    : wholeGroup
                      ? "Nada pendente nos módulos."
                      : personalModules.length === 0 && !showControl && !showTasks
                        ? "Nenhum aviso disponível para suas áreas."
                        : "Nenhuma pendência para as suas áreas."}
                </span>
              }
            >
              {alertGroups.length > 0 && (
                <div className="@container px-2 pt-3 pb-1">
                  <div
                    className={cn(
                      "gap-x-4",
                      alertGroups.length > 1 && "@xl:columns-2",
                      alertGroups.length > 2 && "@min-[54rem]:columns-3",
                    )}
                  >
                    {alertGroups.map((group, index) => (
                      <div key={group.title} className="mb-4 break-inside-avoid">
                        <h3
                          id={`alerts-${index}`}
                          className="m-0 flex items-center gap-1.5 px-2 pb-1 text-sm font-semibold"
                        >
                          <AlertGroupIcon group={group.title} />
                          {group.title}
                        </h3>
                        <ul aria-labelledby={`alerts-${index}`} className="m-0 list-none p-0">
                          {group.alerts.map((alert) => (
                            <li key={alert.label}>
                              <AlertRow alert={alert} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </ListCard>
          </div>

          {showTransitions && (
            <ListCard
              title="Transição de ramo"
              titleId="transitions-title"
              count={transitionRows.length}
              className={cn("min-w-0", split ? "xl:col-start-1 xl:row-start-2" : "self-stretch")}
            >
              <HomeList count={transitionRows.length}>{transitionRows}</HomeList>
            </ListCard>
          )}

          <div className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-[1/span_var(--rows)] lg:self-stretch xl:col-start-3 xl:row-[1/span_var(--rows-xl)]">
            {(tasks || saturdayAttendance.length > 0) && (
              <SaturdayCard
                date={saturday}
                today={today}
                agenda={tasks?.saturday ?? null}
                attendance={saturdayAttendance}
              />
            )}
            <ListCard
              title="Próximas semanas"
              titleId="calendar-title"
              description={`${shortDate(calendar[0].date)} a ${shortDate(calendar[calendar.length - 1].date)}`}
            >
              <HomeCalendar days={calendar} today={today} />
              <FootLink href="/espacos">Reservar espaços</FootLink>
              <ForecastLink pending={forecasts} />
            </ListCard>
            {tasks && (
              <ListCard
                className={cn(agendaEndsInTasks && "lg:max-xl:shrink-0 lg:max-xl:grow-[999]")}
                title="Ações: próximos prazos"
                titleId="tasks-title"
                href="/acoes/mes"
                linkLabel="Acompanhamento"
                description={`${ALERT_SCOPE_LABELS[tasks.prefs.scope]} · próximos ${tasks.prefs.windowDays} dias${beyondWindow ? " e avisos antecipados" : ""}`}
                actions={<AlertPrefsButton prefs={{ ...tasks.prefs, scope: tasks.personalScope }} />}
              >
                {upcoming.length === 0 && tasks.overview.registrations.length === 0 ? (
                  <p className="m-0 px-4 py-3 text-sm text-muted-foreground">Nada nos próximos dias.</p>
                ) : (
                  <HomeList count={tasks.overview.registrations.length + upcoming.length}>
                    {tasks.overview.registrations.map(({ event, days }) => (
                      <li key={`r-${event.id}`} className="border-t first:border-t-0">
                        <Link
                          href={eventHref(event)}
                          className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted"
                        >
                          <DateTile iso={addDays(today, days)} />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2">Inscrições: {shortTitle(event)}</span>
                            <span className="block truncate text-xs text-muted-foreground">{event.organizerName}</span>
                          </span>
                          <Badge variant={days <= 3 ? "destructive" : "caution"} className="shrink-0">
                            fecham {relativeDay(days)}
                          </Badge>
                        </Link>
                      </li>
                    ))}
                    {upcoming.map(({ task, days }) => (
                      <li key={task.id} className="border-t first:border-t-0">
                        <Link
                          href={`/acoes/${task.id}`}
                          className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted"
                        >
                          <DateTile iso={addDays(today, days ?? 0)} />
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2">{task.title}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {TASK_KIND_LABELS[task.kind]} · {responsiblesLabel(task.responsibles)}
                            </span>
                          </span>
                          <Badge variant={(days ?? 0) <= 7 ? "caution" : "info"} className="shrink-0">
                            {relativeDay(days ?? 0)}
                          </Badge>
                        </Link>
                      </li>
                    ))}
                  </HomeList>
                )}
              </ListCard>
            )}
            {columns[2].map((key) => cards[key])}
            <BrandFill />
          </div>
          {showPresence && (
            <ListCard
              className={cn("min-w-0", split ? "xl:col-start-1 xl:row-start-2" : "self-stretch")}
              title="Frequência por seção"
              titleId="presence-title"
              href={youthAttendanceHref}
              linkLabel="Frequência"
              description="Presença nos 4 últimos sábados com chamada, comparada com os 4 anteriores"
            >
              <SectionPresence sections={attendance.presence} href={youthAttendanceHref} />
            </ListCard>
          )}

          {finance && (
            <div
              className={cn(
                "flex min-w-0 flex-col self-stretch [&>section]:flex-1",
                split ? "xl:col-start-2 xl:row-[2/span_2]" : "xl:col-span-2",
              )}
            >
              <ModuleCard module="financeiro" href="/financeiro" linkLabel="Resumo">
                {financeEmpty ? (
                  <FinanceFirstStep
                    hasAccounts={accounts.length > 0}
                    canWrite={member.can("financeiro:lancar")}
                    canConfigure={member.can("financeiro:configurar")}
                  />
                ) : (
                  <div className="@container flex flex-1 flex-col px-4 pt-3 pb-4">
                    <div className="grid flex-1 grid-rows-[auto_1fr] gap-x-8 gap-y-5 @2xl:grid-cols-[13rem_minmax(0,1fr)] @2xl:grid-rows-1">
                      <dl className="m-0 grid grid-cols-2 content-between items-end gap-x-4 gap-y-3 @2xl:grid-cols-1">
                        <Figure
                          label="Saldo nas contas hoje"
                          value={formatCents(inAccounts)}
                          negative={inAccounts < 0}
                          large
                        />
                        <Figure
                          label={`Resultado de ${year}`}
                          value={formatCents(income - expense)}
                          negative={income - expense < 0}
                        />
                        <Figure
                          label={`Receitas em ${year}`}
                          value={formatCents(income)}
                          swatch={<ChartSwatch series="income" />}
                        />
                        <Figure
                          label={`Despesas em ${year}`}
                          value={formatCents(expense)}
                          swatch={<ChartSwatch series="expense" />}
                        />
                        {openDebts.openCents > 0 && (
                          <Figure
                            label={`A receber de ${openDebts.debtors} ${openDebts.debtors === 1 ? "devedor" : "devedores"}`}
                            value={formatCents(openDebts.openCents)}
                            href="/financeiro/mensalidades/devedores"
                          />
                        )}
                      </dl>
                      {yearWithoutEntries ? (
                        <dl aria-label="Saldo por conta" className="m-0 self-start text-sm">
                          {accountsWithBalance.map((account) => (
                            <div key={account.id} className="flex justify-between gap-3 border-t py-1.5">
                              <dt className="min-w-0 truncate">{account.name}</dt>
                              <dd className={cn("m-0 shrink-0 num", (account.balanceCents ?? 0) < 0 && "text-expense")}>
                                {formatCents(account.balanceCents ?? 0)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <YearChart months={months} year={year} currentMonth={Number(today.slice(5, 7))} />
                      )}
                    </div>
                  </div>
                )}
              </ModuleCard>
            </div>
          )}

          {band && (
            <div
              className={cn(
                "grid min-w-0 gap-5 self-stretch",
                bandColumns > 1 && "md:grid-cols-2",
                bandColumns === 0 && "max-xl:hidden",
                !bandBeside && "lg:col-span-2",
                split ? "xl:contents" : "xl:col-span-2 xl:grid-cols-2",
              )}
            >
              {[columns[0], columns[1]].map((keys, index) => (
                <div
                  key={index}
                  className={cn(
                    "flex min-w-0 flex-col gap-5",
                    !keys.some((key) => key !== "links") && "max-xl:hidden",
                    // todos na mesma coluna: em tela média, lado a lado (sem as peças do fim da coluna)
                    bandColumns === 1 &&
                      bandCards > 1 &&
                      "md:max-xl:grid md:max-xl:grid-cols-2 md:max-xl:[&>:last-child]:hidden",
                    split && "self-stretch",
                    split && index === 0 && "xl:col-start-1 xl:row-[3/span_2]",
                    split &&
                      index === 1 &&
                      (finance ? "xl:col-start-2 xl:row-start-4" : "xl:col-start-2 xl:row-[2/span_3]"),
                  )}
                >
                  {keys.map((key) => cards[key])}
                  <BrandFill />
                </div>
              ))}
            </div>
          )}
        </AlignBottoms>

        {quiet.length > 0 && (
          <p className="m-0 flex items-start gap-1.5 px-1 text-xs text-muted-foreground">
            <IconCircleCheck className="size-4 shrink-0 text-success" aria-hidden />
            <span>
              Sem novidades: {quiet.map((item) => `${item.title.toLocaleLowerCase("pt-BR")} (${item.text})`).join("; ")}
              .
            </span>
          </p>
        )}
      </PageBody>
      {/* Rodapé no fim da página (ou da janela, se a página for curta). */}
      <footer
        aria-labelledby="links-title"
        className="mx-4 border-t pt-3 pb-4 lg:flex lg:items-center lg:gap-4 lg:py-3 xl:hidden"
      >
        <h2 id="links-title" className="m-0 shrink-0 px-1 text-xs font-semibold text-muted-foreground">
          Links úteis
        </h2>
        <ul className="m-0 mt-1 grid list-none grid-cols-2 gap-x-4 p-0 sm:flex sm:flex-wrap lg:mt-0">
          {USEFUL_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                title={link.description}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-1 py-1.5 text-sm hover:underline pointer-coarse:min-h-11"
              >
                {link.label}
                <IconExternalLink className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="sr-only">(abre em outra aba)</span>
              </a>
            </li>
          ))}
        </ul>
      </footer>
    </div>
  );
}

/**
 * Fim da coluna que ainda termina antes das outras: as peças da marca, no chão da página. Só aparece quando o espaço é
 * grande; a diferença pequena é do último cartão (`AlignBottoms`). A margem desfaz o vão da coluna quando não há sobra.
 */
const BrandFill = () => (
  <div className="[container-type:size] -mt-5 min-h-0 flex-1 max-lg:hidden">
    <div className="relative hidden h-full [@container(min-height:8rem)]:block">
      <BrandCorners className="h-24" />
    </div>
  </div>
);

/** Caminho no pé do calendário, em roxo. */
const FootLink = ({ href, children }: { href: string; children: string }) => (
  <Link
    href={href}
    className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-sm font-semibold text-primary hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset pointer-coarse:min-h-11"
  >
    {children}
    <IconArrowRight className="size-4 shrink-0" aria-hidden />
  </Link>
);

/** Previsão de presença, no pé do calendário: faixa roxa com o que falta responder; em dia, só o caminho. */
function ForecastLink({ pending }: { pending: PendingForecast[] }) {
  if (pending.length === 0) return <FootLink href="/presenca">Previsão de presença</FootLink>;
  const shown = pending.slice(0, FORECASTS_SHOWN);
  return (
    <Link
      href="/presenca?minha=1"
      className="group flex items-center justify-between gap-3 bg-primary px-4 py-3 text-sm text-primary-foreground focus-visible:ring-2 focus-visible:ring-primary-foreground focus-visible:outline-none focus-visible:ring-inset"
    >
      <span className="min-w-0">
        <span className="block text-base font-semibold group-hover:underline">Você vai?</span>
        <span className="mb-1 block">
          {pending.length === 1
            ? "1 atividade sem resposta na previsão"
            : `${pending.length} atividades sem resposta na previsão`}
        </span>
        {shown.map((session) => (
          <span key={session.id} className="block truncate text-xs">
            <span className="num font-semibold">{dayMonth(session.day)}</span> {session.label ?? "Atividade"}
          </span>
        ))}
        {pending.length > shown.length && <span className="block text-xs">e mais {pending.length - shown.length}</span>}
      </span>
      <IconArrowRight className="size-5 shrink-0" aria-hidden />
    </Link>
  );
}

function AlertGroupIcon({ group }: { group: Alert["group"] }) {
  const Icon = ALERT_ICONS[group];
  return <Icon className="size-4 shrink-0 text-primary" aria-hidden />;
}

/** Aviso: contagem, texto e, embaixo, o detalhe; sem `href` (quem não abre a tela) é só o texto. */
function AlertRow({ alert }: { alert: Alert }) {
  const className = "flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm pointer-coarse:py-2";
  const body = (
    <>
      <Badge variant={ALERT_TONES[alert.tone]} className="h-9 min-w-14 shrink-0 num text-lg font-semibold">
        {alert.count}
      </Badge>
      <span className="min-w-0 flex-1">
        <span className="block">{alert.label}</span>
        {alert.detail && <span className="block text-xs text-muted-foreground">{alert.detail}</span>}
      </span>
    </>
  );
  return alert.href ? (
    <Link href={alert.href} className={cn(className, "hover:bg-muted")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Linha de uma pessoa: link para o cadastro, ou só o texto para quem não vê o Associados. */
function PersonLink({ href, className, children }: { href?: string; className: string; children: ReactNode }) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

/** Cartão de um módulo: o mesmo cabeçalho das listas, com o link para a tela principal dele, e os números principais. */
function ModuleCard({
  module,
  href,
  linkLabel,
  children,
}: {
  module: Module;
  href: string;
  linkLabel: string;
  children: ReactNode;
}) {
  return (
    <ListCard title={MODULE_LABEL[module]} titleId={`${module}-card-title`} href={href} linkLabel={linkLabel}>
      {children}
    </ListCard>
  );
}

const INTEGER = new Intl.NumberFormat("pt-BR");

/** Número de um módulo; `swatch` liga o total à série do gráfico, `large` é o número principal do cartão. */
function Figure({
  label,
  value,
  negative = false,
  large = false,
  swatch,
  href,
}: {
  label: string;
  value: ReactNode;
  negative?: boolean;
  large?: boolean;
  swatch?: ReactNode;
  href?: string;
}) {
  // `dl` só aceita `div` em volta de dt/dd: o link fica no rótulo e cobre a célula inteira (after:inset-0).
  return (
    <div className={"relative grid content-start gap-0.5"}>
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {swatch}
        {href ? (
          <Link
            href={href}
            className="underline-offset-4 after:absolute after:-inset-1.5 after:rounded-lg hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className={cn("m-0 font-semibold", large ? "text-xl @md:text-3xl" : "text-xl", negative && "text-expense")}>
        {value}
      </dd>
    </div>
  );
}

/** Financeiro sem movimento: o que fazer primeiro (conta, depois lançamentos). */
function FinanceFirstStep({
  hasAccounts,
  canWrite,
  canConfigure,
}: {
  hasAccounts: boolean;
  canWrite: boolean;
  canConfigure: boolean;
}) {
  if (hasAccounts ? !canWrite : !canConfigure)
    return (
      <EmptyState
        className="my-auto py-6"
        title="Ainda não há lançamentos."
        description="Quando houver, o saldo e o resultado do ano aparecem aqui."
      />
    );
  return hasAccounts ? (
    <EmptyState
      className="my-auto py-6"
      title="Ainda não há lançamentos neste ano."
      description="Registre a primeira receita ou despesa; o saldo e o resultado aparecem aqui."
      action={
        <Link href="/financeiro/lancamentos/novo" className={buttonVariants()}>
          Novo lançamento
        </Link>
      }
    />
  ) : (
    <EmptyState
      className="my-auto py-6"
      title="Nenhuma conta cadastrada."
      description="Comece pelas contas do grupo (banco, caixa); depois os lançamentos entram nelas."
      action={
        <Link href="/financeiro/configuracoes/contas" className={buttonVariants()}>
          Cadastrar conta
        </Link>
      }
    />
  );
}
