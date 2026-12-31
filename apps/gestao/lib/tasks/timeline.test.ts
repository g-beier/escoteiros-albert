import { describe, expect, it } from "vitest";
import { pendingLabel, taskPendingFields, type EventRow, type Organizer, type TaskRow } from "@/lib/tasks/model";
import {
  agendaMonths,
  columnOf,
  monthBands,
  monthNotes,
  monthSpans,
  packLanes,
  timelineColumns,
  timelineRows,
  superSaturdays,
} from "@/lib/tasks/timeline";
import { optionsLabel } from "@/lib/tasks/dates";
import { eventDatesLabel, sectionFill } from "@/lib/tasks/labels";
import { FILL_COLOR_HEX as AREA_COLOR_FILL } from "@geas/ui/lib/fill-colors";

const organizer = (id: string, position: number, commemorative = false): Organizer => ({
  id,
  name: id,
  short: null,
  external: false,
  position,
  commemorative,
  courses: false,
});
const event = (id: string, startsOn: string, endsOn: string | null = null, organizerId = "geas"): EventRow => ({
  id,
  planId: "p",
  planYear: 2027,
  planStatus: "rascunho",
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
  superSaturday: false,
  registrationUntil: null,
  link: null,
  notes: null,
  createdBy: null,
  sectionIds: [],
  pendingFields: [],
  alternatives: [],
  parts: [],
  toReview: false,
  outcome: null,
  color: null,
  holiday: false,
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
      origins: [],
    } as unknown as TaskRow;
    const rows = timelineRows({
      columns,
      organizers: [organizer("dir", 1), organizer("geas", 0)],
      events: [event("cde", "2027-01-25", "2027-01-29"), event("fax", "2027-02-20", null, "dir")],
      tasks: [prep],
    });
    expect(rows.map((r) => r.organizer.id)).toEqual(["dir", "geas"]);
    const cde = rows.find((r) => r.organizer.id === "geas")!.lanes[0][0];
    // preparação desde dezembro (na margem); CDE de segunda 25 (sábado mais próximo: 23) a sexta 29: o bloco e o nome
    // ficam só na semana do início
    expect(cde.from).toBe(columnOf(columns, "2026-12-01"));
    expect(cde.label).toBe("25-29 – CDE");
    expect([cde.start, cde.end, cde.blockStart, cde.prepLabel, cde.prepStartsOn]).toEqual([
      jan + 3,
      jan + 3,
      jan + 3,
      "DME",
      "2026-12-01",
    ]);
    const fax = rows.find((r) => r.organizer.id === "dir")!.lanes[0][0];
    expect(fax.blockStart).toBe(fax.end);
  });
});

describe("cor do evento", () => {
  const columns = timelineColumns(plan);
  const dme = { label: "DME", color: "azul", sectionId: null };
  const cla = { label: "Clã", color: null, sectionId: "sec-cla" };
  const chefe = { label: "Chefe", color: null, sectionId: null, associateId: "chefe" };
  const fillOf = (responsibles: unknown[], color: EventRow["color"] = null) => {
    const prep = {
      id: "t",
      kind: "evento",
      eventId: "mut",
      startsOn: "2027-01-01",
      responsibles,
      origins: [],
    } as unknown as TaskRow;
    const [row] = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [{ ...event("mut", "2027-03-06"), color }],
      tasks: [prep],
      branchOf: (id) => (id === "sec-cla" ? "pioneiro" : null),
      scouterBranchOf: (id) => (id === "chefe" ? "escoteiro" : null),
    });
    return row.lanes[0][0].fill;
  };

  it("vale o primeiro responsável, na ordem escolhida", () => {
    expect(fillOf([dme, cla])).toBe(AREA_COLOR_FILL.azul);
    expect(fillOf([cla, dme])).toBe(sectionFill("pioneiro"));
    expect(fillOf([chefe, dme])).toBe(sectionFill("escoteiro"));
  });

  it("a cor escolhida no evento vence o responsável", () => {
    expect(fillOf([cla, dme], "lilas")).toBe(AREA_COLOR_FILL.lilas);
  });
});

describe("ações do evento", () => {
  const task = (over: Partial<TaskRow>) =>
    ({ kind: "mes", eventId: "a", responsibles: [], origins: [], ...over }) as TaskRow;
  const itemOf = (tasks: TaskRow[]) =>
    timelineRows({
      columns: timelineColumns(plan),
      organizers: [organizer("geas", 0)],
      events: [event("a", "2027-05-08")],
      tasks,
    })[0]!.lanes.flat()[0]!;
  it("separa a que acompanha das vinculadas, também sem acompanhamento", () => {
    const linked = [task({ id: "t2", title: "Comprar lona" }), task({ id: "t3", title: "De outro", eventId: "b" })];
    const tracking = task({ id: "t1", kind: "evento", title: "Evento a" });
    expect(itemOf([...linked, tracking])).toMatchObject({ prepTaskId: "t1", linkedActions: ["Comprar lona"] });
    expect(itemOf(linked)).toMatchObject({ prepTaskId: null, linkedActions: ["Comprar lona"] });
  });
});

describe("bloco do evento", () => {
  it("nome maior que a semana: na tela fica nela; no PDF avança para a esquerda, alinhado na data", () => {
    const columns = timelineColumns(plan);
    const long = { ...event("agg", "2027-05-01", "2027-05-02"), short: null, title: "Acampamento Geral de Grupo" };
    const input = { columns, organizers: [organizer("geas", 0)], events: [long], tasks: [] };
    const onScreen = timelineRows(input)[0].lanes[0][0];
    expect([onScreen.from, onScreen.blockStart]).toEqual([onScreen.start, onScreen.start]);
    const item = timelineRows({ ...input, wideNames: true })[0].lanes[0][0];
    expect(item.label).toBe("1-2 – Acampamento Geral de Grupo");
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

  it("cancelado: cinza, tachado, sem preparação e nas últimas linhas do órgão", () => {
    const prep = { id: "t", kind: "evento", eventId: "fora", startsOn: "2027-03-01", responsibles: [], origins: [] };
    const cancelled = {
      ...event("fora", "2027-05-01"),
      outcome: "cancelado" as const,
      color: "verde" as const,
      pendingFields: ["data" as const],
      registrationUntil: "2027-04-20",
    };
    const [row] = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [cancelled, event("depois", "2027-09-04")],
      tasks: [prep as unknown as TaskRow],
      today: "2027-02-10",
    });
    expect(row.lanes.map((lane) => lane.map((i) => i.id))).toEqual([["depois"], ["fora"]]);
    const [item] = row.lanes[1];
    expect(item).toMatchObject({ struck: true, hasPrep: false, pending: [], registrationLabel: "", name: "FORA" });
    expect(item.fill).toBe(AREA_COLOR_FILL.cinza);
    expect(item.title).toBe("Evento fora (cancelado)");
  });
  it("cinza é só o cancelado: responsável cinza não pinta o evento", () => {
    const responsibles = [{ label: "X", color: "cinza", sectionId: null }];
    const prep = { id: "t", kind: "evento", eventId: "a", startsOn: null, responsibles, origins: [] };
    const [row] = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [event("a", "2027-05-01")],
      tasks: [prep as unknown as TaskRow],
    });
    expect(row.lanes[0][0].fill).toBe(AREA_COLOR_FILL.azul);
  });

  it("ações do mês; no PDF, também as ligadas a eventos com indicador, com os dias", () => {
    const linked = (id: string, eventId: string, title: string, short: string | null) =>
      ({
        id,
        title,
        short,
        eventId,
        origins: [{ kind: "indicador", code: "127" }],
        responsibles: [],
        dueKind: "dia",
        dueOn: null,
      }) as unknown as TaskRow;
    const monthTask = {
      id: "m",
      kind: "mes",
      title: "Atualizar fichas médicas",
      short: "Fichas médicas",
      eventId: null,
      origins: [],
      responsibles: [{ label: "DME", color: "verde", sectionId: null }],
      dueKind: "mes",
      dueOn: "2027-05-31",
    } as unknown as TaskRow;
    const input = {
      months: ["2027-05-01"],
      events: [event("a", "2027-05-09"), event("b", "2027-05-16")],
      tasks: [
        linked("x", "a", "Evento a", "Outro nome"),
        linked("y", "b", "Preparar materiais", null),
        monthTask,
        { ...monthTask, id: "n", title: "Revisar inventário", short: null },
      ],
      today: "2027-05-12",
      state: () => "em_dia" as const,
    };
    const lines = (eventReferences: boolean) =>
      monthNotes({ ...input, eventReferences })
        .get("2027-05-01")!
        .map((n) => [n.eventDays, n.title, n.struck]);
    expect(lines(false).map(([, title]) => title)).toEqual(["Fichas médicas", "Revisar inventário"]);
    expect(lines(true)).toEqual([
      ["9", "A", true],
      ["16", "Preparar materiais", false],
      ["", "Fichas médicas", false],
      ["", "Revisar inventário", false],
    ]);
    // só a feita é tachada, e vai para o fim; a que passou do mês sem marca fica atrasada; a cor é a do responsável
    const later = monthNotes({
      ...input,
      today: "2027-06-10",
      state: (t) => (t.id === "m" ? "feita" : "atrasada"),
    }).get("2027-05-01")!;
    expect(later.map((n) => [n.title, n.struck, n.late, n.fill])).toEqual([
      ["Revisar inventário", false, true, AREA_COLOR_FILL.verde],
      ["Fichas médicas", true, false, AREA_COLOR_FILL.verde],
    ]);
    // a cor escolhida na ação vale no lugar da do responsável
    const colored = monthNotes({ ...input, tasks: [{ ...monthTask, color: "lilas" }] }).get("2027-05-01")!;
    expect(colored.map((n) => n.fill)).toEqual([AREA_COLOR_FILL.lilas]);
  });
});

describe("pintado e dias no nome (como a planilha)", () => {
  const columns = timelineColumns(plan);
  it("Datas especiais e eventos de fora sem inscritos ficam só no texto", () => {
    const fora = { ...organizer("cursos", 1), external: true };
    const ext = (id: string) => ({ ...event(id, "2027-03-06", null, "cursos"), external: true });
    const prep = {
      id: "t",
      kind: "evento",
      eventId: "comInscritos",
      startsOn: "2027-01-01",
      responsibles: [],
      origins: [],
    };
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

  it("dias sempre antes do nome", () => {
    const label = (startsOn: string, endsOn: string | null = null) =>
      timelineRows({
        columns,
        organizers: [organizer("geas", 0)],
        events: [event("x", startsOn, endsOn)],
        tasks: [],
      })[0].lanes[0][0].label;
    expect(label("2027-05-01")).toBe("1 – X"); // sábado
    expect(label("2027-11-28")).toBe("28 – X"); // domingo
    expect(label("2027-05-01", "2027-05-02")).toBe("1-2 – X"); // fim de semana
    expect(label("2027-08-20", "2027-08-22")).toBe("20-22 – X");
    expect(label("2027-04-29", "2027-05-20")).toBe("29.4-20.5 – X");
  });
});

describe("faixa da seção de serviço", () => {
  it("cada mês leva só a seção de serviço", () => {
    const columns = timelineColumns(plan);
    const bands = monthBands(columns, [{ month: "2027-03-01", serviceSectionId: "cla", notes: null }]);
    const byMonth = new Map(bands.map((b) => [b.month, b]));
    expect(byMonth.get("2027-03-01")).toMatchObject({ serviceSectionId: "cla" });
    expect(byMonth.get("2027-04-01")).toMatchObject({ serviceSectionId: null });
  });
});

describe("a definir", () => {
  it("só os campos marcados: a data do evento e o responsável da ação dele", () => {
    const columns = timelineColumns(plan);
    const cde = { ...event("cde", "2027-05-10", "2027-05-14"), pendingFields: ["data" as const] };
    const prep = {
      id: "t",
      kind: "evento",
      eventId: "cde",
      startsOn: null,
      responsibles: [],
      origins: [],
      pendingFields: ["responsavel"],
    };
    const [row] = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [cde],
      tasks: [prep as unknown as TaskRow],
    });
    expect(row.lanes[0][0].pending).toEqual(["data", "responsavel"]);
    expect([...taskPendingFields({ pendingFields: ["responsavel"], eventPendingFields: ["data"] })]).toEqual([
      "data",
      "responsavel",
    ]);
    expect(pendingLabel(["data", "local", "responsavel"])).toBe("data, local e responsável");
    expect(pendingLabel([])).toBe("");
  });

  it("o tema vai para o cartão do evento", () => {
    const columns = timelineColumns(plan);
    const cde = { ...event("c", "2027-03-30"), theme: "ECA Digital", pendingFields: ["tema" as const] };
    const [row] = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [cde], tasks: [] });
    expect(row.lanes[0][0]).toMatchObject({ theme: "ECA Digital", pending: ["tema"] });
  });
});

describe("datas alternativas", () => {
  it("rótulos como no Doc 04", () => {
    expect(
      optionsLabel([
        { startsOn: "2027-04-17", endsOn: null },
        { startsOn: "2027-04-24", endsOn: null },
      ]),
    ).toBe("17 ou 24.4");
    expect(
      optionsLabel([
        { startsOn: "2027-01-16", endsOn: "2027-01-17" },
        { startsOn: "2027-01-23", endsOn: "2027-01-24" },
      ]),
    ).toBe("16-17 ou 23-24.1");
    expect(
      optionsLabel([
        { startsOn: "2027-04-29", endsOn: null },
        { startsOn: "2027-05-06", endsOn: null },
      ]),
    ).toBe("29.4 ou 6.5");
    expect(optionsLabel([{ startsOn: "2027-04-17", endsOn: null }])).toBe("17.4");
    expect(
      eventDatesLabel({
        startsOn: "2027-04-17",
        endsOn: null,
        alternatives: [{ startsOn: "2027-04-24", endsOn: null }],
      }),
    ).toBe("17 ou 24.4");
  });

  it("alternativa na mesma semana entra nos dias do nome", () => {
    const columns = timelineColumns(plan);
    const pedal = { ...event("p2", "2027-04-17"), alternatives: [{ startsOn: "2027-04-18", endsOn: null }] };
    const [row] = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [pedal], tasks: [] });
    expect(row.lanes[0][0].label).toMatch(/^17 ou 18 – /);
    expect(row.lanes[0][0].alternativeSpans).toEqual([]);
  });

  it("no calendário: nome no bloco da primeira data, só os dias nas outras", () => {
    const columns = timelineColumns(plan);
    const pedal = {
      ...event("pedal", "2027-04-17"),
      title: "Pedal",
      alternatives: [{ startsOn: "2027-04-24", endsOn: null }],
    };
    const [row] = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [pedal], tasks: [] });
    const item = row.lanes[0][0];
    expect(item.label).toMatch(/^17 – /);
    expect(item.alternativeSpans).toEqual([{ start: item.start + 1, days: "ou 24" }]);
    expect(item.end).toBe(item.start + 1);
  });
});

describe("alternativas no mesmo sábado", () => {
  it("viram um bloco só", () => {
    const columns = timelineColumns(plan);
    const cde = {
      ...event("c", "2027-01-25"),
      alternatives: ["2027-01-26", "2027-01-27", "2027-01-28", "2027-01-29"].map((d) => ({
        startsOn: d,
        endsOn: null,
      })),
    };
    const [row] = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [cde], tasks: [] });
    const item = row.lanes[0][0];
    expect(item.label).toMatch(/^25 ou 26 – /);
    expect(item.alternativeSpans).toEqual([{ start: item.start + 1, days: "ou 27, 28, 29" }]);
  });
});

describe("supersábado", () => {
  const month = (m: string, superSaturday: string | null) => ({
    month: m,
    serviceSectionId: null,
    notes: null,
    superSaturday,
  });

  it("destaca o sábado escolhido no mês do plano, com os eventos do grupo que começam nele", () => {
    const columns = timelineColumns(plan);
    const sup = { ...event("s", "2027-03-13"), title: "Acampamento", superSaturday: true };
    const rows = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [sup, event("n", "2027-03-20")],
      tasks: [],
    });
    const months = [month("2027-03-01", "2027-03-13"), month("2027-05-01", "2027-05-08"), month("2027-06-01", null)];
    const supers = superSaturdays(rows, months, columns);
    expect([...supers.entries()].sort(([a], [b]) => a - b)).toEqual([
      [columnOf(columns, "2027-03-13"), ["Acampamento"]],
      [columnOf(columns, "2027-05-08"), []],
    ]);
  });

  it("sem supersábado no mês, nada fica em destaque", () => {
    const columns = timelineColumns(plan);
    const sup = { ...event("s", "2027-03-13"), superSaturday: true };
    const rows = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [sup], tasks: [] });
    expect(superSaturdays(rows, [], columns).size).toBe(0);
  });
});

describe("bloco só no início e partes EAD/Presencial", () => {
  const ead = (startsOn: string, endsOn: string | null) => ({ mode: "ead" as const, startsOn, endsOn, location: "" });
  const pres = (startsOn: string, endsOn: string | null) => ({
    mode: "presencial" as const,
    startsOn,
    endsOn,
    location: "Novo Hamburgo",
  });

  it("evento longo ocupa só a coluna do início; o fim fica no nome", () => {
    const columns = timelineColumns(plan);
    const [row] = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [event("cde", "2027-01-25", "2027-01-29")],
      tasks: [],
    });
    const item = row.lanes[0][0];
    expect(item.label).toBe("25-29 – CDE");
    expect([item.start, item.end]).toEqual([columnOf(columns, "2027-01-25"), columnOf(columns, "2027-01-25")]);
  });

  it("EAD depois presencial: um bloco por parte, cada um com os dias e o nome", () => {
    const columns = timelineColumns(plan);
    const curso = {
      ...event("ct", "2027-02-24", "2027-04-11"),
      short: "CT Gestão",
      parts: [pres("2027-04-10", "2027-04-11"), ead("2027-02-24", "2027-04-03")],
    };
    const [row] = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [curso], tasks: [] });
    const item = row.lanes[0][0];
    expect(item.label).toBe("24.2-3.4 – CT Gestão");
    expect(item.start).toBe(columnOf(columns, "2027-02-24"));
    const col = columnOf(columns, "2027-04-10")!;
    expect(item.partSpans).toEqual([{ start: col, days: "10-11", textStart: col }]);
    // no PDF o texto da parte avança para a esquerda, sem passar do bloco anterior
    const [wide] = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [curso],
      tasks: [],
      wideNames: true,
    });
    expect(wide.lanes[0][0].partSpans[0].textStart).toBe(col - 2);
    expect(item.end).toBe(col);
  });

  it("presencial depois EAD também", () => {
    const columns = timelineColumns(plan);
    const curso = {
      ...event("cb", "2027-05-08", "2027-06-17"),
      short: "CT Mística",
      parts: [pres("2027-05-08", "2027-05-09"), ead("2027-05-15", "2027-06-17")],
    };
    const [row] = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [curso], tasks: [] });
    expect(row.lanes[0][0].label).toBe("8-9 – CT Mística");
    expect(row.lanes[0][0].partSpans.map((p) => p.days)).toEqual(["15.5-17.6"]);
  });

  it("rótulo de datas das partes", () => {
    expect(
      eventDatesLabel(
        {
          startsOn: "2027-02-24",
          endsOn: "2027-04-11",
          parts: [ead("2027-02-24", "2027-04-03"), pres("2027-04-10", "2027-04-11")],
        },
        2027,
      ),
    ).toBe("EAD 24.2-3.4 · Pres. 10-11.4");
  });
});

describe("encaixe nos vãos", () => {
  const part = (mode: "ead" | "presencial", startsOn: string, endsOn: string | null) => ({
    mode,
    startsOn,
    endsOn,
    location: "",
  });

  it("curso com partes: vai da primeira à última, supersábado só no sábado do mês", () => {
    const columns = timelineColumns(plan);
    const curso = {
      ...event("m", "2027-01-10", "2027-05-23"),
      short: "CT Mística",
      superSaturday: true,
      parts: [part("ead", "2027-01-10", "2027-02-20"), part("presencial", "2027-05-22", "2027-05-23")],
    };
    const rows = timelineRows({ columns, organizers: [organizer("geas", 0)], events: [curso], tasks: [] });
    const item = rows[0].lanes[0][0];
    expect(item.start).toBe(columnOf(columns, "2027-01-10"));
    expect(item.end).toBe(columnOf(columns, "2027-05-22"));
    // 20.2 é o supersábado do mês e só o fim da parte EAD: destaca o dia sem o nome do curso
    const months = [{ month: "2027-02-01", serviceSectionId: null, notes: null, superSaturday: "2027-02-20" }];
    expect([...superSaturdays(rows, months, columns).entries()]).toEqual([[columnOf(columns, "2027-02-20"), []]]);
  });

  it("evento longo sem partes continua numa semana só", () => {
    const columns = timelineColumns(plan);
    const [row] = timelineRows({
      columns,
      organizers: [organizer("geas", 0)],
      events: [event("acamp", "2027-03-01", "2027-03-31")],
      tasks: [],
    });
    expect(row.lanes[0][0].end).toBe(row.lanes[0][0].start);
  });

  it("outro evento encaixa no vão entre as partes de um curso", () => {
    const columns = timelineColumns(plan);
    const fora = { ...organizer("cursos", 0), external: true };
    // CT Gestão (só texto): textos em fevereiro e em abril; um evento de março cabe no vão
    const gestao = {
      ...event("g", "2027-02-24", "2027-04-11", "cursos"),
      short: "CT G",
      external: true,
      parts: [part("ead", "2027-02-24", "2027-04-08"), part("presencial", "2027-04-10", "2027-04-11")],
    };
    const marco = { ...event("x", "2027-03-20", null, "cursos"), short: "X", external: true };
    const [row] = timelineRows({ columns, organizers: [fora], events: [gestao, marco], tasks: [] });
    expect(row.lanes).toHaveLength(1);
    expect(row.lanes[0].map((i) => i.id).sort()).toEqual(["g", "x"]);
  });

  it("e não encaixa quando um texto colide", () => {
    expect(
      packLanes([
        {
          id: "a",
          from: 0,
          end: 10,
          segments: [
            [0, 1],
            [9, 10],
          ] as [number, number][],
        },
        { id: "b", from: 9, end: 9 },
        { id: "c", from: 4, end: 5 },
      ]).map((lane) => lane.map((i) => i.id)),
    ).toEqual([["a", "c"], ["b"]]);
  });
});

describe("prazo de inscrição", () => {
  const columns = timelineColumns(plan);
  const itemOf = (e: EventRow, today?: string) =>
    timelineRows({ columns, organizers: [organizer("geas", 0)], events: [e], tasks: [], today })[0].lanes[0][0];
  const curso = { ...event("curso", "2027-05-15"), registrationUntil: "2027-04-20" };

  it("fica no texto da faixa e some depois do prazo; só no PDF conta no espaço do nome", () => {
    const item = itemOf(curso, "2027-04-20");
    expect(item.registrationLabel).toBe("inscr. até 20.4");
    expect(item.blockStart).toBe(item.start);
    expect(itemOf(curso, "2027-04-21").registrationLabel).toBe("");
    const wide = (e: EventRow) =>
      timelineRows({ columns, organizers: [organizer("geas", 0)], events: [e], tasks: [], wideNames: true })[0]
        .lanes[0][0].blockStart;
    expect(wide(curso)).toBeLessThan(wide({ ...curso, registrationUntil: null }));
  });
});

describe("preparação oculta e lista do celular", () => {
  const columns = timelineColumns(plan);
  const prep = (eventId: string) =>
    ({
      id: `t-${eventId}`,
      kind: "evento",
      eventId,
      startsOn: "2027-01-01",
      responsibles: [{ label: "DME" }],
      origins: [
        { kind: "indicador", code: "127" },
        { kind: "outra", name: "Calendário" },
      ],
    }) as unknown as TaskRow;
  const input = {
    columns,
    organizers: [organizer("geas", 0)],
    events: [event("b", "2027-06-12"), event("a", "2027-03-06")],
    tasks: [prep("a"), prep("b")],
  };

  it("sem a preparação os eventos dividem a linha; o cartão mantém quem prepara e os indicadores", () => {
    expect(timelineRows(input)[0].lanes).toHaveLength(2);
    const [row] = timelineRows({ ...input, hidePreparation: true });
    expect(row.lanes).toHaveLength(1);
    expect(row.lanes[0][0]).toMatchObject({
      hasPrep: false,
      prepLabel: "DME",
      prepStartsOn: "2027-01-01",
      origin: "(127) · Calendário",
    });
  });
  it("lista por mês em ordem de data; o que começou antes do período entra no primeiro mês", () => {
    const half = timelineColumns(plan, 2);
    const rows = timelineRows({
      ...input,
      columns: half,
      events: [event("fim", "2027-08-07"), event("longo", "2027-06-28", "2027-07-04"), event("jul", "2027-07-03")],
      tasks: [],
    });
    const agenda = agendaMonths(half, rows, [], new Map());
    expect(agenda.slice(0, 2).map((m) => [m.month, m.items.map((i) => i.id)])).toEqual([
      ["2027-07-01", ["longo", "jul"]],
      ["2027-08-01", ["fim"]],
    ]);
  });
});
