import { AttendanceReportDocument } from "@/components/associates/reports/attendance-report";
import { Doc10Report } from "@/components/associates/reports/doc10-report";
import { Doc13Report } from "@/components/associates/reports/doc13-report";
import { Doc14Report } from "@/components/associates/reports/doc14-report";
import { Doc22Report } from "@/components/associates/reports/doc22-report";
import { LifeReportDocument } from "@/components/associates/reports/life-report";
import { PendingReportDocument } from "@/components/associates/reports/pending-report";
import { TrainingReportDocument } from "@/components/associates/reports/training-report";
import { CountSheetReport } from "@/components/inventory/reports/count-sheet-report";
import { GroupPlanReport } from "@/components/tasks/reports/group-plan-report";
import { MatrixReport } from "@/components/tasks/reports/matrix-report";
import { MonthReport } from "@/components/tasks/reports/month-report";
import { ProgramReport } from "@/components/tasks/reports/program-report";

/**
 * Relatórios que podem ser gerados na worker de PDF (lib/server/pdf-worker.tsx): a rota monta `<Componente {...props}>`
 * como sempre e `renderReport` manda o nome daqui + as props (só dados: nada de funções). Um componente fora desta
 * lista, ou com props que não atravessam para a worker, é gerado na thread principal.
 */
export const PDF_DOCUMENTS = {
  AttendanceReportDocument,
  CountSheetReport,
  Doc10Report,
  Doc13Report,
  Doc14Report,
  Doc22Report,
  GroupPlanReport,
  LifeReportDocument,
  MatrixReport,
  MonthReport,
  PendingReportDocument,
  ProgramReport,
  TrainingReportDocument,
} as const;

export type PdfDocumentName = keyof typeof PDF_DOCUMENTS;

export function pdfDocumentName(type: unknown): PdfDocumentName | undefined {
  return (Object.keys(PDF_DOCUMENTS) as PdfDocumentName[]).find((name) => PDF_DOCUMENTS[name] === type);
}
