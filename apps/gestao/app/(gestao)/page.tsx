import { ClearParams } from "@/components/shell/clear-params";
import { pendingForecasts } from "@/lib/server/associates/attendance-forecast";
import { myHomeAlertModules } from "@/lib/server/tasks/catalog";
import { HOME_ALERT_MODULE_LABELS as MODULE_LABEL, type HomeAlertModule } from "@/lib/tasks/home-alert-modules";
import { directorateLabels, hiddenParam } from "@/lib/associates/controls";
import { Link } from "@geas/ui/components/link";
import { upperCaseName } from "@geas/ui/lib/text";
import { EmptyState } from "@geas/ui/components/empty-state";
import type { ReactNode } from "react";
import {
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
type Alert = { module: Module; count: number; label: string; href: string };
const TRANSITION_BADGE = { critico: "destructive", aviso: "caution", iniciada: "info" } as const;
const HOME_ALERT_LIMIT = 5;
const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/**
 * Início geral: o que precisa de atenção nos módulos (só o que tem algo a fazer), os vencimentos de registro, as datas e
 * transições dos associados e um cartão por módulo com os números principais. Os detalhes ficam no Resumo de cada módulo (/financeiro, /inventario).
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
  const homeHref = wholeGroup ? "/?avisos=grupo" : "/";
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
  const youthAttendanceHref = associatesFull ? "/associados/frequencia/jovens" : `${homeHref}#attention-title`;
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
  const lateTransitions = showEducationalAlerts
    ? associates.transitions.filter((t) => t.level === "critico").length
    : 0;
  const expired = associates.expiries.filter((e) => e.days < 0).length;
  const expiring = associates.expiries.length - expired;
  const homeStars = associatesFull ? associates.stars.slice(0, HOME_ALERT_LIMIT) : associates.stars;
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
          className="block min-w-0 flex-1 px-4 py-2 text-sm"
        >
          <span className="block truncate">{upperCaseName(transition.name)}</span>
          <span className="block text-xs text-muted-foreground">
            {transition.label} · <span className="num">{ageYearsMonthsLabel(transition.age)}</span>
          </span>
          <Badge
            variant={TRANSITION_BADGE[transition.level]}
            className="mt-1 h-auto max-w-full text-left whitespace-normal"
            title={`Até ${dateBR(transition.criticalOn)}`}
          >
            {transition.text}
          </Badge>
        </PersonLink>
      </HomeAssociateAlertRow>
    );
  });
  const starsLate = showEducationalAlerts ? associates.stars.filter((s) => s.star.dueOn <= today).length : 0;
  const controlScope =
    associates.hiddenControlDirectorates.length > 0
      ? ` · ${associates.controlDirectorates.map((directorate) => directorateLabels[directorate]).join(", ")}`
      : "";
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
  const forecastPending = member.associateId ? await pendingForecasts(db, groupId, member.associateId, today) : 0;
  const alerts: Alert[] = (
    [
      {
        module: "associados",
        count: forecastPending,
        label: plural(forecastPending, "atividade sem sua previsão", "atividades sem sua previsão"),
        href: "/presenca?minha=1",
      },
      {
        module: "financeiro",
        count: entriesReview,
        label: plural(entriesReview, "lançamento para revisar", "lançamentos para revisar"),
        href: REVIEW_HREF.financeiro,
      },
      {
        module: "financeiro",
        count: pendingDocs,
        label: plural(pendingDocs, "lançamento sem documento na pasta", "lançamentos sem documento na pasta"),
        href: `/financeiro/lancamentos/movimentacoes?pasta=pendente&de=${ALL_DATES}`,
      },
      {
        module: "financeiro",
        count: donationsWithoutReceipt,
        label: plural(
          donationsWithoutReceipt,
          "doação de mês fechado sem recibo",
          "doações de meses fechados sem recibo",
        ),
        href: "/financeiro/recibos#sem-recibo",
      },
      {
        module: "financeiro",
        count: overdue.length,
        label: plural(overdue.length, "associado com mensalidade atrasada", "associados com mensalidade atrasada"),
        href: "/financeiro/mensalidades/controle?atrasados=1",
      },
      {
        module: "financeiro",
        count: openLines,
        label: plural(openLines, "linha do extrato a conciliar", "linhas do extrato a conciliar"),
        href: "/financeiro/extrato/conciliar",
      },
      {
        module: "inventario",
        count: inventory?.pendingReview ?? 0,
        label: plural(inventory?.pendingReview ?? 0, "movimentação para revisar", "movimentações para revisar"),
        href: "/inventario/movimentacoes?revisao=para_revisar",
      },
      {
        module: "inventario",
        count: inventory?.belowMinimum ?? 0,
        label: plural(inventory?.belowMinimum ?? 0, "material abaixo do mínimo", "materiais abaixo do mínimo"),
        href: "/inventario/materiais?alerta=1",
      },
      {
        module: "inventario",
        count: inventory?.expired ?? 0,
        label: plural(inventory?.expired ?? 0, "lote vencido", "lotes vencidos"),
        href: "/inventario/materiais?validade=vencido",
      },
      {
        module: "associados",
        count: associatesReview,
        label: plural(associatesReview, "cadastro para revisar", "cadastros para revisar"),
        href: REVIEW_HREF.associados,
      },
      {
        module: "associados",
        count: lateTransitions,
        label: plural(
          lateTransitions,
          "jovem que já devia ter passado de ramo",
          "jovens que já deviam ter passado de ramo",
        ),
        href: `${homeHref}#transitions-title`,
      },
      {
        module: "associados",
        count: showControl ? associates.pending.jovem : 0,
        label:
          plural(associates.pending.jovem, "pendência no controle dos jovens", "pendências no controle dos jovens") +
          controlScope,
        href: `/associados/controle?pendencias=1${controlFilter}`,
      },
      {
        module: "associados",
        count: showControl ? associates.pending.adulto : 0,
        label:
          plural(associates.pending.adulto, "pendência no controle dos adultos", "pendências no controle dos adultos") +
          controlScope,
        href: `/associados/controle?publico=adultos&pendencias=1${controlFilter}`,
      },
      ...attendance.sections.map((pending) => ({
        module: "associados" as const,
        count: pending.days.length,
        label: `${pending.section.name}: ${plural(pending.days.length, "sábado sem marca na frequência", "sábados sem marca na frequência")}`,
        href: youthAttendanceHref,
      })),
      {
        module: "associados",
        count: attendance.adults.length,
        label: plural(
          attendance.adults.length,
          "lançamento de adultos sem marca na frequência",
          "lançamentos de adultos sem marca na frequência",
        ),
        href: "/associados/frequencia/adultos",
      },
      {
        module: "associados",
        count: attendance.absences.length,
        label: plural(attendance.absences.length, "jovem com faltas na frequência", "jovens com faltas na frequência"),
        href: youthAttendanceHref,
      },
      {
        module: "associados",
        count: training.withoutAdvisor,
        label: plural(training.withoutAdvisor, "adulto sem APF", "adultos sem APF"),
        href: "/associados/formacao/adultos?apf=sem",
      },
      {
        module: "associados",
        count: training.late,
        label: plural(training.late, "passo do plano de formação sem marca", "passos do plano de formação sem marca"),
        href: "/associados/formacao/previsao?aviso=marcar",
      },
      {
        module: "associados",
        count: training.toReview,
        label: plural(training.toReview, "inscrição em curso a conferir", "inscrições em cursos a conferir"),
        href: "/associados/formacao/previsao?aviso=conferir",
      },
      {
        module: "associados",
        count: starsLate,
        label: plural(starsLate, "estrela de atividade a entregar", "estrelas de atividade a entregar"),
        href: associatesFull ? "/associados/vida-escoteira?ver=entregar" : `${homeHref}#stars-title`,
      },
      {
        module: "associados",
        count: showRegistration ? expired : 0,
        label: plural(expired, "registro vencido", "registros vencidos"),
        href: `${homeHref}#expiries-title`,
      },
      {
        module: "associados",
        count: showRegistration ? expiring : 0,
        label: plural(
          expiring,
          `registro vence nos próximos ${VALIDITY_WARNING_DAYS} dias`,
          `registros vencem nos próximos ${VALIDITY_WARNING_DAYS} dias`,
        ),
        href: `${homeHref}#expiries-title`,
      },
      {
        module: "inventario",
        count: inventory?.expiringSoon ?? 0,
        label: plural(
          inventory?.expiringSoon ?? 0,
          `lote vence nos próximos ${EXPIRY_WARNING_DAYS} dias`,
          `lotes vencem nos próximos ${EXPIRY_WARNING_DAYS} dias`,
        ),
        href: "/inventario/materiais?validade=valido&ordem=validade",
      },
      ...(tasks
        ? [
            {
              module: "acoes" as const,
              count: tasks.overview.late.length,
              label: plural(tasks.overview.late.length, "ação atrasada", "ações atrasadas"),
              href: "/acoes/lista?situacao=atrasada",
            },
            {
              module: "acoes" as const,
              count: tasks.overview.unmarked.length,
              label: plural(
                tasks.overview.unmarked.length,
                "ação sem marca no mês passado",
                "ações sem marca no mês passado",
              ),
              href: "/acoes/mes",
            },
            {
              module: "acoes" as const,
              count: tasks.overview.registrations.length,
              label: plural(tasks.overview.registrations.length, "inscrição fechando", "inscrições fechando"),
              href: "/acoes/eventos",
            },
            {
              module: "acoes" as const,
              count: tasks.review.toConfirm,
              label: plural(tasks.review.toConfirm, "data a confirmar nas Ações", "datas a confirmar nas Ações"),
              href: "/acoes/revisar",
            },
            {
              module: "acoes" as const,
              count: tasks.review.toReview,
              label: plural(
                tasks.review.toReview,
                "registro das Ações para revisar",
                "registros das Ações para revisar",
              ),
              href: "/acoes/revisar",
            },
          ]
        : []),
    ] satisfies Alert[]
  ).filter((alert) => alert.count > 0);

  // Listas vazias viram uma linha em "Sem novidades", em vez de uma caixa vazia cada.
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
    <div className="shell">
      <GestaoHeader current="/" member={member} />
      <PageBody>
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

        {/* Mosaico: cada cartão com a altura que precisa, encaixado na coluna (3 em tela larga, 2 no tablet, 1 no celular). */}
        <div className="columns-1 gap-5 md:columns-2 xl:columns-3 [&>*]:mb-5 [&>*]:break-inside-avoid">
          <ListCard
            title="Precisa de atenção"
            titleId="attention-title"
            empty={
              <span className="inline-flex items-center gap-1.5 text-success">
                <IconCircleCheck className="size-4" aria-hidden />
                {wholeGroup
                  ? "Nada pendente nos módulos."
                  : personalModules.length === 0 && !showControl && !showTasks
                    ? "Nenhum aviso disponível para suas áreas."
                    : "Nenhuma pendência para as suas áreas."}
              </span>
            }
          >
            {alerts.length > 0 && (
              <ul className="m-0 list-none p-0">
                {alerts.map((alert) => (
                  <li key={alert.label} className="border-t first:border-t-0">
                    <Link href={alert.href} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted">
                      <span className="w-11 shrink-0 rounded-full bg-caution-soft px-1 py-0.5 text-center num text-xs font-bold text-caution">
                        {alert.count}
                      </span>
                      {/* Celular: o módulo vai para baixo do texto, que assim não quebra em duas linhas. */}
                      <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-3">
                        <span className="min-w-0 sm:flex-1">{alert.label}</span>
                        <span className="shrink-0 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                          {MODULE_LABEL[alert.module]}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </ListCard>

          {tasks && (
            <ListCard
              title="Ações: próximos prazos"
              titleId="tasks-title"
              href="/acoes/mes"
              linkLabel="Acompanhar mês"
              description={`${ALERT_SCOPE_LABELS[tasks.prefs.scope]} · próximos ${tasks.prefs.windowDays} dias`}
              actions={<AlertPrefsButton prefs={tasks.prefs} />}
            >
              {tasks.overview.upcoming.length === 0 && tasks.overview.registrations.length === 0 ? (
                <p className="m-0 px-4 py-3 text-sm text-muted-foreground">Nada nos próximos dias.</p>
              ) : (
                <ul className="m-0 list-none p-0">
                  {tasks.overview.registrations.map(({ event, days }) => (
                    <li key={`r-${event.id}`} className="border-t first:border-t-0">
                      <Link href="/acoes/eventos" className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">Inscrições: {shortTitle(event)}</span>
                          <span className="block truncate text-xs text-muted-foreground">{event.organizerName}</span>
                        </span>
                        <Badge variant={days <= 3 ? "destructive" : "caution"} className="shrink-0">
                          fecham {relativeDay(days)}
                        </Badge>
                      </Link>
                    </li>
                  ))}
                  {tasks.overview.upcoming.slice(0, 8).map(({ task, days }) => (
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
                </ul>
              )}
            </ListCard>
          )}

          {showRegistration && associates.expiries.length > 0 && (
            <ListCard
              title="Vencimentos de registro"
              titleId="expiries-title"
              href={`/associados/controle${hiddenControlQuery ? `?ocultar=${encodeURIComponent(hiddenControlQuery)}` : ""}`}
              linkLabel="Controle"
            >
              <ul className="m-0 list-none p-0">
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
                    <span className="min-w-0 flex-1">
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
              </ul>
            </ListCard>
          )}

          {openEnrollments.length > 0 && (
            <ListCard title="Inscrições em andamento" titleId="enrollments-title">
              <ul className="m-0 list-none p-0">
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
              </ul>
            </ListCard>
          )}

          {showEducationalAlerts && associates.stars.length > 0 && (
            <ListCard
              title="Estrelas de atividade a entregar"
              titleId="stars-title"
              href={associatesFull ? "/associados/vida-escoteira?ver=entregar" : undefined}
              linkLabel={hiddenStars > 0 ? `Ver todas (${associates.stars.length})` : "Vida escoteira"}
            >
              <ul
                className={cn("m-0 list-none p-0", !associatesFull && "max-h-64 overflow-y-auto")}
                tabIndex={!associatesFull && homeStars.length > HOME_ALERT_LIMIT ? 0 : undefined}
              >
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
                      <span className="min-w-28 flex-1">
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
              </ul>
            </ListCard>
          )}

          {showDates && associates.dates.length > 0 && (
            <ListCard
              title="Aniversários e promessas"
              titleId="dates-title"
              href={associatesFull ? "/associados" : undefined}
              linkLabel="Associados"
            >
              <ul className="m-0 list-none p-0">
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
              </ul>
            </ListCard>
          )}

          {showEducationalAlerts && transitionRows.length > 0 && (
            <ListCard
              title="Transição de ramo"
              titleId="transitions-title"
              href={associatesFull ? "/associados" : undefined}
              linkLabel="Associados"
            >
              <ul className="m-0 list-none p-0">{transitionRows.slice(0, HOME_ALERT_LIMIT)}</ul>
              {transitionRows.length > HOME_ALERT_LIMIT && (
                <details className="border-t">
                  <summary className="cursor-pointer px-4 py-2 text-xs font-semibold text-primary">
                    Ver mais {transitionRows.length - HOME_ALERT_LIMIT}
                  </summary>
                  <ul className="m-0 list-none border-t p-0">{transitionRows.slice(HOME_ALERT_LIMIT)}</ul>
                </details>
              )}
            </ListCard>
          )}
          {quiet.length > 0 && (
            <section aria-labelledby="quiet-title" className="overflow-hidden surface">
              <h2 id="quiet-title" className="m-0 border-b px-4 py-2.5 text-sm font-semibold">
                Sem novidades
              </h2>
              <ul className="m-0 list-none p-0">
                {quiet.map((item) => (
                  <li
                    key={item.title}
                    className="flex items-center gap-2.5 border-t px-4 py-2 text-xs first:border-t-0"
                  >
                    <IconCircleCheck className="size-4 shrink-0 text-success" aria-hidden />
                    <span className="min-w-0">
                      <strong className="font-semibold">{item.title}:</strong>{" "}
                      <span className="text-muted-foreground">{item.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ListCard title="Previsão de presença" titleId="forecast-title" href="/presenca" linkLabel="Abrir">
            <p className="m-0 px-4 py-3 text-sm text-muted-foreground">Responda se vai a cada atividade do grupo.</p>
          </ListCard>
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
          <section aria-labelledby="links-title" className="overflow-hidden surface">
            <h2 id="links-title" className="m-0 border-b px-4 py-2.5 text-sm font-semibold">
              Links úteis
            </h2>
            <ul className="m-0 list-none p-0">
              {USEFUL_LINKS.map((link) => (
                <li key={link.href} className="border-t first:border-t-0">
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 px-4 py-2 text-sm hover:bg-muted"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{link.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{link.description}</span>
                    </span>
                    <IconExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="sr-only">(abre em outra aba)</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </PageBody>
    </div>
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

/** Números de um módulo: grade 2 × 2 dentro do cartão, separada por linhas finas (sem cartão dentro de cartão). */
function Figures({ children }: { children: ReactNode }) {
  return (
    <dl className="m-0 grid grid-cols-2 [&>*]:border-b [&>*:nth-child(odd)]:border-r [&>*:nth-last-child(-n+2)]:border-b-0">
      {children}
    </dl>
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
    <div className={cn("relative grid content-start gap-0.5 px-4 py-3", href && "hover:bg-muted")}>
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
      <dd className={cn("m-0 num text-xl font-bold", FIGURE_TONES[tone])}>{value}</dd>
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
