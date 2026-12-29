import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { BRANCH_COLORS, reportBySlug, reportFooterName, ROLE_COLORS } from "@/lib/associates/reports";
import type { TrainingAdult, TrainingLine, TrainingNeed } from "@/lib/associates/training";
import { buildTrainingReport } from "@/lib/associates/training-report";
import { renderReport } from "@/lib/server/reports";
import { TrainingReportDocument } from "./training-report";

// Fumaça do Doc 19 com nomes fictícios. REPORT_OUT=/caminho/prefixo grava o PDF para conferir.

const line = (kind: TrainingLine["line"], branch: TrainingLine["branch"], completed: number): TrainingLine => ({
  line: kind,
  branch,
  completed,
  course: 0,
});
const need = (id: string, over: Partial<TrainingNeed>): TrainingNeed => ({
  id,
  line: null,
  branch: null,
  level: null,
  title: null,
  done: false,
  doneOn: null,
  month: null,
  courses: [],
  ...over,
});
const adult = (id: string, name: string, lines: TrainingLine[], needs: TrainingNeed[]): TrainingAdult => ({
  id,
  name,
  nickname: null,
  active: true,
  acting: true,
  registered: true,
  advisorId: null,
  notes: null,
  version: "",
  lines,
  needs,
});

it("Doc 19: cada linha na sua cor; formador e programa na de outros adultos", async () => {
  const doc = buildTrainingReport({
    year: 2027,
    today: "2026-12-23",
    courses: [],
    adults: [
      adult(
        "a",
        "Ana Fictícia",
        [line("escotista", "senior", 3), line("dirigente", null, 1), line("formador", null, 1)],
        [
          need("1", { level: 1, done: true }),
          need("2", { line: "escotista", branch: "senior", level: 2 }),
          need("3", { line: "dirigente", level: 2 }),
          need("4", { line: "dirigente", level: 3 }),
        ],
      ),
      adult("b", "Beto Fictício", [line("programa", null, 1)], [need("5", { title: "Primeiros socorros" })]),
    ],
  });
  expect(doc.advisors[0].adults.map((a) => a.lines.map((l) => l.color))).toEqual([
    [BRANCH_COLORS.senior, ROLE_COLORS.dirigente, ROLE_COLORS.colaborador],
    [ROLE_COLORS.colaborador],
  ]);

  const report = reportBySlug("doc-19")!;
  const pdf = await renderReport(
    <TrainingReportDocument
      doc={doc}
      title={report.title}
      footerName={reportFooterName(report)}
      issuedOn="2026-12-23"
    />,
  );
  if (process.env.REPORT_OUT) writeFileSync(`${process.env.REPORT_OUT}-doc19.pdf`, pdf);
  expect(pdf.toString("latin1").startsWith("%PDF")).toBe(true);
});

it("Doc 19: o APF que também está no plano não repete a key da faixa dele", async () => {
  const advisor = adult("a", "Ana Fictícia", [line("escotista", "senior", 3)], []);
  const advisee = { ...adult("b", "Beto Fictício", [], []), advisorId: "a" };
  const doc = buildTrainingReport({ year: 2027, today: "2026-12-23", courses: [], adults: [advisor, advisee] });
  expect(doc.advisors.map((group) => group.adults.map((a) => a.id))).toEqual([["a"], ["b"]]);
  const report = reportBySlug("doc-19")!;
  // a key repetida derruba o teste no vitest.setup.ts
  await renderReport(
    <TrainingReportDocument
      doc={doc}
      title={report.title}
      footerName={reportFooterName(report)}
      issuedOn="2026-12-23"
    />,
  );
});
