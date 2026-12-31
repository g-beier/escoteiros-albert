import { describe, expect, it } from "vitest";
import { addMonths, fromToday, longDates, monthRange, monthsLabel, saturdays, shortRange } from "@/lib/tasks/dates";
import { joinPt, originNameIssue, originsLabel, parseOrigins, sectionFill, serviceResolver } from "@/lib/tasks/labels";
import { AREA_COLOR_FILL, type TaskCheck, type TaskPlan, type TaskRow } from "@/lib/tasks/model";
import { cellText, monthBlocks, monthCard, monthsWithActions } from "@/lib/tasks/monthly";
import {
  defaultMonth,
  indexChecks,
  missingMonths,
  openSince,
  taskDate,
  taskGrid,
  taskState,
  trackedMonths,
  visibleIn,
} from "@/lib/tasks/periods";

const plan = { startsOn: "2026-11-01", year: 2027 };
const base = {
  id: "t1",
  startsOn: null as string | null,
  dueOn: null as string | null,
  months: [] as number[],
  sectionIds: [] as string[],
  eventStartsOn: null as string | null,
  eventEndsOn: null as string | null,
  planYear: 2027,
  planStatus: "rascunho" as const,
};
const check = (c: Partial<TaskCheck>): TaskCheck => ({
  taskId: "t1",
  period: null,
  stageId: null,
  sectionId: null,
  associateId: null,
  value: null,
  doneOn: null,
  note: null,
  markedOn: "2027-01-01",
  ...c,
});

describe("datas", () => {
  it("soma meses atravessando o ano", () => {
    expect(addMonths("2026-11-01", 3)).toBe("2027-02-01");
    expect(addMonths("2027-01-01", -1)).toBe("2026-12-01");
    expect(monthRange("2026-11-15", "2027-01-02")).toEqual(["2026-11-01", "2026-12-01", "2027-01-01"]);
  });
  it("formata como o Doc 04", () => {
    expect(shortRange("2027-01-16", "2027-01-17")).toBe("16-17.1");
    expect(shortRange("2027-01-30")).toBe("30.1");
    expect(shortRange("2027-01-28", "2027-02-12")).toBe("28.1-12.2");
    expect(shortRange("2026-11-30", null, 2027)).toBe("30.11.26");
    expect(shortRange("2027-04-04")).toBe("4.4");
  });
  it("datas por extenso no cartão do evento", () => {
    const one = (startsOn: string, endsOn: string | null = null) => ({ startsOn, endsOn });
    expect(longDates([one("2027-02-20")], 2027)).toBe("Sábado, 20 de fevereiro");
    expect(longDates([one("2026-12-12")], 2027)).toBe("Sábado, 12 de dezembro de 2026");
    expect(longDates([one("2027-05-01", "2027-05-02")], 2027)).toBe("1º e 2 de maio");
    expect(longDates([one("2027-01-25", "2027-01-29")], 2027)).toBe("25 a 29 de janeiro");
    expect(longDates([one("2027-03-18", "2027-04-09")], 2027)).toBe("18 de março a 9 de abril");
    expect(longDates([one("2027-03-13"), one("2027-03-20")], 2027)).toBe("13 ou 20 de março");
    expect(longDates([one("2027-04-29"), one("2027-05-06")], 2027)).toBe("29 de abril ou 6 de maio");
  });
  it("distância até o evento", () => {
    const from = (start: string, end?: string) => fromToday("2027-03-10", start, end);
    expect(from("2027-03-01")).toBe("já passou");
    expect(from("2027-03-01", "2027-03-10")).toBe("em andamento");
    expect([from("2027-03-10"), from("2027-03-11"), from("2027-03-23")]).toEqual(["hoje", "amanhã", "em 13 dias"]);
    expect(from("2027-03-31")).toBe("em 3 semanas");
  });
  it("lista os sábados do ano", () => {
    const days = saturdays(2026);
    expect(days[0]).toBe("2026-01-03");
    expect(days).toHaveLength(52);
  });
});

describe("rótulos", () => {
  it("junta como a planilha", () => {
    expect(joinPt(["Presidente", "DME", "chefias"])).toBe("Presidente, DME e chefias");
    expect(joinPt(["DME"])).toBe("DME");
  });
  it("lê e mostra origens", () => {
    const origins = parseOrigins("(069-070-071); calendário; Doc01; 59");
    expect(origins).toEqual([
      { kind: "indicador", code: "069" },
      { kind: "indicador", code: "070" },
      { kind: "indicador", code: "071" },
      { kind: "outra", name: "calendário" },
      { kind: "outra", name: "Doc01" },
      { kind: "indicador", code: "059" },
    ]);
    expect(
      originsLabel([
        { kind: "outra", name: "Calendário" },
        { kind: "indicador", code: "069", merged: ["070", "071"] },
        { kind: "indicador", code: "059" },
      ]),
    ).toBe("(069-070-071) · (059) · Calendário");
  });
  it("vírgula e hífen só separam indicadores: o nome da origem fica inteiro", () => {
    expect(parseOrigins("Assembleia, 2ª reunião; Pré-Indaba; 59, 60")).toEqual([
      { kind: "outra", name: "Assembleia, 2ª reunião" },
      { kind: "outra", name: "Pré-Indaba" },
      { kind: "indicador", code: "059" },
      { kind: "indicador", code: "060" },
    ]);
    expect(originNameIssue("Assembleia")).toBeNull();
    for (const name of ["059", "g1", "Um; dois", "(outros)"]) expect(originNameIssue(name)).not.toBeNull();
  });
});

const today = "2027-05-15";

describe("sem data fixa feita uma vez: meses marcados no lugar do prazo", () => {
  const task = { ...base, kind: "sem_data", cadence: "unica", months: [3, 6] } as const;
  const action = { ...task, months: [...task.months] };
  const months = monthRange("2026-11-01", "2027-12-01");
  const visible = (checks: Map<string, TaskCheck>) => months.filter((m) => visibleIn(action, m, checks, plan));

  it("prazo = fim do último mês marcado", () => {
    expect(taskDate(action)).toBe("2027-06-30");
    expect(taskDate({ ...action, months: [] })).toBe("2027-12-31");
  });

  it("feita em março: aparece só em março", () => {
    const checks = indexChecks([check({ value: "ok", markedOn: "2027-03-10" })]);
    expect(visible(checks)).toEqual(["2027-03-01"]);
  });

  it("pendente: segue nos meses seguintes, em aberto entre os marcados e atrasada depois do último", () => {
    const checks = indexChecks([check({ value: "nao" })]);
    expect(visible(checks)).toEqual(monthRange("2027-03-01", "2027-12-01"));
    expect(openSince(action, checks, plan, "2027-04-15")).toBe("2027-03-01");
    expect(taskState(action, checks, plan, "2027-04-15")).toBe("em_dia");
    expect(taskGrid(action, "2027-04-01", checks, plan, "2027-04-15").cells[0][0].late).toBe(false);
    expect(missingMonths(action, checks, plan, "2027-04-15")).toEqual(["2027-03-01"]);
    expect(taskState(action, checks, plan, "2027-06-30")).toBe("em_dia");
    expect(taskState(action, checks, plan, "2027-07-01")).toBe("atrasada");
    const july = taskGrid(action, "2027-07-01", checks, plan, "2027-07-01");
    expect(july.columns).toHaveLength(1);
    expect(july.cells[0][0]).toMatchObject({ late: true, check: { value: "nao" } });
  });

  it("antes do primeiro mês marcado não aparece nem fica em aberto", () => {
    expect(visible(new Map()).includes("2027-02-01")).toBe(false);
    expect(openSince(action, new Map(), plan, "2027-03-20")).toBeNull();
  });

  it("feita em maio, depois de passar março: aparece de março a maio", () => {
    const checks = indexChecks([check({ value: "ok", markedOn: "2027-05-08" })]);
    expect(visible(checks)).toEqual(["2027-03-01", "2027-04-01", "2027-05-01"]);
  });

  it("feita antes do primeiro mês marcado: aparece no primeiro, como feita", () => {
    const checks = indexChecks([check({ value: "ok", doneOn: "2027-01-20" })]);
    expect(visible(checks)).toEqual(["2027-03-01"]);
    expect(taskState(action, checks, plan, today)).toBe("feita");
  });

  it("sem meses = todos os meses do ano do plano (a transição de novembro fica de fora)", () => {
    const all = { ...action, months: [] };
    expect(months.filter((m) => visibleIn(all, m, new Map(), plan))).toEqual(monthRange("2027-01-01", "2027-12-01"));
  });

  it("ignora a data do evento ligado", () => {
    const linked = { ...action, months: [11], eventStartsOn: "2027-10-20" };
    expect(taskDate(linked)).toBe("2027-11-30");
    expect(taskState(linked, new Map(), plan, "2027-11-30")).toBe("em_dia");
  });

  it("rótulo dos meses", () => {
    expect(monthsLabel([3, 6])).toBe("mar, jun");
    expect(monthsLabel([2, 3, 4, 8])).toBe("fev-abr, ago");
    expect(monthsLabel([])).toBe("");
    expect(monthsLabel([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe("");
  });
});

describe("acompanhamento mensal", () => {
  const sectionTask: TaskRow = {
    ...base,
    planId: "plan",
    title: "Ação por seção",
    short: null,
    eventId: null,
    eventTitle: null,
    eventShort: null,
    eventTheme: null,
    eventRegistrationUntil: null,
    eventOrganizerId: null,
    dateText: null,
    remindDays: null,
    notes: null,
    position: 0,
    createdBy: null,
    stages: [],
    dueKind: "dia",
    people: [],
    mine: false,
    pendingFields: [],
    eventPendingFields: [],
    eventAlternatives: [],
    eventParts: [],
    toReview: false,
    kind: "sem_data",
    cadence: "unica",
    unit: "secao",
    sectionIds: ["pioneiro", "senior", "escoteiro", "lobinho", "filhote"],
    groupLine: true,
    responsibles: [],
    origins: [],
  };

  it("exibe as seções na ordem dos ramos e mantém as marcas nas linhas corretas", () => {
    const card = monthCard({
      task: sectionTask,
      month: "2027-05-01",
      checks: indexChecks([check({ sectionId: "senior", value: "ok" })]),
      plan,
      today,
      sectionName: (branch) => branch,
      branchOf: (branch) => branch,
    });

    expect(card.rows.filter((row) => row.sectionId).map((row) => row.sectionId)).toEqual([
      "filhote",
      "lobinho",
      "escoteiro",
      "senior",
      "pioneiro",
    ]);
    expect(card.cells[card.rows.findIndex((row) => row.sectionId === "senior")][0].text).toBe("OK");
  });

  it("usa azul na linha Grupo e aplica a cor escolhida sem alterar as seções", () => {
    const options = {
      task: sectionTask,
      month: "2027-05-01",
      checks: indexChecks([]),
      plan,
      today,
      sectionName: (branch: string) => branch,
      branchOf: (branch: string) => branch,
    };
    const defaults = monthCard(options);
    const customized = monthCard({ ...options, groupRowColor: "verde" });
    expect(defaults.rows.at(-1)).toMatchObject({ label: "Grupo", fill: AREA_COLOR_FILL.azul });
    expect(customized.rows.at(-1)).toMatchObject({ label: "Grupo", fill: AREA_COLOR_FILL.verde });
    expect(customized.rows.slice(0, -1)).toEqual(defaults.rows.slice(0, -1));
  });

  it("ação de evento com cor: a grade usa a cor do evento, menos nas linhas das seções", () => {
    const options = {
      task: { ...sectionTask, kind: "evento" as const, eventColor: "lilas" as const },
      month: "2027-05-01",
      checks: indexChecks([]),
      plan,
      today,
      sectionName: (branch: string) => branch,
      branchOf: (branch: string) => branch,
    };
    const card = monthCard({ ...options, groupRowColor: "verde" });
    expect(card.rows.at(-1)).toMatchObject({ label: "Grupo", fill: AREA_COLOR_FILL.lilas });
    expect(card.rows.slice(0, -1).map((row) => row.fill)).toEqual(
      card.rows.slice(0, -1).map((row) => sectionFill(row.sectionId)),
    );
    // sem cor no evento, fica como antes
    expect(monthCard({ ...options, task: { ...options.task, eventColor: null } }).rows.at(-1)?.fill).toBe(
      AREA_COLOR_FILL.azul,
    );
  });

  it("seção de serviço: cada coluna com a cor da seção do seu mês; o cabeçalho segue o mês da página", () => {
    const areas = [
      { id: "ar-sen", name: "Tropa Sênior", short: "Tropa Sênior", color: null, sectionId: "senior" },
      { id: "ar-lob", name: "Alcateia", short: "Alcateia", color: null, sectionId: "lobinho" },
    ];
    const service = serviceResolver(
      [
        { planId: "plan", month: "2027-02-01", serviceSectionId: "senior" },
        { planId: "plan", month: "2027-03-01", serviceSectionId: "lobinho" },
      ],
      areas,
    );
    const task: TaskRow = {
      ...sectionTask,
      cadence: "continua",
      kind: "continua",
      unit: "grupo",
      sectionIds: [],
      groupLine: false,
      months: [2, 3, 4],
      responsibles: [
        {
          associateId: null,
          areaId: null,
          service: true,
          label: "Seção de serviço",
          name: "Seção de serviço",
          color: null,
          sectionId: null,
        },
      ],
    };
    const options = {
      task,
      checks: new Map(),
      plan,
      today,
      sectionName: (b: string) => b,
      branchOf: (b: string) => b,
      service,
    };
    const year = monthCard({ ...options, month: "2027-12-01", serviceLabel: false });
    expect(year.responsible).toBe("Seção de serviço");
    expect(year.columns.map((c) => [c.sub, c.fill])).toEqual([
      ["Tropa Sênior", sectionFill("senior")],
      ["Alcateia", sectionFill("lobinho")],
      [undefined, undefined],
    ]);
    const march = monthCard({ ...options, month: "2027-03-01" });
    expect(march.responsible).toBe("Alcateia");
    expect(march.columns[0].fill).toBe(sectionFill("senior"));
  });

  it("usa apelido ou primeiro nome e a cor da seção nas linhas nominais", () => {
    const branches = new Map([
      ["a", "lobinho"],
      ["b", "escoteiro"],
    ]);
    const card = monthCard({
      task: {
        ...sectionTask,
        unit: "pessoa",
        people: [
          { associateId: "a", name: "Ana Silva", nickname: "  Aninha  " },
          { associateId: "b", name: "Bruno Souza", nickname: null },
          { associateId: "c", name: "Clara Santos", nickname: "  " },
        ],
      },
      month: "2027-05-01",
      checks: indexChecks([check({ associateId: "b", value: "ok" })]),
      plan,
      today,
      sectionName: (id) => id,
      branchOf: () => null,
      scouterBranchOf: (id) => branches.get(id) ?? null,
    });
    expect(card.rows.map((row) => [row.label, row.fill])).toEqual([
      ["Aninha", sectionFill("lobinho")],
      ["Bruno", sectionFill("escoteiro")],
      ["Clara", null],
    ]);
    expect(card.cells[1][0].text).toBe("OK");
  });

  it("reúne ações do plano do ano e da transição no mesmo mês civil", () => {
    const plans: TaskPlan[] = [
      { ...plan, id: "plan", title: "Plano 2027", status: "aprovado", notes: null },
      { ...plan, id: "next", year: 2028, startsOn: "2027-12-01", title: "Plano 2028", status: "rascunho", notes: null },
    ];
    const tasks: TaskRow[] = [
      { ...sectionTask, cadence: "mensal", startsOn: "2027-12-01", dueOn: "2027-12-20" },
      { ...sectionTask, id: "t2", planId: "next", planYear: 2028, cadence: "mensal", dueOn: "2028-01-20" },
    ];
    const checks = [check({ taskId: "t2", period: "2027-12-01", sectionId: "senior", value: "ok" })];

    expect(monthsWithActions(tasks, checks, plans)).toEqual(["2027-12-01", "2028-01-01"]);
    const cards = monthBlocks({
      tasks,
      checks,
      plans,
      month: "2027-12-01",
      today,
      sectionName: (id) => id,
      branchOf: (id) => id,
    }).flatMap((block) => block.cards);
    expect(cards.map((card) => card.task.planYear)).toEqual([2027, 2028]);
    expect(cards[1].columns[0].label).toBe("DEZ/27");
    expect(cards[1].cells[cards[1].rows.findIndex((row) => row.sectionId === "senior")][0].text).toBe("OK");
  });

  it("inclui todos os meses aplicáveis e as etapas futuras nas grades anuais", () => {
    const month = "2027-12-01";
    const options = {
      month,
      checks: indexChecks([]),
      plan,
      today,
      sectionName: (id: string) => id,
      branchOf: (id: string) => id,
    };
    const recurring = monthCard({ ...options, task: { ...sectionTask, cadence: "continua", months: [2, 6, 11] } });
    expect(recurring.columns.map((column) => column.period)).toEqual(["2027-02-01", "2027-06-01", "2027-11-01"]);
    const stages = [
      { id: "first", label: "Escolha", startsOn: "2027-01-01", endsOn: "2027-06-01" },
      { id: "last", label: "Realização", startsOn: "2027-11-01", endsOn: month },
    ];
    const staged = monthCard({ ...options, task: { ...sectionTask, cadence: "etapas", stages } });
    expect(staged.columns.map((column) => column.stageId)).toEqual(["first", "last"]);
  });

  const agg = {
    ...base,
    cadence: "mensal" as const,
    startsOn: "2027-02-01",
    eventStartsOn: "2027-05-01",
    eventEndsOn: "2027-05-02",
  };

  it("acompanha do início ao mês do evento", () => {
    expect(trackedMonths(agg, plan)).toEqual(["2027-02-01", "2027-03-01", "2027-04-01", "2027-05-01"]);
  });

  it("em maio: colunas de fevereiro a maio, maio é a atual", () => {
    const index = indexChecks([check({ period: "2027-02-01", value: "ok", note: "local visitado" })]);
    expect(visibleIn(agg, "2027-05-01", index, plan)).toBe(true);
    expect(visibleIn(agg, "2027-06-01", index, plan)).toBe(false);
    expect(visibleIn(agg, "2027-01-01", index, plan)).toBe(false);
    const grid = taskGrid(agg, "2027-05-01", index, plan, today);
    expect(grid.columns.map((c) => [c.key, c.current])).toEqual([
      ["2027-02-01", false],
      ["2027-03-01", false],
      ["2027-04-01", false],
      ["2027-05-01", true],
    ]);
    expect(grid.cells[0].map((c) => [c.check?.value ?? null, c.late])).toEqual([
      ["ok", false],
      [null, true],
      [null, true],
      [null, false],
    ]);
  });

  it("acusa mês passado sem marca e fica feita com OK no mês da data", () => {
    const index = indexChecks([check({ period: "2027-02-01", value: "ok" })]);
    expect(missingMonths(agg, index, plan, "2027-04-10")).toEqual(["2027-03-01"]);
    expect(taskState(agg, index, plan, "2027-04-10")).toBe("sem_marca");
    const done = indexChecks([check({ period: "2027-05-01", value: "ok" })]);
    expect(taskState(agg, done, plan, "2027-06-10")).toBe("feita");
    // "Feita em" sem OK também conta
    const dated = indexChecks([check({ period: "2027-05-01", value: null, doneOn: "2027-05-10" })]);
    expect(taskState(agg, dated, plan, "2027-05-12")).toBe("feita");
    const no = indexChecks([check({ period: "2027-05-01", value: "nao" })]);
    expect(taskState(agg, no, plan, "2027-05-12")).not.toBe("feita");
  });

  it("sem início, começa no início do plano (transição)", () => {
    expect(trackedMonths({ ...agg, startsOn: "2026-01-01" }, plan)[0]).toBe("2026-11-01");
  });
});

describe("contínua", () => {
  const task = { ...base, cadence: "continua" as const, months: [2, 3, 4, 5] };
  it("só os meses que se aplicam viram coluna; os outros não ficam pendentes", () => {
    const grid = taskGrid(task, "2027-03-01", indexChecks([]), plan, "2027-03-15");
    expect(grid.columns.map((c) => c.key)).toEqual(["2027-02-01", "2027-03-01"]);
    expect(taskGrid(task, "2027-12-01", indexChecks([]), plan, "2027-12-15").columns).toHaveLength(4);
    expect(missingMonths(task, indexChecks([]), plan, "2027-03-15")).toEqual(["2027-02-01"]);
    expect(visibleIn(task, "2027-01-01", indexChecks([]), plan)).toBe(false);
    expect(visibleIn(task, "2027-09-01", indexChecks([]), plan)).toBe(true);
  });
  it("por seção com a linha do grupo: uma linha por seção e a do grupo", () => {
    const bySection = { ...task, unit: "secao" as const, sectionIds: ["a", "b"], groupLine: true };
    const grid = taskGrid(
      bySection,
      "2027-02-01",
      indexChecks([check({ period: "2027-02-01", sectionId: "a", value: "ok" })]),
      plan,
      "2027-02-15",
    );
    expect(grid.rows.map((r) => r.sectionId)).toEqual(["a", "b", null]);
    expect(grid.cells.map((row) => row[0].done)).toEqual([true, false, false]);
  });
});

const semesters = [
  { id: "s1", label: "1º semestre", startsOn: "2027-01-01", endsOn: "2027-07-01" },
  { id: "s2", label: "2º semestre", startsOn: "2027-08-01", endsOn: "2027-12-01" },
];

describe("etapas, única por seção e nominal", () => {
  it("semestres por seção: uma coluna por etapa, cada uma um campo", () => {
    const task = {
      ...base,
      cadence: "etapas" as const,
      stages: semesters,
      unit: "secao" as const,
      sectionIds: ["a", "b"],
    };
    const index = indexChecks([check({ stageId: "s1", sectionId: "a", doneOn: "2027-04-04" })]);
    const grid = taskGrid(task, "2027-12-01", index, plan, "2027-09-01");
    expect(grid.columns.map((c) => c.stageId)).toEqual(["s1", "s2"]);
    // 1º semestre encerrado: a seção b sem data está atrasada; a seção a, feita
    expect(grid.cells.map((row) => [row[0].done, row[0].late])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(taskState(task, index, plan, "2027-09-01")).toBe("atrasada");
  });

  it("a etapa só aparece a partir do mês em que começa", () => {
    const task = { ...base, cadence: "etapas" as const, stages: semesters, unit: "grupo" as const };
    const none = indexChecks([]);
    expect(taskGrid(task, "2027-03-01", none, plan, "2027-03-01").columns.map((c) => c.stageId)).toEqual(["s1"]);
    expect(taskGrid(task, "2027-08-01", none, plan, "2027-08-01").columns.map((c) => c.stageId)).toEqual(["s1", "s2"]);
  });

  it("duas etapas com a mesma janela têm marcas separadas", () => {
    const stages = [
      { id: "e", label: "Escolha", startsOn: "2027-01-01", endsOn: "2027-07-01" },
      { id: "r", label: "Realização", startsOn: "2027-01-01", endsOn: "2027-07-01" },
    ];
    const task = { ...base, cadence: "etapas" as const, stages, unit: "grupo" as const };
    const index = indexChecks([check({ stageId: "e", value: "ok" })]);
    const grid = taskGrid(task, "2027-05-01", index, plan, "2027-05-01");
    expect(grid.cells[0].map((c) => c.check?.value ?? null)).toEqual(["ok", null]);
  });

  it("primeiro semestre: fica até o fim do semestre mesmo feito, e some depois", () => {
    const task = {
      ...base,
      cadence: "etapas" as const,
      stages: [semesters[0]],
      unit: "secao" as const,
      sectionIds: ["a", "b"],
    };
    const all = indexChecks([
      check({ stageId: "s1", sectionId: "a", doneOn: "2027-04-04" }),
      check({ stageId: "s1", sectionId: "b", doneOn: "2027-06-11" }),
    ]);
    expect(visibleIn(task, "2027-06-01", all, plan)).toBe(true);
    expect(visibleIn(task, "2027-07-01", all, plan)).toBe(true);
    expect(visibleIn(task, "2027-08-01", all, plan)).toBe(false);
    expect(taskState(task, all, plan, "2027-07-01")).toBe("feita");
  });

  it("etapa fev-mar: aparece em fevereiro e em março, mesmo com tudo OK em fevereiro", () => {
    const task = {
      ...base,
      cadence: "etapas" as const,
      stages: [{ id: "fm", label: "fev-mar", startsOn: "2027-02-01", endsOn: "2027-03-01" }],
      unit: "grupo" as const,
    };
    const done = indexChecks([check({ stageId: "fm", value: "ok", doneOn: "2027-02-10" })]);
    expect(visibleIn(task, "2027-01-01", done, plan)).toBe(false);
    expect(visibleIn(task, "2027-02-01", done, plan)).toBe(true);
    expect(visibleIn(task, "2027-03-01", done, plan)).toBe(true);
    expect(visibleIn(task, "2027-04-01", done, plan)).toBe(false);
    // sem marca, segue aparecendo depois do fim (atrasada)
    expect(visibleIn(task, "2027-04-01", indexChecks([]), plan)).toBe(true);
  });

  it("até abril, uma vez por seção: atrasa só a seção sem data", () => {
    const task = {
      ...base,
      cadence: "unica" as const,
      dueOn: "2027-04-30",
      unit: "secao" as const,
      sectionIds: ["a", "b"],
    };
    const index = indexChecks([check({ sectionId: "a", doneOn: "2027-02-21" })]);
    const grid = taskGrid(task, "2027-05-01", index, plan, "2027-05-02");
    expect(grid.columns).toHaveLength(1);
    expect(grid.cells.map((row) => row[0].late)).toEqual([false, true]);
    expect(visibleIn(task, "2027-08-01", index, plan)).toBe(true);
  });

  it("nominal: uma linha por pessoa acompanhada", () => {
    const task = {
      ...base,
      cadence: "unica" as const,
      dueOn: "2027-05-20",
      unit: "pessoa" as const,
      people: [
        { associateId: "p1", name: "Pessoa Um", nickname: null },
        { associateId: "p2", name: "Pessoa Dois", nickname: "Dois" },
      ],
    };
    const index = indexChecks([check({ associateId: "p1", value: "ok", doneOn: "2027-05-01" })]);
    const grid = taskGrid(task, "2027-05-01", index, plan, "2027-05-10");
    expect(grid.rows.map((r) => r.associateId)).toEqual(["p1", "p2"]);
    expect(grid.cells.map((row) => row[0].done)).toEqual([true, false]);
  });

  it("ação do mês: só no mês dela, atrasada depois se não feita", () => {
    const task = { ...base, cadence: "unica" as const, dueOn: "2027-04-30", dueKind: "mes" as const };
    expect(visibleIn(task, "2027-03-01", indexChecks([]), plan)).toBe(false);
    expect(visibleIn(task, "2027-04-01", indexChecks([]), plan)).toBe(true);
    expect(taskState(task, indexChecks([]), plan, "2027-05-02")).toBe("atrasada");
    const done = indexChecks([check({ value: "ok", doneOn: "2027-04-10" })]);
    expect(visibleIn(task, "2027-05-01", done, plan)).toBe(false);
  });

  it("OK sem data: some depois do mês em que foi marcado, sem data na célula", () => {
    const task = { ...base, cadence: "unica" as const, dueOn: "2027-04-30", dueKind: "mes" as const };
    const late = indexChecks([check({ value: "ok", markedOn: "2027-06-03" })]);
    expect(visibleIn(task, "2027-06-01", late, plan)).toBe(true);
    expect(visibleIn(task, "2027-07-01", late, plan)).toBe(false);
    expect(cellText({ check: check({ value: "ok", markedOn: "2027-06-03" }), na: false })).toBe("OK");
  });
});

describe("mês padrão", () => {
  it("fica dentro do plano", () => {
    expect(defaultMonth(plan, "2026-10-05")).toBe("2026-11-01");
    expect(defaultMonth(plan, "2027-03-05")).toBe("2027-03-01");
    expect(defaultMonth(plan, "2028-01-05")).toBe("2027-12-01");
  });
});

describe("cancelada", () => {
  const months = monthRange("2026-11-01", "2027-12-01");
  const shown = (task: Parameters<typeof visibleIn>[0]) =>
    months.filter((month) => visibleIn(task, month, new Map(), plan)).map((month) => Number(month.slice(5, 7)));
  const single = { ...base, kind: "mes", cadence: "unica", dueKind: "mes", dueOn: "2027-03-31" } as const;

  it("sai das pendências: sem atraso, sem meses a marcar", () => {
    expect(taskState(single, new Map(), plan, today)).toBe("atrasada");
    const cancelled = { ...single, outcome: "cancelada", outcomeOn: "2027-02-10" } as const;
    expect(taskState(cancelled, new Map(), plan, today)).toBe("cancelada");
    const grid = taskGrid(cancelled, "2027-12-01", new Map(), plan, today);
    expect(grid.cells.flat().some((cell) => cell.late)).toBe(false);
    const continuous = { ...base, kind: "continua", cadence: "continua", months: [1, 2, 3, 4, 5, 6] } as const;
    const list = { ...continuous, months: [...continuous.months] };
    expect(missingMonths(list, new Map(), plan, today).length).toBeGreaterThan(0);
    expect(missingMonths({ ...list, outcome: "cancelada", outcomeOn: "2027-03-10" }, new Map(), plan, today)).toEqual(
      [],
    );
  });

  it("fica no mês dela e não passa adiante", () => {
    expect(shown(single)).toContain(12);
    expect(shown({ ...single, outcome: "cancelada", outcomeOn: "2027-02-10" })).toEqual([3]);
    // cancelada depois do prazo: aparece até o mês em que isso foi decidido
    expect(shown({ ...single, outcome: "cancelada", outcomeOn: "2027-05-02" })).toEqual([3, 4, 5]);
  });

  it("contínua: até o mês do cancelamento", () => {
    const task = { ...base, kind: "continua", cadence: "continua", months: [2, 3, 4, 5, 6] } as const;
    expect(shown({ ...task, months: [...task.months], outcome: "cancelada", outcomeOn: "2027-04-20" })).toEqual([
      2, 3, 4,
    ]);
  });

  it("a ação de um evento segue o evento", () => {
    const task = {
      ...base,
      kind: "evento",
      cadence: "mensal",
      startsOn: "2027-02-01",
      eventStartsOn: "2027-04-10",
    } as const;
    expect(taskState({ ...task, eventOutcome: "cancelado" }, new Map(), plan, today)).toBe("cancelada");
    expect(taskState({ ...task, eventOutcome: "realizado" }, new Map(), plan, today)).not.toBe("cancelada");
  });
});
