import { writeFileSync } from "node:fs";
import type { ReactElement } from "react";
import type { DocumentProps } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { buildDoc22, buildPendingReport } from "@/lib/associates/control-reports";
import { controlInput, largeControlInput } from "@/lib/associates/control-reports.fixture";
import { reportBySlug, reportFooterName } from "@/lib/associates/reports";
import { renderReport } from "@/lib/server/reports";
import { Doc22Report } from "./doc22-report";
import { PendingReportDocument } from "./pending-report";

// Fumaça do Doc 22 e do Relatório de pendências com nomes fictícios. REPORT_OUT=/caminho/pasta/prefixo grava os PDFs.

const render = async (document: ReactElement<DocumentProps>, name: string) => {
  const pdf = await renderReport(document);
  if (process.env.REPORT_OUT) writeFileSync(`${process.env.REPORT_OUT}-${name}.pdf`, pdf);
  return pdf.toString("latin1");
};
const pages = (text: string) => text.match(/\/Type \/Page\b/g)?.length ?? 0;
const props = (slug: string) => {
  const report = reportBySlug(slug)!;
  return { title: report.title, footerName: reportFooterName(report), issuedOn: "2026-11-20" };
};

describe("Controle de dados em PDF", () => {
  it("Doc 22 pequeno: uma página por público", async () => {
    const text = await render(<Doc22Report doc={buildDoc22(controlInput)} {...props("doc-22")} />, "doc22-pequeno");
    expect(text.startsWith("%PDF")).toBe(true);
    expect(pages(text)).toBe(2);
  }, 30_000);

  it("Doc 22 grande: poucas páginas", async () => {
    const text = await render(
      <Doc22Report doc={buildDoc22(largeControlInput())} {...props("doc-22")} />,
      "doc22-grande",
    );
    expect(pages(text)).toBeLessThanOrEqual(12);
  }, 30_000);

  it("Pendências: pequeno e grande", async () => {
    const small = await render(
      <PendingReportDocument doc={buildPendingReport(controlInput)} {...props("pendencias")} />,
      "pendencias-pequeno",
    );
    expect(pages(small)).toBe(2);
    const large = await render(
      <PendingReportDocument doc={buildPendingReport(largeControlInput())} {...props("pendencias")} />,
      "pendencias-grande",
    );
    expect(pages(large)).toBeGreaterThan(2);
  }, 30_000);
});
