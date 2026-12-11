import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { saturdaysOf } from "@/lib/associates/attendance";
import type { GridColumn, GridGroup } from "@/lib/associates/attendance-grid";
import { adultReport, youthReport } from "@/lib/associates/attendance-report";
import { reportBySlug, reportFooterName } from "@/lib/associates/reports";
import { renderReport } from "@/lib/server/reports";
import { MM } from "@/components/reports/report-document";
import { AttendanceReportDocument, namesFitHorizontally } from "./attendance-report";

// Fumaça dos Docs 12 e 45 com nomes fictícios. REPORT_OUT=/caminho/pasta/prefixo grava os PDFs.

const MARKS = ["ok", "ok", "f", "fj", "averiguar", "na", null] as const;
const columns = (days: string[], label: (i: number) => string | null = () => null): GridColumn[] =>
  days.map((day, i) => ({
    key: `${day}:${i}`,
    day,
    label: label(i),
    firstOfDay: true,
    monthStart: i === 0 || day.slice(5, 7) !== days[i - 1].slice(5, 7),
    past: true,
  }));
const group = (key: string, title: string, fill: string, size: number, n: number): GridGroup => ({
  key,
  title,
  fill,
  rows: Array.from({ length: size }, (_, r) => ({
    key: `${key}:${r}`,
    associateId: `${key}${r}`,
    name: `Pessoa ${r + 1}`,
    fullName: `Pessoa Fictícia Número ${r + 1} da Silva`,
    tag: r === 0 ? "em transição" : undefined,
    cells: Array.from({ length: n }, (_, c) => ({
      mark: MARKS[(r + c) % MARKS.length],
      derived: r === 1 && c < 5,
      off: c === 8,
      review: r === 2 && c === 3,
      originFill: r === 3 && c < 4 ? "#FFFC9E" : undefined,
    })),
  })),
});
const pages = (text: string) => text.match(/\/Type \/Page\b/g)?.length ?? 0;

async function render(slug: string, doc: Parameters<typeof AttendanceReportDocument>[0]["doc"], name: string) {
  const report = reportBySlug(slug)!;
  const pdf = await renderReport(
    <AttendanceReportDocument
      doc={doc}
      title={report.title}
      footerName={reportFooterName(report)}
      issuedOn="2026-12-10"
    />,
  );
  if (process.env.REPORT_OUT) writeFileSync(`${process.env.REPORT_OUT}-${name}.pdf`, pdf);
  return pdf.toString("latin1");
}

describe("PDF da frequência", () => {
  it("jovens: seção por semestre em página nova; seção longa continua com o cabeçalho", async () => {
    const days = saturdaysOf(2026);
    const doc = youthReport({
      year: 2026,
      columns: columns(days),
      groups: [
        group("a", "Alcateia Fictícia", "#FFFC9E", 18, days.length),
        group("t", "Tropa Fictícia", "#8EE08B", 24, days.length),
      ],
    });
    expect(doc.parts).toHaveLength(4);
    expect(pages(await render("frequencia-jovens", doc, "doc12"))).toBe(6);
  }, 30_000);

  it("adultos: lançamentos nas linhas, continuam com o cabeçalho", async () => {
    const days = saturdaysOf(2026).flatMap((d) => [d, d]);
    const adults = columns(days, (i) => (i % 2 ? "Reunião de chefia" : "CDE")).map((c, i) => ({
      ...c,
      firstOfDay: i % 2 === 0,
    }));
    const doc = adultReport({
      year: 2026,
      columns: adults,
      groups: [
        group("s", "Alcateia Fictícia", "#FFFC9E", 4, days.length),
        group("o", "Outros adultos", "#93C6FB", 6, days.length),
      ],
      highlightBelow: 60,
    });
    expect(doc.parts).toHaveLength(1);
    expect(pages(await render("frequencia-adultos", doc, "doc45"))).toBeGreaterThan(1);
  }, 30_000);

  it("adultos: muitos adultos, nomes na vertical", async () => {
    const days = saturdaysOf(2026).slice(0, 10);
    expect(namesFitHorizontally(["Pessoa 1"], 16 * MM)).toBe(true);
    expect(namesFitHorizontally(["Pessoa 1"], 7 * MM)).toBe(false);
    const doc = adultReport({
      year: 2026,
      columns: columns(days, () => "Reunião de chefia"),
      groups: [group("o", "Outros adultos", "#93C6FB", 30, days.length)],
      highlightBelow: 60,
    });
    expect(pages(await render("frequencia-adultos", doc, "doc45-vertical"))).toBe(1);
  }, 30_000);

  it("ano sem nada: uma página com o aviso", async () => {
    expect(pages(await render("frequencia-adultos", { kind: "adultos", year: 2026, parts: [] }, "vazio"))).toBe(1);
  });
});
