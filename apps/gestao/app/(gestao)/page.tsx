import { ClearParams } from "@/components/shell/clear-params";
import { pendingForecasts, type PendingForecast } from "@/lib/server/associates/attendance-forecast";
import { myHomeAlertModules } from "@/lib/server/tasks/catalog";
import { HOME_ALERT_MODULE_LABELS as MODULE_LABEL, type HomeAlertModule } from "@/lib/tasks/home-alert-modules";
import { directorateLabels, hiddenParam } from "@/lib/associates/controls";
import { Link } from "@geas/ui/components/link";
import { upperCaseName } from "@geas/ui/lib/text";
import { EmptyState } from "@geas/ui/components/empty-state";
import type { ReactNode } from "react";
import {
  IconArrowRight,
  IconAward,
  IconExternalLink,
  IconCake,
  IconCircleCheck,
  IconLock,
  IconPlus,
  IconStar,
} from "@tabler/icons-react";
import { Alert, AlertDescription, AlertTitle } from "@geas/ui/components/alert";
import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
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
import { GestaoHeader } from "@/components/shell/gestao-header";
import { HomeList } from "@/components/shell/home-list";
import { GlobalSearch } from "@/components/shell/global-search";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { STATUS_MODULES, type StatusModule } from "@/components/shell/status-page";
import { ALL_DATES, currentYear } from "@/lib/finance/filters";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import { monthStart } from "@/lib/finance/receipts";
import * as receiptsData from "@/lib/server/finance/receipts";
import { dateBR, formatCents } from "@/lib/format";
import { EXPIRY_WARNING_DAYS } from "@/lib/inventory/vocabulary";
import { DATES_AFTER_DAYS, relativeDay, VALIDITY_WARNING_DAYS } from "@/lib/associates/alerts";
import { ageYearsMonthsLabel, nextBranch } from "@/lib/associates/model";
import { lifeBranchShort } from "@/lib/associates/scout-life";
import { overview as associatesOverview, sectionOverview } from "@/lib/server/associates/home";
import { alerts as trainingAlerts } from "@/lib/server/associates/training";
import { REVIEW_HREF } from "@/lib/quick";
import { USEFUL_LINKS } from "@/lib/useful-links";
import { catalog as associateCatalog } from "@/lib/server/associates/sections";
import { countToReview as associatesToReview } from "@/lib/server/associates/associates";
import { countToReview as entriesToReview } from "@/lib/server/finance/entries";
import * as financeHome from "@/lib/server/finance/home";
import { overview as inventoryOverview } from "@/lib/server/inventory/overview";
import { pageSession } from "@/lib/server/session";
import { open as openEnrollmentList } from "@/lib/server/associates/enrollment";
import { enrollmentFlowLabels, pendingOf } from "@/lib/associates/enrollment";
import { overview as tasksOverview } from "@/lib/server/tasks/home";
import { AlertPrefsButton } from "@/components/tasks/alert-prefs";
import { ALERT_SCOPE_LABELS, TASK_KIND_LABELS } from "@/lib/tasks/model";
import { responsiblesLabel, shortTitle } from "@/lib/tasks/labels";

type Module = Exclude<HomeAlertModule, "educativos"> | "acoes";
/** Assunto do aviso: os grupos de "Precisa de atenção", nesta ordem. */
const ALERT_GROUPS = ["Frequência", "Cadastro e formação", "Financeiro", "Inventário", "Ações"] as const;
/** `urgent` = prazo vencido; `todo` = a fazer; `backlog` = volume que se resolve aos poucos. */
const ALERT_TONES = { urgent: "destructive", todo: "caution", backlog: "muted" } as const;
type Alert = {
  group: (typeof ALERT_GROUPS)[number];
  tone: keyof typeof ALERT_TONES;
  count: number;
  label: string;
  detail?: string;
  href?: string;
};
const TRANSITION_BADGE = { critico: "destructive", aviso: "caution", iniciada: "info" } as const;
const HOME_STARS_LIMIT = 5;
const FORECASTS_SHOWN = 3;
const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Início geral, em quatro faixas na ordem de leitura: o que precisa de atenção (avisos por assunto) ao lado da agenda
 * (previsão, prazos das Ações, aniversários); quem acompanhar (registros, inscrições, estrelas, transições); os números
 * dos módulos; e os links úteis. Cada fato aparece uma vez: o que tem lista própria na página não vira aviso.
 */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ avisos?: string; "sem-acesso"?: string }>;
}) {
  const { avisos, "sem-acesso": deniedParam } = await searchParams;
  // veio de um módulo que o papel não abre (requireModule): explica em vez de só trocar de tela
  const denied = deniedParam && deniedParam in STATUS_MODULES ? STATUS_MODULES[deniedParam as StatusModule] : null;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const year = currentYear();
  const today = todayInSaoPaulo();

  const wholeGroup = avisos === "grupo";
  const personalModules = !wholeGroup && member.associateId ? await myHomeAlertModules(db, groupId) : [];
  const includesModule = (module: HomeAlertModule) => wholeGroup || personalModules.includes(module);
  const finance = member.finance.canRead && includesModule("financeiro");
  const showInventory = member.inventory.canRead && includesModule("inventario");
  const showTasks = member.tasks.canRead;
  const showAssociateReview = includesModule("associados");
  const showEducationalAlerts = includesModule("educativos");
  const associatesFull = member.associates.canRead;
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
  ] = await Promise.all([
    finance ? financeHome.yearMonths(db, groupId, year) : Promise.resolve([]),
    finance ? financeHome.pendingDocuments(db, groupId) : Promise.resolve(0),
    finance ? financeHome.accountBalances(db, groupId, today) : Promise.resolve([]),
    finance ? financeHome.overdueFees(db, groupId, year) : Promise.resolve([]),
    finance && member.finance.canReview ? financeHome.openStatementLines(db, groupId) : Promise.resolve(0),
    showInventory ? inventoryOverview(db, groupId, today, member.inventory.canReview) : null,
    associatesFull
      ? associatesOverview(db, groupId, today, { associateId: member.associateId, wholeGroup })
      : sectionOverview(db, groupId, today),
    finance && member.finance.canReview ? entriesToReview(db, groupId) : Promise.resolve(0),
    showAssociateReview && member.associates.canReview ? associatesToReview(db, groupId) : Promise.resolve(0),
    showTasks ? tasksOverview(member) : null,
    // ao fechar o mês, doação sem recibo vira pendência (o mês corrente só aparece na tela de recibos)
    finance && member.finance.canReview
      ? receiptsData.pendingBefore(db, groupId, monthStart(today))
      : Promise.resolve(0),
  ]);
  // Frequência: a DME (área "educativos" nos avisos) vê todas as seções, os adultos e dá OK nas faltas; o escotista,
  // só as próprias seções (com ou sem acesso ao Associados).
  const attendanceDme = associatesFull && showEducationalAlerts;
  const attendanceSections = associatesFull && !attendanceDme ? associates.sections.map((section) => section.id) : [];
  const attendance = attendanceDme
    ? await attendanceAlerts(db, groupId, today, { sectionIds: null, adults: true })
    : attendanceSections.length
      ? await attendanceAlerts(db, groupId, today, { sectionIds: new Set(attendanceSections), adults: false })
      : !associatesFull && member.associateId
        ? await sectionAttendanceAlerts(db, groupId, today)
        : NO_ATTENDANCE_ALERTS;
  // Plano de formação: pendências da DME, para quem as resolve (Editor)
  const training =
    attendanceDme && member.associates.canReview
      ? await trainingAlerts(db, groupId, today)
      : { withoutAdvisor: 0, late: 0, toReview: 0 };
  // a grade (com o OK das faltas) é do Associados; o chefe sem acesso só vê a contagem
  const youthAttendanceHref = associatesFull ? "/associados/frequencia/jovens" : undefined;
  const income = months.reduce((sum, m) => sum + m.income, 0);
  const expense = months.reduce((sum, m) => sum + m.expense, 0);
  const inAccounts = accounts.reduce((sum, a) => sum + (a.balanceCents ?? 0), 0);
  // Nada no ano e nenhum saldo: em vez de quatro R$ 0,00, o primeiro passo.
  const financeEmpty = accounts.length === 0 || (income === 0 && expense === 0 && inAccounts === 0);

  const plural = (count: number, one: string, many: string) => `${count === 1 ? one : many}`;
  const hasPersonalControl = associates.controlDirectorates.length > 0;
  const showControl = associatesFull && (wholeGroup || hasPersonalControl);
  const showRegistration =
    associatesFull &&
    (wholeGroup || associates.controlDirectorates.includes("administrativa") || associates.expiries.length > 0);
  const showDates = associatesFull || associates.dates.length > 0;
  // POP 01: inscrições e efetivações em andamento, com o que falta e o prazo mais perto
  const openEnrollments = associatesFull ? await openEnrollmentList(db, groupId) : [];
  const homeStars = associatesFull ? associates.stars.slice(0, HOME_STARS_LIMIT) : associates.stars;
  const hiddenStars = associates.stars.length - homeStars.length;
  const passageCatalog =
    showEducationalAlerts && member.associates.canWrite && associates.transitions.length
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
        canRead={associatesFull}
        action={
          passageCatalog && next ? { kind: "passage", branch: transition.branch, next, catalog: passageCatalog } : null
        }
      >
        <PersonLink
          href={associatesFull ? `/associados/${transition.associateId}` : undefined}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm"
        >
          <span className="min-w-40 flex-1">
            <span className="block truncate">{upperCaseName(transition.name)}</span>
            <span className="block text-xs text-muted-foreground">
              {transition.label} · <span className="num">{ageYearsMonthsLabel(transition.age)}</span>
            </span>
          </span>
          <Badge variant={TRANSITION_BADGE[transition.level]} className="shrink-0" title={transition.text}>
            {transition.level === "critico"
              ? "passagem atrasada"
              : transition.level === "iniciada"
                ? "em transição"
                : `passar até ${dateBR(transition.dueOn)}`}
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
  const scopeTabs = (
    <SectionTabs
      label="Escopo dos avisos"
      tabs={[
        { href: "/", label: "Meus avisos", active: !wholeGroup },
        { href: "/?avisos=grupo", label: "Grupo todo", active: wholeGroup },
      ]}
    />
  );
  const scopeNote =
    associates.sectionOnly && associates.sections.length > 0
      ? ` (${associates.sections.map((s) => s.name).join(", ")})`
      : "";
  const forecasts = member.associateId ? await pendingForecasts(db, groupId, member.associateId, today) : [];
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
        href: "/financeiro/recibos#sem-recibo",
      },
      {
        group: "Financeiro",
        tone: "urgent",
        count: overdue.length,
        label: plural(overdue.length, "associado com mensalidade atrasada", "associados com mensalidade atrasada"),
        href: "/financeiro/mensalidades/controle?atrasados=1",
      },
      {
        group: "Financeiro",
        tone: "todo",
        count: openLines,
        label: plural(openLines, "linha do extrato a conciliar", "linhas do extrato a conciliar"),
        href: "/financeiro/extrato/conciliar",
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
        label: plural(unmarkedSaturdays, "sábado sem marca", "sábados sem marca"),
        detail: attendance.sections.map((pending) => `${pending.section.name} ${pending.days.length}`).join(" · "),
        href: youthAttendanceHref,
      },
      {
        group: "Frequência",
        tone: "todo",
        count: attendance.adults.length,
        label: plural(attendance.adults.length, "lançamento de adultos sem marca", "lançamentos de adultos sem marca"),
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
      ...(tasks
        ? ([
            {
              group: "Ações",
              tone: "urgent",
              count: tasks.overview.late.length,
              label: plural(tasks.overview.late.length, "ação atrasada", "ações atrasadas"),
              href: "/acoes/lista?situacao=atrasada",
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
  const alertGroups = ALERT_GROUPS.map((title) => ({
    title,
    alerts: alerts
      .filter((alert) => alert.group === title)
      .sort((a, b) => toneOrder.indexOf(a.tone) - toneOrder.indexOf(b.tone)),
  })).filter((group) => group.alerts.length > 0);

  // Listas vazias viram uma linha só, em vez de uma caixa vazia cada.
  const quiet = [
    ...(showRegistration && associates.expiries.length === 0
      ? [{ title: "Vencimentos de registro", text: `nada vence nos próximos ${VALIDITY_WARNING_DAYS} dias` }]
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
  const hasAgenda = tasks !== null || (showDates && associates.dates.length > 0);
  const followUps = [
    showRegistration && associates.expiries.length > 0,
    openEnrollments.length > 0,
    showEducationalAlerts && associates.stars.length > 0,
    showEducationalAlerts && transitionRows.length > 0,
  ].filter(Boolean).length;

  // Busca geral: cada lado só para quem vê o módulo.
  const searchScope = { materials: member.inventory.canRead, associates: member.associates.canRead };
  const searchLabel =
    searchScope.materials && searchScope.associates
      ? "Buscar material ou associado"
      : searchScope.materials
        ? "Buscar material"
        : searchScope.associates
          ? "Buscar associado"
          : null;

  // atalhos de cadastro, conforme as permissões, todos secundários (o Registro rápido fica no cabeçalho)
  const shortcuts = [
    member.finance.canWrite && { href: "/financeiro/lancamentos/novo", label: "Novo lançamento", short: "Lançamento" },
    member.inventory.canWrite && { href: "/inventario/materiais/novo", label: "Novo material", short: "Material" },
    member.associates.canWrite && { href: "/associados/novo", label: "Novo associado", short: "Associado" },
  ].filter((shortcut) => shortcut !== false);

  return (
    <div className="shell flex min-h-dvh flex-col overflow-clip">
      <GestaoHeader current="/" member={member} />
      <PageBody className="flex-1 lg:[&_:is(a,button)]:scroll-mb-16">
        {/* Busca geral (materiais e associados, menu suspenso) à esquerda; atalhos de cadastro (`shortcuts`) à direita ou,
          em tela menor, numa linha própria. */}
        <PageHeader
          title="Início"
          hideTitle
          tabs={
            <>
              {scopeTabs}
              {searchLabel && <GlobalSearch label={searchLabel} className="min-w-60 flex-1 sm:max-w-xl" />}
              {shortcuts.length > 0 && (
                // Até 1024px, linha própria com colunas iguais (no celular, ícone em cima e nome curto); depois, à direita
                <nav
                  aria-label="Cadastrar"
                  className="grid w-full auto-cols-fr grid-flow-col gap-2 lg:ml-auto lg:flex lg:w-auto"
                >
                  {shortcuts.map((shortcut) => (
                    <Link
                      key={shortcut.href}
                      href={shortcut.href}
                      aria-label={shortcut.label}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "lg" }),
                        "max-sm:h-auto max-sm:flex-col max-sm:gap-1 max-sm:rounded-xl max-sm:px-1.5 max-sm:py-2.5 max-sm:pointer-coarse:h-auto",
                      )}
                    >
                      <IconPlus data-icon="inline-start" className="max-sm:size-5" />
                      <span className="sm:hidden">{shortcut.short}</span>
                      <span className="max-sm:hidden">{shortcut.label}</span>
                    </Link>
                  ))}
                </nav>
              )}
            </>
          }
        />

        {denied && (
          <Alert className="mb-5 px-3 py-2">
            <ClearParams names={["sem-acesso"]} />
            <IconLock aria-hidden />
            <AlertTitle>Você não tem acesso {denied.to}</AlertTitle>
            <AlertDescription>
              Por isso voltou ao Início. Se precisa dele, peça a um administrador {denied.of} para liberar o seu e-mail
              em Usuários.
            </AlertDescription>
          </Alert>
        )}

        {/* Faixa 1: o que fazer (dois terços) e o que vem aí (um terço); no celular, nesta ordem. */}
        <div className={cn("grid gap-5", hasAgenda && "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]")}>
          <div className="flex min-w-0 flex-col gap-5">
            {/* tarefa da própria pessoa: com algo a responder, vem antes de tudo */}
            {forecasts.length > 0 && <ForecastCard pending={forecasts} />}
            <ListCard
              className="flex-1"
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
                      <div key={group.title} className="mb-3 break-inside-avoid">
                        <h3
                          id={`alerts-${index}`}
                          className="m-0 px-2 pb-1 text-xs font-semibold text-muted-foreground"
                        >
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
            {forecasts.length === 0 && <ForecastCard pending={forecasts} />}
          </div>

          {hasAgenda && (
            <div className="flex min-w-0 flex-col gap-5 [&>*:last-child]:flex-1">
              {tasks && (
                <ListCard
                  title="Ações: próximos prazos"
                  titleId="tasks-title"
                  href="/acoes/mes"
                  linkLabel="Acompanhar mês"
                  description={`${ALERT_SCOPE_LABELS[tasks.prefs.scope]} · próximos ${tasks.prefs.windowDays} dias`}
                  actions={<AlertPrefsButton prefs={tasks.prefs} />}
                >
                  {upcoming.length === 0 && tasks.overview.registrations.length === 0 ? (
                    <p className="m-0 px-4 py-3 text-sm text-muted-foreground">Nada nos próximos dias.</p>
                  ) : (
                    <HomeList count={tasks.overview.registrations.length + upcoming.length}>
                      {tasks.overview.registrations.map(({ event, days }) => (
                        <li key={`r-${event.id}`} className="border-t first:border-t-0">
                          <Link
                            href="/acoes/eventos"
                            className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted"
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">Inscrições: {shortTitle(event)}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {event.organizerName}
                              </span>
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
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">{task.title}</span>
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
              {showDates && associates.dates.length > 0 && (
                <ListCard
                  title="Aniversários e promessas"
                  titleId="dates-title"
                  href={associatesFull ? "/associados" : undefined}
                  linkLabel="Associados"
                >
                  <HomeList count={associates.dates.length}>
                    {associates.dates.map((date) => (
                      <li key={`${date.associateId}-${date.kind}`} className="border-t first:border-t-0">
                        <PersonLink
                          href={associatesFull ? `/associados/${date.associateId}` : undefined}
                          className={cn(
                            "flex items-center gap-3 px-4 py-2 text-sm",
                            associatesFull && "hover:bg-muted",
                            date.days < 0 && "text-muted-foreground",
                          )}
                        >
                          {date.kind === "aniversario" ? (
                            <IconCake className="size-4 shrink-0 text-primary" aria-hidden />
                          ) : (
                            <IconStar className="size-4 shrink-0 text-primary" aria-hidden />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">{upperCaseName(date.name)}</span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {date.kind === "aniversario"
                                ? `${date.years} anos`
                                : `${date.years} ${date.years === 1 ? "ano" : "anos"} de promessa`}
                            </span>
                          </span>
                          <span
                            className={cn(
                              "shrink-0 text-right num text-xs",
                              date.days === 0 && "font-semibold text-primary",
                            )}
                          >
                            <span className="block">{dayMonth(date.on)}</span>
                            <span className="block">{relativeDay(date.days)}</span>
                          </span>
                        </PersonLink>
                      </li>
                    ))}
                  </HomeList>
                </ListCard>
              )}
            </div>
          )}
        </div>

        {/* Faixa 2: pessoas a acompanhar, lado a lado. */}
        {followUps > 0 && (
          <div className={cn("mt-3 grid gap-5", FOLLOW_UP_GRID[followUps])}>
            {showRegistration && associates.expiries.length > 0 && (
              <ListCard
                title="Vencimentos de registro"
                titleId="expiries-title"
                count={associates.expiries.length}
                href={`/associados/controle${hiddenControlQuery ? `?ocultar=${encodeURIComponent(hiddenControlQuery)}` : ""}`}
                linkLabel="Controle"
              >
                <HomeList count={associates.expiries.length}>
                  {associates.expiries.map((e) => (
                    <RegistrationExpiryRow
                      key={`${e.associateId}-${e.itemId}`}
                      expiry={e}
                      today={today}
                      canEditControl={member.associates.canWrite}
                      canLaunch={member.finance.canWrite}
                      canCreateDebt={member.finance.canReview}
                      canEffectuate={member.associates.canWrite}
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
                </HomeList>
              </ListCard>
            )}
            {openEnrollments.length > 0 && (
              <ListCard title="Inscrições em andamento" titleId="enrollments-title" count={openEnrollments.length}>
                <HomeList count={openEnrollments.length}>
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
                </HomeList>
              </ListCard>
            )}
            {showEducationalAlerts && associates.stars.length > 0 && (
              <ListCard
                title="Estrelas de atividade a entregar"
                titleId="stars-title"
                count={associates.stars.length}
                href={associatesFull ? "/associados/vida-escoteira?ver=entregar" : undefined}
                linkLabel={hiddenStars > 0 ? "Ver todas" : "Vida escoteira"}
              >
                <HomeList count={homeStars.length} expandable={hiddenStars === 0}>
                  {homeStars.map((s) => (
                    <HomeAssociateAlertRow
                      key={s.associateId}
                      id={s.associateId}
                      name={upperCaseName(s.name)}
                      today={today}
                      canRead={associatesFull}
                      action={
                        member.associates.canReview && s.star.dueOn <= today ? { kind: "star", star: s.star } : null
                      }
                    >
                      <PersonLink
                        href={associatesFull ? `/associados/${s.associateId}/vida-escoteira` : undefined}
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
                          {s.star.dueOn <= today
                            ? `a entregar desde ${dayMonth(s.star.dueOn)}`
                            : `em ${dateBR(s.star.dueOn)}`}
                        </Badge>
                      </PersonLink>
                    </HomeAssociateAlertRow>
                  ))}
                </HomeList>
              </ListCard>
            )}
            {showEducationalAlerts && transitionRows.length > 0 && (
              <ListCard
                title="Transição de ramo"
                titleId="transitions-title"
                count={transitionRows.length}
                href={associatesFull ? "/associados" : undefined}
                linkLabel="Associados"
              >
                <HomeList count={transitionRows.length}>{transitionRows}</HomeList>
              </ListCard>
            )}
          </div>
        )}

        {quiet.length > 0 && (
          <p className="m-0 mt-3 flex items-start gap-1.5 px-1 text-xs text-muted-foreground">
            <IconCircleCheck className="size-4 shrink-0 text-success" aria-hidden />
            <span>
              Sem novidades: {quiet.map((item) => `${item.title.toLocaleLowerCase("pt-BR")} (${item.text})`).join("; ")}
              .
            </span>
          </p>
        )}

        {/* Faixa 3: números dos módulos, para consulta. */}
        {(finance || inventory) && (
          <div className={cn("mt-3 grid items-start gap-5", finance && inventory && "lg:grid-cols-2")}>
            {finance && (
              <ModuleCard module="financeiro" href="/financeiro" linkLabel="Resumo">
                {financeEmpty ? (
                  <FinanceFirstStep hasAccounts={accounts.length > 0} canWrite={member.finance.canWrite} />
                ) : (
                  <Figures>
                    <Figure
                      label="Saldo nas contas hoje"
                      value={formatCents(inAccounts)}
                      tone={inAccounts < 0 ? "destructive" : "neutral"}
                    />
                    <Figure
                      label={`Resultado de ${year}`}
                      value={formatCents(income - expense)}
                      tone={income - expense < 0 ? "destructive" : "neutral"}
                    />
                    <Figure label={`Receitas em ${year}`} value={formatCents(income)} tone="success" />
                    <Figure label={`Despesas em ${year}`} value={formatCents(expense)} tone="destructive" />
                  </Figures>
                )}
              </ModuleCard>
            )}
            {inventory && (
              <ModuleCard module="inventario" href="/inventario/materiais" linkLabel="Materiais">
                {inventory.materials === 0 ? (
                  <EmptyState
                    className="py-6"
                    title="Nenhum material cadastrado ainda."
                    description={
                      member.inventory.canWrite
                        ? "Cadastre o primeiro material em Novo material, ou carregue a planilha do inventário."
                        : "Quando os materiais forem cadastrados, o resumo aparece aqui."
                    }
                    action={
                      member.inventory.canWrite && (
                        <>
                          {member.inventory.canReview && (
                            <Link href="/importar" className={buttonVariants({ variant: "outline" })}>
                              Importar planilha
                            </Link>
                          )}
                        </>
                      )
                    }
                  />
                ) : (
                  <Figures>
                    <Figure label="Materiais" value={inventory.materials} href="/inventario/materiais" />
                    <Figure label="Valor estimado" value={formatCents(inventory.estimatedValueCents)} />
                    <Figure
                      label="Abaixo do mínimo"
                      value={inventory.belowMinimum}
                      tone={inventory.belowMinimum > 0 ? "warning" : "neutral"}
                      href={inventory.belowMinimum > 0 ? "/inventario/materiais?alerta=1" : undefined}
                    />
                    <Figure
                      label="Lotes vencidos"
                      value={inventory.expired}
                      tone={inventory.expired > 0 ? "destructive" : "neutral"}
                      href={inventory.expired > 0 ? "/inventario/materiais?validade=vencido" : undefined}
                    />
                  </Figures>
                )}
              </ModuleCard>
            )}
          </div>
        )}
      </PageBody>
      {/* Rodapé: no computador, uma linha sempre à vista no fim da janela, sobre o conteúdo; em tela menor, depois do conteúdo
          (ou no fim da janela, se a página for curta). */}
      <footer
        aria-labelledby="links-title"
        className="mx-4 border-t pt-3 pb-4 lg:sticky lg:bottom-0 lg:z-20 lg:mx-0 lg:flex lg:items-center lg:gap-4 lg:bg-background lg:px-4 lg:py-1.5"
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

/** Colunas da faixa "quem acompanhar", conforme quantas listas ela tem, sem deixar um cartão sozinho na linha. */
const FOLLOW_UP_GRID: Record<number, string> = {
  1: "",
  2: "md:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "md:grid-cols-2 2xl:grid-cols-4",
};

/** Previsão de presença: com atividades a responder, cartão cheio na cor de ação; sem nenhuma, só o caminho. */
function ForecastCard({ pending }: { pending: PendingForecast[] }) {
  if (pending.length === 0)
    return (
      <Link href="/presenca" className="block surface px-4 py-2.5 text-sm hover:bg-muted">
        <span className="block font-semibold">Previsão de presença</span>
        <span className="block text-xs text-muted-foreground">Responda se vai a cada atividade do grupo.</span>
      </Link>
    );
  const shown = pending.slice(0, FORECASTS_SHOWN);
  return (
    <Link
      href="/presenca?minha=1"
      className="group flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-primary px-4 py-3 text-sm text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
    >
      <span className="min-w-56 flex-1">
        <span className="block text-base font-semibold">Você vai?</span>
        <span className="block">
          {pending.length === 1
            ? "1 atividade sem resposta na previsão de presença"
            : `${pending.length} atividades sem resposta na previsão de presença`}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5">
          {shown.map((session) => (
            <span key={session.id}>
              <span className="num font-semibold">{dayMonth(session.day)}</span> {session.label ?? "Atividade"}
            </span>
          ))}
          {pending.length > shown.length && <span>e mais {pending.length - shown.length}</span>}
        </span>
      </span>
      <span className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-card px-4 font-semibold text-primary group-hover:underline max-sm:w-full max-sm:justify-center pointer-coarse:min-h-11">
        Responder
        <IconArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}

/** Aviso: contagem, texto e, embaixo, o detalhe; sem `href` (quem não abre a tela) é só o texto. */
function AlertRow({ alert }: { alert: Alert }) {
  const className = "flex items-start gap-3 rounded-md px-2 py-1.5 text-sm pointer-coarse:py-2.5";
  const body = (
    <>
      <Badge variant={ALERT_TONES[alert.tone]} className="min-w-11 shrink-0 num font-bold">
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

const FIGURE_TONES = {
  neutral: "text-foreground",
  success: "text-success",
  destructive: "text-destructive",
  warning: "text-caution",
} as const;

/** Números de um módulo: uma linha de quatro ou, em cartão estreito, 2 × 2, separados por linhas finas. */
function Figures({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <dl className="m-0 grid grid-cols-2 gap-px bg-border @xl:grid-cols-4">{children}</dl>
    </div>
  );
}

function Figure({
  label,
  value,
  tone = "neutral",
  href,
}: {
  label: string;
  value: ReactNode;
  tone?: keyof typeof FIGURE_TONES;
  href?: string;
}) {
  // `dl` só aceita `div` em volta de dt/dd: o link fica no rótulo e cobre a célula inteira (after:inset-0).
  return (
    <div className={cn("relative grid content-start gap-0.5 bg-card px-4 py-2.5", href && "hover:bg-muted")}>
      <dt className="text-xs text-muted-foreground">
        {href ? (
          <Link
            href={href}
            className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          >
            {label}
          </Link>
        ) : (
          label
        )}
      </dt>
      <dd className={cn("m-0 num text-lg font-bold", FIGURE_TONES[tone])}>{value}</dd>
    </div>
  );
}

/** Financeiro sem movimento: o que fazer primeiro (conta, depois lançamentos). */
function FinanceFirstStep({ hasAccounts, canWrite }: { hasAccounts: boolean; canWrite: boolean }) {
  if (!canWrite)
    return (
      <EmptyState
        className="py-6"
        title="Ainda não há lançamentos."
        description="Quando houver, o saldo e o resultado do ano aparecem aqui."
      />
    );
  return hasAccounts ? (
    <EmptyState
      className="py-6"
      title="Ainda não há lançamentos neste ano."
      description="Registre a primeira receita ou despesa em Novo lançamento; o saldo e o resultado aparecem aqui."
    />
  ) : (
    <EmptyState
      className="py-6"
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
