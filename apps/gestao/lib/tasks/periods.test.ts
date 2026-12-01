import { describe, expect, it } from "vitest";
import { addMonths, monthRange, saturdays, shortRange } from "@/lib/tasks/dates";
import { joinPt, originsLabel, parseOrigins } from "@/lib/tasks/labels";
import type { TaskCheck } from "@/lib/tasks/model";
import {
  defaultMonth,
  indexChecks,
  missingMonths,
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
};
const check = (c: Partial<TaskCheck>): TaskCheck => ({
  taskId: "t1",
  period: null,
  sectionId: null,
  associateId: null,
  value: null,
  doneOn: null,
  note: null,
  ...c,
});

describe("datas", () => {
  it("soma meses atravessando o ano", () => {
    expect(addMonths("2026-11-01", 3)).toBe("2027-02-01");
    expect(addMonths("2027-01-01", -1)).toBe("2026-12-01");
    expect(monthRange("2026-11-15", "2027-01-02")).toEqual(["2026-11-01", "2026-12-01", "2027-01-01"]);
  });
  it("formata como o Doc 04", () => {
    expect(shortRange("2027-01-16", "2027-01-17")).toBe("16–17.01");
    expect(shortRange("2027-01-30")).toBe("30.01");
    expect(shortRange("2027-01-28", "2027-02-12")).toBe("28.01–12.02");
    expect(shortRange("2026-11-30", null, 2027)).toBe("30.11.26");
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
      { kind: "calendario" },
      { kind: "documento", label: "Doc01" },
      { kind: "indicador", code: "059" },
    ]);
    expect(originsLabel(origins)).toBe("(069-070-071-059) · (calendário) · Doc01");
  });
});

const today = "2027-05-15";

describe("acompanhamento mensal", () => {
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
  });

  it("sem início, começa no início do plano (transição)", () => {
    expect(trackedMonths({ ...agg, startsOn: "2026-01-01" }, plan)[0]).toBe("2026-11-01");
  });
});

describe("contínua", () => {
  const task = { ...base, cadence: "continua" as const, months: [2, 3, 4, 5] };
  it("todos os meses do ano; os não marcados são N/A e não ficam pendentes", () => {
    const grid = taskGrid(task, "2027-03-01", indexChecks([]), plan, "2027-03-15");
    expect(grid.columns.map((c) => [c.key, c.na])).toEqual([
      ["2027-01-01", true],
      ["2027-02-01", false],
      ["2027-03-01", false],
    ]);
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
    expect(grid.cells.map((row) => row[1].done)).toEqual([true, false, false]);
  });
});

describe("semestral, única por seção e nominal", () => {
  it("a cada semestre por seção: duas colunas, cada uma um campo", () => {
    const task = {
      ...base,
      cadence: "semestral" as const,
      semesters: [1, 2] as (1 | 2)[],
      unit: "secao" as const,
      sectionIds: ["a", "b"],
    };
    const index = indexChecks([check({ period: "2027-01-01", sectionId: "a", doneOn: "2027-04-04" })]);
    const grid = taskGrid(task, "2027-12-01", index, plan, "2027-09-01");
    expect(grid.columns.map((c) => c.key)).toEqual(["2027-01-01", "2027-08-01"]);
    // 1º semestre encerrado: a seção b sem data está atrasada; a seção a, feita
    expect(grid.cells.map((row) => [row[0].done, row[0].late])).toEqual([
      [true, false],
      [false, true],
    ]);
    expect(taskState(task, index, plan, "2027-09-01")).toBe("atrasada");
  });

  it("primeiro semestre: some depois que todas as seções marcaram", () => {
    const task = {
      ...base,
      cadence: "semestral" as const,
      semesters: [1] as (1 | 2)[],
      unit: "secao" as const,
      sectionIds: ["a", "b"],
    };
    const all = indexChecks([
      check({ period: "2027-01-01", sectionId: "a", doneOn: "2027-04-04" }),
      check({ period: "2027-01-01", sectionId: "b", doneOn: "2027-06-11" }),
    ]);
    expect(visibleIn(task, "2027-06-01", all, plan)).toBe(true);
    expect(visibleIn(task, "2027-07-01", all, plan)).toBe(false);
    expect(taskState(task, all, plan, "2027-07-01")).toBe("feita");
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
});

describe("mês padrão", () => {
  it("fica dentro do plano", () => {
    expect(defaultMonth(plan, "2026-10-05")).toBe("2026-11-01");
    expect(defaultMonth(plan, "2027-03-05")).toBe("2027-03-01");
    expect(defaultMonth(plan, "2028-01-05")).toBe("2027-12-01");
  });
});

describe("reservas", async () => {
  const { bookingDays, overlaps } = await import("@/lib/tasks/bookings");
  it("mostra sábados, dias de evento e dias reservados", () => {
    const days = bookingDays(
      "2027-05-01",
      [{ startsOn: "2027-05-13", endsOn: "2027-05-14" }],
      [{ bookedOn: "2027-05-20" }],
    );
    expect(days).toEqual([
      "2027-05-01",
      "2027-05-08",
      "2027-05-13",
      "2027-05-14",
      "2027-05-15",
      "2027-05-20",
      "2027-05-22",
      "2027-05-29",
    ]);
  });
  it("horário encostado não sobrepõe; dia todo sobrepõe tudo", () => {
    expect(overlaps({ startsAt: "14:30", endsAt: "15:45" }, { startsAt: "15:45", endsAt: "16:30" })).toBe(false);
    expect(overlaps({ startsAt: "14:30", endsAt: "15:45" }, { startsAt: "15:00", endsAt: "16:30" })).toBe(true);
    expect(overlaps({ startsAt: null, endsAt: null }, { startsAt: "15:00", endsAt: "16:30" })).toBe(true);
  });
});
