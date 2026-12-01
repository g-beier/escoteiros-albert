import { describe, expect, it } from "vitest";
import type { EventRow, Organizer, TaskRow } from "@/lib/tasks/model";
import { columnOf, monthNotes, monthSpans, packLanes, timelineColumns, timelineRows } from "@/lib/tasks/timeline";

const organizer = (id: string, position: number, commemorative = false): Organizer => ({
  id,
  name: id,
  short: null,
  external: false,
  position,
  leadMonths: 2,
  commemorative,
});
const event = (id: string, startsOn: string, endsOn: string | null = null, organizerId = "geas"): EventRow => ({
  id,
  planId: "p",
  planYear: 2027,
  organizerId,
  organizerName: organizerId,
  organizerShort: null,
  external: false,
  organizerPosition: 0,
  title: `Evento ${id}`,
  short: id.toUpperCase(),
  startsOn,
  endsOn,
  timeText: null,
  location: null,
  theme: null,
  highlight: false,
  registrationUntil: null,
  link: null,
  attendance: false,
  notes: null,
  createdBy: null,
  sectionIds: [],
});

const plan = { year: 2027, startsOn: "2026-11-01" };

describe("colunas", () => {
  const columns = timelineColumns(plan);
  it("começa na semana de 1º de novembro do ano anterior e vai até dezembro", () => {
    expect(columns[0].saturday).toBe("2026-10-31");
    expect(columns[columns.length - 1]).toEqual({ saturday: "2028-01-01", month: "2027-12-01" });
    // cada sábado no seu mês, como na planilha: 02/01 em janeiro, 01/05 em maio
    expect(columns.find((c) => c.saturday === "2027-01-02")?.month).toBe("2027-01-01");
    expect(columns.find((c) => c.saturday === "2027-05-01")?.month).toBe("2027-05-01");
    expect(monthSpans(columns)[0]).toEqual({ month: "2026-11-01", start: 0, span: 5 });
    expect(timelineColumns({ year: 2027, startsOn: "2026-09-01" })[0].saturday).toBe("2026-09-05");
    expect(timelineColumns(plan, 2)[0].saturday).toBe("2027-07-03");
    expect(timelineColumns(plan, 1).at(-1)).toEqual({ saturday: "2027-07-03", month: "2027-06-01" });
  });
  it("semana de segunda a domingo: sábado e domingo na mesma coluna", () => {
    const sat = columnOf(columns, "2027-01-16");
    expect(columnOf(columns, "2027-01-17")).toBe(sat);
    expect(columnOf(columns, "2027-01-11")).toBe(sat);
    expect(columnOf(columns, "2027-01-10")).toBe(sat! - 1);
    expect(columnOf(columns, "2026-10-20")).toBeNull();
  });
});

describe("faixas", () => {
  it("itens que não se encostam dividem a faixa", () => {
    const lanes = packLanes([
      { id: "a", from: 0, end: 2 },
      { id: "b", from: 2, end: 4 },
      { id: "c", from: 3, end: 5 },
    ]);
    expect(lanes.map((l) => l.map((i) => i.id))).toEqual([["a", "c"], ["b"]]);
  });

  it("evento com preparação começa na preparação; agrupa por órgão na ordem", () => {
    const columns = timelineColumns(plan);
    const jan = columnOf(columns, "2027-01-02")!;
    const prep = {
      id: "t1",
      kind: "preparacao",
      eventId: "cde",
      startsOn: "2026-12-01",
      responsibles: [{ label: "DME" }],
    } as unknown as TaskRow;
    const rows = timelineRows({
      columns,
      organizers: [organizer("dir", 1), organizer("geas", 0)],
      events: [event("cde", "2027-01-25", "2027-01-29"), event("fax", "2027-02-20", null, "dir")],
      tasks: [prep],
    });
    expect(rows.map((r) => r.organizer.id)).toEqual(["dir", "geas"]);
    const cde = rows.find((r) => r.organizer.id === "geas")!.lanes[0][0];
    // preparação desde dezembro (na margem); CDE de segunda 25 a sexta 29.01 numa coluna
    expect(cde.from).toBe(columnOf(columns, "2026-12-01"));
    expect([cde.start, cde.end, cde.blockStart, cde.prepLabel, cde.prepStartsOn]).toEqual([
      jan + 4,
      jan + 4,
      jan + 4,
      "DME",
      "2026-12-01",
    ]);
    // nome longo sem preparação: o bloco cresce para a esquerda e o item começa antes
    const fax = rows.find((r) => r.organizer.id === "dir")!.lanes[0][0];
    expect(fax.blockStart).toBe(fax.end);
  });
});

describe("bloco do evento", () => {
  it("nome maior que o evento: o bloco cresce para a esquerda, alinhado na data", () => {
    const columns = timelineColumns(plan);
    const long = { ...event("agg", "2027-05-01", "2027-05-02"), short: null, title: "Acampamento Geral de Grupo" };
    const [row] = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [long], tasks: [] });
    const item = row.lanes[0][0];
    expect(item.end - item.blockStart + 1).toBe(3); // 26 caracteres = 3 colunas
    expect(item.from).toBe(item.blockStart);
    expect(item.start).toBe(item.end);
  });
});

describe("tachado e ações do mês", () => {
  const columns = timelineColumns(plan);
  it("passado tachado, menos datas comemorativas", () => {
    const rows = timelineRows({
      columns,
      organizers: [organizer("geas", 0), organizer("datas", 1, true)],
      events: [event("cde", "2027-01-25"), event("natal", "2026-12-25", null, "datas"), event("agg", "2027-05-01")],
      tasks: [],
      today: "2027-02-10",
    });
    const items = rows.flatMap((r) => r.lanes.flat());
    expect(Object.fromEntries(items.map((i) => [i.id, i.struck]))).toEqual({ cde: true, natal: false, agg: false });
  });

  it("asteriscos por mês para eventos com ações ligadas a indicadores; ações do mês sem asterisco", () => {
    const linked = (id: string, eventId: string) =>
      ({
        id,
        title: `Ação ${id}`,
        eventId,
        origins: [{ kind: "indicador", code: "127" }],
        dueKind: "dia",
        dueOn: null,
      }) as unknown as TaskRow;
    const monthTask = {
      id: "m",
      title: "Fichas médicas",
      eventId: null,
      origins: [],
      dueKind: "mes",
      dueOn: "2027-05-31",
    } as unknown as TaskRow;
    const { notes, marks } = monthNotes({
      months: ["2027-05-01"],
      events: [event("a", "2027-05-09"), event("b", "2027-05-16")],
      tasks: [linked("x", "a"), linked("y", "b"), monthTask],
      today: "2027-05-12",
      label: () => ({ responsible: "DME", origin: "(127)" }),
    });
    expect(Object.fromEntries(marks)).toEqual({ a: "*", b: "**" });
    expect(notes.get("2027-05-01")!.map((n) => [n.mark, n.title, n.struck])).toEqual([
      ["*", "Ação x", true],
      ["**", "Ação y", false],
      ["", "Fichas médicas", false],
    ]);
  });
});
