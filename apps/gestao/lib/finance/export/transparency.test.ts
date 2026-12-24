import { describe, expect, it } from "vitest";
import type { CategoryItem } from "@/lib/finance/categories";
import { buildRealizedModel } from "./realized";
import { buildTransparencyReport, publishableMonths, transparencyReports, UNDETAILED } from "./transparency";

const categories: CategoryItem[] = [
  { id: "r", code: "1", name: "Receitas", parent_id: null, active: true, kind: "receita" },
  { id: "r1", code: "1.1", name: "Mensalidades", parent_id: "r", active: true, kind: "receita" },
  { id: "d1", code: "2.1", name: "Administrativas", parent_id: null, active: true, kind: "despesa" },
];
const sums = [
  { category_id: "r1", month: 3, amount_cents: 6000 },
  { category_id: "d1", month: 3, amount_cents: -2500 },
];

describe("buildTransparencyReport", () => {
  const model = buildRealizedModel(categories, sums, 2026);

  it("publica as linhas do Realizado com código, nome e meses (despesas positivas)", () => {
    const report = buildTransparencyReport(model, "2026-10-31");
    expect(report.rows.map(({ code, name, kind, depth }) => ({ code, name, kind, depth }))).toEqual([
      { code: "1", name: "Receitas", kind: "receita", depth: 0 },
      { code: "1.1", name: "Mensalidades", kind: "receita", depth: 1 },
      { code: "2", name: "Despesas", kind: "despesa", depth: 0 },
      { code: "2.1", name: "Administrativas", kind: "despesa", depth: 1 },
    ]);
    expect(report.rows[0].months[2]).toBe(6000);
    expect(report.rows[2].months[2]).toBe(2500);
    expect(report.rows.every((r) => r.months.length === 12)).toBe(true);
  });

  it("não leva nada além de rubricas e valores", () => {
    const report = buildTransparencyReport(model, "2026-10-31");
    expect(Object.keys(report).sort()).toEqual(["periodEnd", "rows", "version", "year"]);
    expect(Object.keys(report.rows[0]).sort()).toEqual(["code", "depth", "kind", "months", "name"]);
  });

  it("valor lançado direto num grupo vira a linha 'Sem rubrica detalhada', para o grupo fechar com as filhas", () => {
    const report = buildTransparencyReport(
      buildRealizedModel(categories, [...sums, { category_id: "r", month: 5, amount_cents: 1000 }], 2026),
      "2026-10-31",
    );
    expect(report.rows.slice(0, 3).map((r) => [r.code, r.name, r.depth])).toEqual([
      ["1", "Receitas", 0],
      ["1.1", "Mensalidades", 1],
      [null, UNDETAILED, 1],
    ]);
    expect(report.rows[2].months[4]).toBe(1000);
    for (const parent of report.rows.filter((r) => r.depth === 0)) {
      const start = report.rows.indexOf(parent);
      const end = report.rows.findIndex((r, i) => i > start && r.depth === 0);
      const children = report.rows.slice(start + 1, end < 0 ? undefined : end).filter((r) => r.depth === 1);
      expect(children.reduce((acc, r) => acc.map((v, m) => v + r.months[m]), Array(12).fill(0))).toEqual(parent.months);
    }
  });

  it("ano em andamento vai até o mês publicado; ano inteiro, até 31/12", () => {
    expect(buildTransparencyReport(model, "2026-10-31").periodEnd).toBe("2026-10-31");
    expect(buildTransparencyReport(model, "2027-01-31").periodEnd).toBe("2026-12-31");
  });

  it("rubrica sem valor no ano fica de fora, mas a que zera na soma das filhas fica", () => {
    const more: CategoryItem[] = [
      ...categories,
      { id: "r2", code: "1.2", name: "Sem uso", parent_id: "r", active: true, kind: "receita" },
      { id: "r3", code: "1.3", name: "Zerada", parent_id: "r", active: true, kind: "receita" },
      { id: "r31", code: "1.3.1", name: "Entrou", parent_id: "r3", active: true, kind: "receita" },
      { id: "r32", code: "1.3.2", name: "Voltou", parent_id: "r3", active: true, kind: "receita" },
    ];
    const zero = [
      { category_id: "r31", month: 4, amount_cents: 500 },
      { category_id: "r32", month: 4, amount_cents: -500 },
    ];
    const names = buildTransparencyReport(buildRealizedModel(more, [...sums, ...zero], 2026), "2026-10-31").rows.map(
      (r) => r.name,
    );
    expect(names).not.toContain("Sem uso");
    expect(names).toEqual(expect.arrayContaining(["Zerada", "Entrou", "Voltou"]));
  });
});

describe("transparencyReports", () => {
  it("um relatório por ano com lançamentos, do mais recente ao mais antigo", () => {
    const reports = transparencyReports({
      until: "2027-02-28",
      categories,
      sums: [
        { year: 2026, category_id: "r1", month: 3, amount_cents: 100 },
        { year: 2027, category_id: "r1", month: 1, amount_cents: 200 },
      ],
    });
    expect(reports.map((r) => [r.year, r.periodEnd, r.rows[0].months[0]])).toEqual([
      [2027, "2027-02-28", 200],
      [2026, "2026-12-31", 0],
    ]);
    expect(transparencyReports({ until: "2027-02-28", categories, sums: [] })).toEqual([]);
  });
});

describe("publishableMonths", () => {
  it("do primeiro lançamento ao mês anterior a hoje, com o último dia certo", () => {
    expect(publishableMonths("2027-12-15", "2028-03-01")).toEqual(["2028-02-29", "2028-01-31", "2027-12-31"]);
    expect(publishableMonths("2028-03-01", "2028-03-31")).toEqual([]);
    expect(publishableMonths(undefined, "2028-03-31")).toEqual([]);
  });
});
