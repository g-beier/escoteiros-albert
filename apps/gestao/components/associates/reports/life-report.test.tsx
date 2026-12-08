import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { SCOUT_BRANCHES } from "@/lib/associates/model";
import { renderReport } from "@/lib/server/reports";
import { LifeReportDocument } from "./life-report";

it("renderiza a tabela da Vida Escoteira em mais de uma página", async () => {
  const rows = Array.from({ length: 65 }, (_, index) => ({
    id: String(index),
    name: `Associado Exemplo ${index + 1}`,
    color: "#D9A0B7",
    promiseDate: "2018-05-19",
    stars: { escoteiro: 4, senior: 2 },
    total: 6,
    note: index % 2 === 0 ? "Possui lacunas - ver detalhes" : "",
    pending: 7,
  }));
  const pdf = await renderReport(
    <LifeReportDocument
      doc={{ rows, branches: [...SCOUT_BRANCHES] }}
      title="Vida escoteira"
      footerName="Documento 14b - Vida escoteira"
      issuedOn="2026-12-07"
    />,
  );
  if (process.env.REPORT_OUT) writeFileSync(`${process.env.REPORT_OUT}-doc14b.pdf`, pdf);
  expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(2);
});
