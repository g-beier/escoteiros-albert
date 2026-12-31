import { describe, expect, it } from "vitest";
import type { TaskCheck } from "@/lib/tasks/model";
import { indexChecks, type Task } from "@/lib/tasks/periods";
import { carriedDate, carriedToReview, openCells, progress, yearResult } from "@/lib/tasks/year-end";

const plan = { startsOn: "2026-11-01", year: 2027 };
const task = (t: Partial<Task>): Task => ({
  id: "t1",
  cadence: "unica",
  startsOn: null,
  dueOn: null,
  months: [],
  sectionIds: [],
  eventStartsOn: null,
  eventEndsOn: null,
  planYear: 2027,
  ...t,
});
const marks = (...list: Partial<TaskCheck>[]) =>
  indexChecks(
    list.map((c) => ({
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
    })),
  );

describe("resultado da ação no ano", () => {
  const once = task({ kind: "mes", dueOn: "2027-03-31", dueKind: "mes" });
  const monthly = task({ kind: "continua", cadence: "continua", months: [3, 4, 5] });

  it("em aberto enquanto há caixa sem resposta; NÃO responde", () => {
    expect(yearResult(once, marks(), plan)).toBe("em_aberto");
    expect(yearResult(once, marks({ value: "nao" }), plan)).toBe("nao_feita");
    expect(yearResult(once, marks({ value: "ok" }), plan)).toBe("feita");
    expect(yearResult(once, marks({ doneOn: "2027-03-02" }), plan)).toBe("feita");
  });
  it("só a observação, ou a data prevista que não se confirmou, não responde", () => {
    expect(yearResult(once, marks({ note: "ligar" }), plan)).toBe("em_aberto");
    expect(yearResult(once, marks({ doneOn: "2027-12-20", planned: true }), plan)).toBe("em_aberto");
  });
  it("a contínua pede todos os meses, também os que não chegaram", () => {
    const some = marks({ period: "2027-03-01", value: "ok" }, { period: "2027-04-01", value: "nao" });
    expect(openCells(monthly, some, plan).map((cell) => cell.period)).toEqual(["2027-05-01"]);
    const all = marks(
      { period: "2027-03-01", value: "ok" },
      { period: "2027-04-01", value: "nao" },
      { period: "2027-05-01", value: "na" },
    );
    expect(yearResult(monthly, all, plan)).toBe("em_parte");
    expect(progress(monthly, all, plan)).toEqual({ done: 2, total: 3 });
  });
  it("por seção, uma caixa por seção", () => {
    const bySection = task({ kind: "mes", dueOn: "2027-03-31", dueKind: "mes", unit: "secao", sectionIds: ["a", "b"] });
    expect(openCells(bySection, marks({ sectionId: "a", value: "ok" }), plan)).toEqual([
      { taskId: "t1", period: null, stageId: null, sectionId: "b", associateId: null, month: "2027-03-01" },
    ]);
  });
  it("a preparação está feita com o mês do evento feito", () => {
    const event = task({
      kind: "evento",
      cadence: "mensal",
      startsOn: "2027-03-01",
      eventStartsOn: "2027-05-08",
    });
    expect(yearResult(event, marks({ period: "2027-05-01", value: "ok" }), plan)).toBe("feita");
    expect(openCells(event, marks({ period: "2027-04-01", value: "ok" }), plan)).toHaveLength(2);
    expect(yearResult({ ...event, eventOutcome: "cancelado" }, marks(), plan)).toBe("cancelada");
  });
});

describe("data do evento no ano seguinte", () => {
  const date = (startsOn: string, special?: string) =>
    carriedDate({ title: special ?? "Acampamento", startsOn, commemorative: special !== undefined }, 2027, 2028);
  it("mesmo dia da semana na mesma posição do mês, a definir", () => {
    expect(date("2027-05-08")).toEqual({ startsOn: "2028-05-13", pending: true });
    // 5º sábado: vale o último
    expect(date("2027-05-29")).toEqual({ startsOn: "2028-05-27", pending: true });
  });
  it("a transição fica no ano anterior ao novo", () => {
    expect(date("2026-11-14")).toEqual({ startsOn: "2027-11-13", pending: true });
  });
  it("data especial fixa: o mesmo dia, certa, também a que caiu num domingo", () => {
    expect(date("2027-09-07", "Independência")).toEqual({ startsOn: "2028-09-07", pending: false });
    expect(date("2027-08-01", "Dia do Escotismo")).toEqual({ startsOn: "2028-08-01", pending: false });
    expect(date("2027-12-05", "Dia Internacional do Voluntariado")).toEqual({ startsOn: "2028-12-05", pending: false });
    // no dia de um feriado móvel do ano de origem, a fixa continua fixa
    expect(date("2027-03-26", "Aniversário do distrito")).toEqual({ startsOn: "2028-03-26", pending: false });
  });
  it("data especial móvel: calculada para o ano novo", () => {
    expect(date("2027-02-06", "Carnaval")).toEqual({ startsOn: "2028-02-26", pending: false });
    expect(date("2027-02-08", "Carnaval")).toEqual({ startsOn: "2028-02-28", pending: false });
    expect(date("2027-03-26", "Sexta-Feira da Paixão")).toEqual({ startsOn: "2028-04-14", pending: false });
    expect(date("2027-03-28", "Páscoa")).toEqual({ startsOn: "2028-04-16", pending: false });
    expect(date("2027-05-27", "Corpus Christi")).toEqual({ startsOn: "2028-06-15", pending: false });
    expect(date("2027-05-09", "Dia das Mães")).toEqual({ startsOn: "2028-05-14", pending: false });
    expect(date("2027-08-08", "Dia dos Pais")).toEqual({ startsOn: "2028-08-13", pending: false });
  });
  it("móvel fora do dia esperado, e 29 de fevereiro: a definir", () => {
    expect(date("2027-04-03", "Páscoa").pending).toBe(true);
    expect(date("2027-05-08", "Dia das Mães").pending).toBe(true);
    expect(carriedDate({ title: "Bissexto", startsOn: "2028-02-29", commemorative: true }, 2028, 2029)).toEqual({
      startsOn: "2029-02-28",
      pending: true,
    });
  });
});

describe("evento trazido para revisar", () => {
  const review = (title: string, commemorative: boolean, pending = false) =>
    carriedToReview({ title, commemorative }, pending);
  it("os do grupo e de outros órgãos sempre; data especial só na dúvida", () => {
    expect(review("Acampamento", false)).toBe(true);
    expect(review("Natal", true)).toBe(false);
    expect(review("58 Anos do GEAS", true)).toBe(true);
    expect(review("Páscoa", true, true)).toBe(true);
  });
});
