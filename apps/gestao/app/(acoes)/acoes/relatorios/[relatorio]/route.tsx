import type { ReactElement } from "react";
import type { NextRequest } from "next/server";
import type { DocumentProps } from "@react-pdf/renderer";
import { MatrixReport } from "@/components/tasks/reports/matrix-report";
import { MonthReport } from "@/components/tasks/reports/month-report";
import { ProgramReport } from "@/components/tasks/reports/program-report";
import { errorResponse } from "@/lib/finance/export/route-helpers";
import * as catalog from "@/lib/server/tasks/catalog";
import { tasksContext, type TasksContext } from "@/lib/server/tasks/context";
import * as eventsData from "@/lib/server/tasks/events";
import * as tasksData from "@/lib/server/tasks/tasks";
import { pdfResponse, renderReport } from "@/lib/server/reports";
import { tasksReaderOrError, type Member } from "@/lib/server/session";
import { monthTitle, monthSlug, parseMonthSlug } from "@/lib/tasks/dates";
import { eventDatesLabel, originsLabel, responsiblesLabel, sectionFill, shortTitle } from "@/lib/tasks/labels";
import { monthBlocks } from "@/lib/tasks/monthly";
import { defaultMonth, indexChecks, taskState } from "@/lib/tasks/periods";
import {
  attendanceText,
  continuousMatrix,
  DIRECTORS_FILL,
  isTaskReport,
  monthReportTitle,
  reportFile,
  reportFooter,
  type TaskReportSlug,
} from "@/lib/tasks/reports";
import { monthNotes, monthSpans, timelineColumns, timelineRows } from "@/lib/tasks/timeline";
import { personShortName } from "@/lib/tasks/model";

type Built = { document: ReactElement<DocumentProps>; file: string };
type Input = { member: Member; ctx: TasksContext; params: URLSearchParams; issuedOn: string };
type Plan = NonNullable<TasksContext["plan"]>;

const sectionNames = (ctx: TasksContext) => {
  const names = new Map(ctx.sections.map((s) => [s.id, s.name]));
  return (id: string) => names.get(id) ?? "";
};

const BUILDERS: Record<TaskReportSlug, (input: Input, plan: Plan) => Promise<Built>> = {
  mes: async ({ member, ctx, params, issuedOn }, plan) => {
    const month = parseMonthSlug(params.get("mes")) ?? defaultMonth(plan, ctx.today);
    const explicitPlan = params.has("ano") || !params.has("mes");
    const plans = explicitPlan ? [plan] : ctx.plans.filter((candidate) => catalog.monthInPlan(candidate, month));
    const tasks = await tasksData.list(member.db, member.groupId, {
      planIds: plans.map((owner) => owner.id),
      q: params.get("q"),
    });
    const checks = tasks.length
      ? await tasksData.checks(member.db, member.groupId, { taskIds: tasks.map((task) => task.id) })
      : [];
    const title = explicitPlan
      ? monthReportTitle(plan.title, plan.year, month)
      : `Acompanhamento – ${monthTitle(month)}`;
    const footerName = explicitPlan
      ? reportFooter(plan.title, title.slice(plan.title.length + 3))
      : reportFooter("Acompanhamento", monthTitle(month));
    return {
      document: (
        <MonthReport
          title={title}
          footerName={footerName}
          issuedOn={issuedOn}
          blocks={monthBlocks({
            tasks,
            checks,
            plans,
            month,
            today: ctx.today,
            sectionName: sectionNames(ctx),
            branchOf: ctx.branchOf,
            groupRowColor: ctx.groupRowColor,
            scouterBranchOf: ctx.scouterBranchOf,
            service: ctx.service,
            areaRank: ctx.areaRank,
            onlyMine: params.get("minhas") === "1",
            byResponsible: params.get("agrupar") !== "tipo",
          })}
        />
      ) as ReactElement<DocumentProps>,
      file: reportFile(Number(month.slice(0, 4)), monthSlug(month), issuedOn),
    };
  },
  programa: async ({ member, ctx, params, issuedOn }, plan) => {
    const period = params.get("periodo");
    const halves = period === "1s" ? [1 as const] : period === "2s" ? [2 as const] : [1 as const, 2 as const];
    const [tasks, months, checks] = await Promise.all([
      tasksData.list(member.db, member.groupId, { planId: plan.id }),
      catalog.planMonths(member.db, plan.id),
      tasksData.checks(member.db, member.groupId, { planId: plan.id }),
    ]);
    const index = indexChecks(checks);
    const pages = halves.map((half) => {
      const columns = timelineColumns(plan, half);
      const { notes, marks } = monthNotes({
        months: monthSpans(columns).map((m) => m.month),
        events: ctx.events,
        tasks,
        today: ctx.today,
        label: (t) => ({
          responsible: responsiblesLabel(t.responsibles),
          origin: originsLabel(t.origins.filter((o) => o.kind === "indicador")),
        }),
        done: (t) => taskState(t, index, plan, ctx.today) === "feita",
      });
      return {
        label: `${half}º semestre`,
        columns,
        notes,
        rows: timelineRows({
          columns,
          organizers: ctx.organizers,
          events: ctx.events,
          tasks,
          today: ctx.today,
          marks,
          branchOf: ctx.branchOf,
        }),
      };
    });
    const legend = ctx.sections
      .filter((s) => s.active && s.branch !== "adulto")
      .map((s) => ({ label: s.name, color: sectionFill(s.branch) }))
      .concat([{ label: "Grupo / sem seção", color: DIRECTORS_FILL }]);
    return {
      document: (
        <ProgramReport
          title={`${plan.title} – Calendário`}
          footerName={reportFooter(plan.title, "Calendário")}
          issuedOn={issuedOn}
          pages={pages}
          today={ctx.today}
          months={months}
          sectionFills={Object.fromEntries(ctx.sections.map((s) => [s.id, sectionFill(ctx.branchOf(s.id))]))}
          sectionNames={Object.fromEntries(ctx.sections.map((s) => [s.id, s.name]))}
          legend={legend}
        />
      ) as ReactElement<DocumentProps>,
      file: reportFile(plan.year, "calendario", issuedOn),
    };
  },
  continuas: async ({ member, ctx, issuedOn }, plan) => {
    const [tasks, checks] = await Promise.all([
      tasksData.list(member.db, member.groupId, { planId: plan.id }),
      tasksData.checks(member.db, member.groupId, { planId: plan.id }),
    ]);
    const { columns, lines } = continuousMatrix({ tasks, checks, year: plan.year, branchOf: ctx.branchOf });
    return {
      document: (
        <MatrixReport
          title={`${plan.title} – Ações contínuas`}
          footerName={reportFooter(plan.title, "Ações contínuas")}
          issuedOn={issuedOn}
          heading="Ação · responsável"
          columns={columns}
          lines={lines}
          note="Cinza = mês não acompanhado."
        />
      ) as ReactElement<DocumentProps>,
      file: reportFile(plan.year, "continuas", issuedOn),
    };
  },
  presenca: async ({ member, ctx, issuedOn }, plan) => {
    const events = ctx.events.filter((e) => e.attendance);
    const answers = await eventsData.attendance(
      member.db,
      member.groupId,
      events.map((e) => e.id),
    );
    const byKey = new Map(answers.map((a) => [`${a.eventId}|${a.associateId}`, a]));
    const active = ctx.adults.filter((a) => a.active && (a.scouterSectionIds.length > 0 || a.dirigente));
    const placed = new Set<string>();
    const columns = [
      ...ctx.sections
        .filter((s) => s.active && s.branch !== "adulto")
        .flatMap((s) =>
          active
            .filter((a) => a.scouterSectionIds.includes(s.id) && !placed.has(a.id) && placed.add(a.id))
            .map((a) => ({ key: a.id, label: personShortName(a.name, a.nickname), fill: sectionFill(s.branch) })),
        ),
      ...active
        .filter((a) => !placed.has(a.id))
        .map((a) => ({ key: a.id, label: personShortName(a.name, a.nickname), fill: DIRECTORS_FILL })),
    ];
    const lines = events.map((e) => ({
      key: e.id,
      label: `${eventDatesLabel(e, plan.year)} ${shortTitle(e)}`,
      cells: Object.fromEntries(columns.map((c) => [c.key, { text: attendanceText(byKey.get(`${e.id}|${c.key}`)) }])),
    }));
    return {
      document: (
        <MatrixReport
          title={`${plan.title} – Previsão de presença`}
          footerName={reportFooter(plan.title, "Previsão de presença")}
          issuedOn={issuedOn}
          heading="Evento"
          columns={columns}
          lines={lines}
          verticalHeadings
          note="S = sim · N = não · P = parcial"
        />
      ) as ReactElement<DocumentProps>,
      file: reportFile(plan.year, "presenca", issuedOn),
    };
  },
};

/**
 * GET /acoes/relatorios/<relatorio>[?ano=&mes=&periodo=&agrupar=&minhas=][&baixar=1]: PDF das Ações (layout comum de
 * components/reports/). Quem lê as Ações (é leitura, sob RLS).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ relatorio: string }> }) {
  const slug = (await params).relatorio;
  if (!isTaskReport(slug)) return errorResponse("Relatório não encontrado.", 404);
  const member = await tasksReaderOrError();
  if ("error" in member) return errorResponse(member.error, 403);
  const search = request.nextUrl.searchParams;
  const mes = parseMonthSlug(search.get("mes"));
  // o mês pode ser da transição (novembro/dezembro do ano anterior): vale o plano que contém o mês
  const plans = mes && !search.get("ano") ? await catalog.plans(member.db, member.groupId) : [];
  const owner = mes ? catalog.planForMonth(plans, mes) : null;
  const ctx = await tasksContext(
    member,
    search.get("ano") ?? (owner ? String(owner.year) : mes ? mes.slice(0, 4) : null),
  );
  if (!ctx.plan) return errorResponse("Não há Programa de Grupo para este ano.", 404);
  try {
    const { document, file } = await BUILDERS[slug]({ member, ctx, params: search, issuedOn: ctx.today }, ctx.plan);
    const pdf = await renderReport(document);
    return pdfResponse(pdf, file, search.get("baixar") === "1");
  } catch (error) {
    console.error("relatório das ações", slug, error);
    return errorResponse("Não foi possível gerar o relatório. Tente novamente.", 500);
  }
}
