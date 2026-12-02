import { describe, expect, it } from "vitest";
import type { EventRow, Organizer, TaskRow } from "@/lib/tasks/model";
import { columnOf, monthNotes, monthSpans, packLanes, timelineColumns, timelineRows } from "@/lib/tasks/timeline";

const organizer = (id: string, position: number, commemorative = false): Organizer => ({
  id,
  name: id,
  short: null,
  external: false,
  position,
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
  it("do primeiro sábado de novembro do ano anterior ao último de dezembro, cada sábado no próprio mês", () => {
    // 31.10 é de outubro: não entra em novembro
    expect(columns[0]).toEqual({ saturday: "2026-11-07", month: "2026-11-01" });
    expect(columns[columns.length - 1]).toEqual({ saturday: "2027-12-25", month: "2027-12-01" });
    expect(columns.every((c) => c.saturday.slice(0, 7) === c.month.slice(0, 7))).toBe(true);
    expect(monthSpans(columns)[0]).toEqual({ month: "2026-11-01", start: 0, span: 4 });
    expect(timelineColumns({ year: 2027, startsOn: "2026-09-01" })[0].saturday).toBe("2026-09-05");
    expect(timelineColumns(plan, 2)[0].saturday).toBe("2027-07-03");
    expect(timelineColumns(plan, 1).at(-1)).toEqual({ saturday: "2027-06-26", month: "2027-06-01" });
  });
  it("nas bordas, o dia cujo sábado mais próximo é de fora fica na primeira ou na última coluna", () => {
    expect(columnOf(columns, "2026-11-01")).toBe(0); // domingo, sábado mais próximo 31.10
    expect(columnOf(columns, "2026-11-03")).toBe(0);
    expect(columnOf(columns, "2026-10-31")).toBeNull();
    expect(columnOf(columns, "2027-12-31")).toBe(columns.length - 1); // sexta, sábado mais próximo 1º.1
    expect(columnOf(columns, "2028-01-01")).toBeNull();
    const first = timelineColumns(plan, 1);
    expect(columnOf(first, "2027-06-30")).toBe(first.length - 1);
    expect(columnOf(first, "2027-07-01")).toBeNull();
  });
  it("cada data no sábado mais próximo: domingo a terça no anterior, quarta a sexta no seguinte", () => {
    const sat = columnOf(columns, "2027-01-16");
    expect(columnOf(columns, "2027-01-17")).toBe(sat); // domingo
    expect(columnOf(columns, "2027-01-19")).toBe(sat); // terça
    expect(columnOf(columns, "2027-01-13")).toBe(sat); // quarta antes
    expect(columnOf(columns, "2027-01-12")).toBe(sat! - 1); // terça antes
    expect(columnOf(columns, "2027-01-20")).toBe(sat! + 1); // quarta depois
    // Dia do Fundador, segunda 22.2: no sábado 20.2, não no 27.2
    expect(columns[columnOf(columns, "2027-02-22")!].saturday).toBe("2027-02-20");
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
      kind: "evento",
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
    // preparação desde dezembro (na margem); CDE de segunda 25 (sábado mais próximo: 23) a sexta 29 (sábado 30)
    // ocupa as duas colunas; "25-29 - CDE" (11 caracteres) cabe nelas
    expect(cde.from).toBe(columnOf(columns, "2026-12-01"));
    expect(cde.label).toBe("25-29 - CDE");
    expect([cde.start, cde.end, cde.blockStart, cde.prepLabel, cde.prepStartsOn]).toEqual([
      jan + 3,
      jan + 4,
      jan + 3,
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
    expect(item.label).toBe("1-2 - Acampamento Geral de Grupo");
    expect(item.end - item.blockStart + 1).toBe(4); // 32 caracteres = 4 colunas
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

describe("pintado e dias no nome (como a planilha)", () => {
  const columns = timelineColumns(plan);
  it("Datas especiais e eventos de fora sem inscritos ficam só no texto", () => {
    const fora = { ...organizer("cursos", 1), external: true };
    const ext = (id: string) => ({ ...event(id, "2027-03-06", null, "cursos"), external: true });
    const prep = { id: "t", kind: "evento", eventId: "comInscritos", startsOn: "2027-01-01", responsibles: [] };
    const rows = timelineRows({
      columns,
      organizers: [organizer("geas", 0), fora, organizer("datas", 2, true)],
      events: [
        event("agg", "2027-05-01"),
        ext("semInscritos"),
        ext("comInscritos"),
        event("natal", "2027-12-25", null, "datas"),
        { ...event("lobinho", "2027-04-17", null, "datas"), sectionIds: ["s1"] },
      ],
      tasks: [prep as unknown as TaskRow],
    });
    const painted = Object.fromEntries(rows.flatMap((r) => r.lanes.flat()).map((i) => [i.id, i.painted]));
    expect(painted).toEqual({ agg: true, semInscritos: false, comInscritos: true, natal: false, lobinho: false });
  });

  it("dias antes do nome, menos no evento de um dia no próprio sábado", () => {
    const label = (startsOn: string, endsOn: string | null = null) =>
      timelineRows({
        columns,
        organizers: [organizer("geas", 0)],
        events: [event("x", startsOn, endsOn)],
        tasks: [],
      })[0].lanes[0][0].label;
    expect(label("2027-05-01")).toBe("X"); // sábado
    expect(label("2027-11-28")).toBe("28 - X"); // domingo
    expect(label("2027-05-01", "2027-05-02")).toBe("1-2 - X"); // fim de semana
    expect(label("2027-08-20", "2027-08-22")).toBe("20-22 - X");
    expect(label("2027-04-29", "2027-05-20")).toBe("29.4-20.5 - X");
  });
});
