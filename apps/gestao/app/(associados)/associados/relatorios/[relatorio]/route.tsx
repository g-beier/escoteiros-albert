import type { ReactElement } from "react";
import type { NextRequest } from "next/server";
import type { DocumentProps } from "@react-pdf/renderer";
import { AttendanceReportDocument } from "@/components/associates/reports/attendance-report";
import { Doc10Report } from "@/components/associates/reports/doc10-report";
import { Doc13Report } from "@/components/associates/reports/doc13-report";
import { Doc14Report } from "@/components/associates/reports/doc14-report";
import { Doc22Report } from "@/components/associates/reports/doc22-report";
import { LifeReportDocument } from "@/components/associates/reports/life-report";
import { PendingReportDocument } from "@/components/associates/reports/pending-report";
import { TrainingReportDocument } from "@/components/associates/reports/training-report";
import { attendanceYearOf } from "@/lib/associates/attendance";
import { hiddenDirectorates } from "@/lib/associates/controls";
import { trainingYearOf } from "@/lib/associates/training";
import { reportBySlug, reportFilename, reportFooterName, type ReportInfo } from "@/lib/associates/reports";
import { todayISO } from "@/lib/associates/model";
import { errorResponse } from "@/lib/finance/export/route-helpers";
import type { Db } from "@/lib/server/db";
import * as reports from "@/lib/server/associates/reports";
import { pdfResponse, renderReport } from "@/lib/server/reports";
import { permissionOrError } from "@/lib/server/session";

/** `search`: a query string (ex.: `ocultar=` do controle de dados, as diretorias escondidas na tela). */
type Context = { db: Db; groupId: string; report: ReportInfo; issuedOn: string; search: URLSearchParams };
type Builder = (context: Context) => Promise<ReactElement<DocumentProps>>;

/** Montador de cada relatório (slug do catálogo `REPORTS`). */
const BUILDERS: Record<string, Builder> = {
  "doc-10": async ({ db, groupId, report, issuedOn }) =>
    (
      <Doc10Report
        doc={await reports.doc10(db, groupId, issuedOn)}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  "doc-13": async ({ db, groupId, report, issuedOn }) =>
    (
      <Doc13Report
        doc={await reports.doc13(db, groupId, issuedOn)}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  "doc-14a": async ({ db, groupId, report, issuedOn }) =>
    (
      <Doc14Report
        doc={await reports.doc14(db, groupId, issuedOn)}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  "doc-14b": async ({ db, groupId, report, issuedOn }) =>
    (
      <LifeReportDocument
        doc={await reports.lifeReport(db, groupId, issuedOn)}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  "doc-22": async ({ db, groupId, report, issuedOn, search }) =>
    (
      <Doc22Report
        doc={await reports.doc22(db, groupId, issuedOn, hiddenDirectorates(search.get("ocultar")))}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  "frequencia-jovens": async ({ db, groupId, report, issuedOn, search }) =>
    (
      <AttendanceReportDocument
        doc={await reports.youthAttendance(
          db,
          groupId,
          attendanceYearOf(search.get("ano"), issuedOn),
          issuedOn,
          new Set((search.get("ocultar") ?? "").split(",").filter(Boolean)),
        )}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  "frequencia-adultos": async ({ db, groupId, report, issuedOn, search }) =>
    (
      <AttendanceReportDocument
        doc={await reports.adultAttendance(db, groupId, attendanceYearOf(search.get("ano"), issuedOn), issuedOn)}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  "doc-19": async ({ db, groupId, report, issuedOn, search }) =>
    (
      <TrainingReportDocument
        doc={await reports.trainingPlan(db, groupId, trainingYearOf(search.get("ano"), issuedOn), issuedOn)}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
  pendencias: async ({ db, groupId, report, issuedOn, search }) =>
    (
      <PendingReportDocument
        doc={await reports.pendingReport(db, groupId, issuedOn, hiddenDirectorates(search.get("ocultar")))}
        title={report.title}
        footerName={reportFooterName(report)}
        issuedOn={issuedOn}
      />
    ) as ReactElement<DocumentProps>,
};

/**
 * GET /associados/relatorios/<relatorio>[?baixar=1][&ocultar=<diretorias|seções>][&ano=<frequência|formação>]: o relatório em PDF (A4, layout comum de components/reports/).
 * Cada um pede a permissão do assunto (`ReportInfo.permission`), além da RLS. Abre no navegador; `baixar=1` baixa o arquivo.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ relatorio: string }> }) {
  const report = reportBySlug((await params).relatorio);
  const build = report && BUILDERS[report.slug];
  if (!report || !build) return errorResponse("Relatório não encontrado.", 404);
  const member = await permissionOrError(report.permission, "Você não tem permissão para gerar este relatório.");
  if ("error" in member) return errorResponse(member.error, 403);

  const issuedOn = todayISO();
  try {
    const pdf = await renderReport(
      await build({ db: member.db, groupId: member.groupId, report, issuedOn, search: request.nextUrl.searchParams }),
    );
    return pdfResponse(pdf, reportFilename(report, issuedOn), request.nextUrl.searchParams.get("baixar") === "1");
  } catch (error) {
    console.error("relatório", report.slug, error);
    return errorResponse("Não foi possível gerar o relatório.", 500);
  }
}
