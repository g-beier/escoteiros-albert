import { describe, expect, it } from "vitest";
import { saturdaysOf } from "./attendance";
import type { GridColumn, GridGroup } from "./attendance-grid";
import { adultReport, columnChunks, MAX_ADULT_COLUMNS, reportMonths, youthReport } from "./attendance-report";

const columnsOf = (days: string[], label: string | null = null): GridColumn[] =>
  days.map((day, i) => ({
    key: day,
    day,
    label,
    firstOfDay: true,
    monthStart: i === 0 || day.slice(5, 7) !== days[i - 1].slice(5, 7),
    past: true,
  }));

const cell = (mark: GridGroup["rows"][number]["cells"][number]["mark"], extra = {}) => ({
  mark,
  derived: false,
  off: false,
  review: false,
  ...extra,
});

describe("columnChunks", () => {
  it("divide o ano em semestres e corta o que passa do máximo", () => {
    const chunks = columnChunks(columnsOf(saturdaysOf(2026)), 20);
    expect(chunks.map((c) => [c.semester, c.index, c.columns.length])).toEqual([
      [1, 0, 20],
      [1, 1, 6],
      [2, 0, 20],
      [2, 1, 6],
    ]);
  });

  it("pula semestre sem colunas", () => {
    expect(columnChunks(columnsOf(["2026-08-01", "2026-08-08"])).map((c) => c.semester)).toEqual([2]);
  });
});

describe("reportMonths", () => {
  it("junta colunas vizinhas do mesmo mês", () => {
    expect(reportMonths([{ day: "2026-03-28" }, { day: "2026-04-04" }, { day: "2026-04-11" }])).toEqual([
      { label: "mar", span: 1 },
      { label: "abr", span: 2 },
    ]);
  });
});

describe("youthReport", () => {
  const days = ["2026-06-20", "2026-06-27", "2026-07-04"];
  const groups: GridGroup[] = [
    {
      key: "s1",
      title: "Alcateia Teste",
      fill: "#FFFC9E",
      rows: [
        {
          key: "s1:a",
          associateId: "a",
          name: "Ana Fictícia",
          fullName: "Ana Fictícia",
          cells: [cell("ok"), cell("f"), cell(null, { derived: true })],
        },
      ],
    },
    { key: "s2", title: "Vazia", fill: "#8EE08B", rows: [] },
  ];

  it("uma parte por semestre e seção, com totais do semestre e – fora do período", () => {
    const report = youthReport({ year: 2026, columns: columnsOf(days), groups });
    expect(report.parts.map((p) => [p.period, p.title])).toEqual([
      ["1º semestre de 2026", "Alcateia Teste"],
      ["2º semestre de 2026", "Alcateia Teste"],
    ]);
    const [first, second] = report.parts.map((p) => p.bands[0].rows[0]);
    expect(first.totals).toEqual({ ok: 1, f: 1, fj: 0, percent: 50 });
    expect(second.cells[0]).toMatchObject({ text: "–", dot: false });
    expect(second.totals?.percent).toBeNull();
  });
});

describe("adultReport", () => {
  const person = (key: string, name: string, marks: ("sim" | "nao" | null)[]) => ({
    key,
    associateId: key,
    name,
    fullName: `${name} Fictício`,
    cells: marks.map((m) => cell(m)),
  });
  const days = ["2026-03-07", "2026-03-07", "2026-08-01"];
  const columns = columnsOf(days, "CDE").map((c, i) => ({ ...c, key: `s${i}`, firstOfDay: i !== 1 }));

  it("lançamentos nas linhas por mês, adultos nas colunas sob a faixa, % do ano no nome", () => {
    const report = adultReport({
      year: 2026,
      columns,
      groups: [
        { key: "a", title: "Alcateia", fill: "#FFFC9E", rows: [person("a1", "Beto", ["sim", "nao", "nao"])] },
        {
          key: "o",
          title: "Outros adultos",
          fill: "#93C6FB",
          rows: [person("o1", "Caio", ["sim", "sim", null]), person("o2", "Duda", [null, null, null])],
        },
      ],
      highlightBelow: 50,
    });
    expect(report.parts).toHaveLength(1);
    const [part] = report.parts;
    expect(part.range).toBeNull();
    expect(part.groups.map((g) => [g.title, g.span])).toEqual([
      ["Alcateia", 1],
      ["Outros adultos", 2],
    ]);
    expect(part.people.map((p) => [p.name, p.percent, p.low])).toEqual([
      ["Beto", 33, true],
      ["Caio", 100, false],
      ["Duda", null, false],
    ]);
    expect(part.months.map((m) => [m.label, m.sessions.map((s) => s.dayText)])).toEqual([
      ["março", ["7", ""]],
      ["agosto", ["1"]],
    ]);
    expect(part.months[1].sessions[0].cells.map((c) => [c.text, c.dot])).toEqual([
      ["NÃO", false],
      ["", true],
      ["", true],
    ]);
  });

  it("mais adultos do que cabem: partes seguidas, cada uma com todos os lançamentos", () => {
    const rows = Array.from({ length: MAX_ADULT_COLUMNS + 3 }, (_, i) =>
      person(`p${i}`, `P${i}`, ["sim", "sim", "sim"]),
    );
    const report = adultReport({
      year: 2026,
      columns,
      groups: [{ key: "o", title: "Outros adultos", fill: "#93C6FB", rows }],
      highlightBelow: null,
    });
    expect(report.parts.map((p) => [p.range, p.people.length])).toEqual([
      [`Adultos 1–${MAX_ADULT_COLUMNS} de ${MAX_ADULT_COLUMNS + 3}`, MAX_ADULT_COLUMNS],
      [`Adultos ${MAX_ADULT_COLUMNS + 1}–${MAX_ADULT_COLUMNS + 3} de ${MAX_ADULT_COLUMNS + 3}`, 3],
    ]);
    expect(report.parts[1].months.flatMap((m) => m.sessions)).toHaveLength(3);
  });
});
