import { describe, expect, it } from "vitest";
import { addMonths, monthRange, saturdays, shortRange } from "@/lib/tasks/dates";
import { joinPt, originsLabel, parseOrigins } from "@/lib/tasks/labels";
import type { TaskCheck } from "@/lib/tasks/model";
import {
  defaultMonth,
  indexChecks,
  missingMonths,
  rowsFor,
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

  it("em maio mostra fevereiro a abril como histórico e maio como atual", () => {
    const index = indexChecks([check({ period: "2027-02-01", value: "ok", note: "local visitado" })]);
    expect(visibleIn(agg, "2027-05-01", index, plan)).toBe(true);
    expect(visibleIn(agg, "2027-06-01", index, plan)).toBe(false);
    expect(visibleIn(agg, "2027-01-01", index, plan)).toBe(false);
    const rows = rowsFor(agg, "2027-05-01", index, plan);
    expect(rows.map((r) => [r.period, r.current, r.check?.value ?? null])).toEqual([
      ["2027-02-01", false, "ok"],
      ["2027-03-01", false, null],
      ["2027-04-01", false, null],
      ["2027-05-01", true, null],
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

describe("contínua, por seção e única", () => {
  it("contínua: só os meses marcados, até o mês da página", () => {
    const task = { ...base, cadence: "continua" as const, months: [5, 3, 4] };
    const rows = rowsFor(task, "2027-04-01", indexChecks([]), plan);
    expect(rows.map((r) => r.period)).toEqual(["2027-03-01", "2027-04-01"]);
    expect(visibleIn(task, "2027-02-01", indexChecks([]), plan)).toBe(false);
    expect(visibleIn(task, "2027-09-01", indexChecks([]), plan)).toBe(true);
  });

  it("por seção: aparece até todas as seções terem data", () => {
    const task = { ...base, cadence: "por_secao" as const, sectionIds: ["a", "b"] };
    const half = indexChecks([check({ sectionId: "a", doneOn: "2027-04-04" })]);
    expect(visibleIn(task, "2027-08-01", half, plan)).toBe(true);
    expect(rowsFor(task, "2027-08-01", half, plan)).toHaveLength(2);
    const all = indexChecks([
      check({ sectionId: "a", doneOn: "2027-04-04" }),
      check({ sectionId: "b", doneOn: "2027-06-11" }),
    ]);
    expect(visibleIn(task, "2027-06-01", all, plan)).toBe(true);
    expect(visibleIn(task, "2027-07-01", all, plan)).toBe(false);
    expect(taskState(task, all, plan, "2027-07-01")).toBe("feita");
  });

  it("única: atrasada depois do prazo, some depois de feita", () => {
    const task = { ...base, cadence: "unica" as const, startsOn: "2027-04-01", dueOn: "2027-05-10" };
    expect(taskState(task, indexChecks([]), plan, "2027-05-11")).toBe("atrasada");
    expect(visibleIn(task, "2027-07-01", indexChecks([]), plan)).toBe(true);
    const done = indexChecks([check({ value: "ok", doneOn: "2027-05-08" })]);
    expect(visibleIn(task, "2027-05-01", done, plan)).toBe(true);
    expect(visibleIn(task, "2027-06-01", done, plan)).toBe(false);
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
