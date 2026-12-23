import { describe, expect, it } from "vitest";
import {
  actionLate,
  advisorIssues,
  forecastRows,
  groupByAdvisor,
  investment,
  needLabel,
  parseLevelNeed,
  parseLineKey,
  proposeLines,
  proposeNeeds,
  situationChoices,
  situationLabel,
  statusTotals,
  trainingAlerts,
  type TrainingAction,
  type TrainingAdult,
  type TrainingCourse,
  type TrainingLine,
  type TrainingNeed,
} from "./training";

const line = (
  kind: TrainingLine["line"],
  branch: TrainingLine["branch"],
  completed: number,
  course = 0,
): TrainingLine => ({ line: kind, branch, completed, course });

const adult = (id: string, over: Partial<TrainingAdult> = {}): TrainingAdult => ({
  id,
  name: `Adulto ${id}`,
  nickname: null,
  active: true,
  acting: true,
  registered: true,
  advisorId: null,
  notes: null,
  lines: [],
  needs: [],
  ...over,
});
const map = (...list: TrainingAdult[]) => new Map(list.map((a) => [a.id, a]));

const need = (id: string, over: Partial<TrainingNeed>): TrainingNeed => ({
  id,
  line: null,
  branch: null,
  level: null,
  title: null,
  done: false,
  doneOn: null,
  ...over,
});

const course = (over: Partial<TrainingCourse> = {}): TrainingCourse => ({
  id: "c1",
  title: "Intermediário Dirigente",
  category: "intermediario",
  line: "dirigente",
  branch: null,
  startsOn: "2027-04-10",
  endsOn: "2027-05-13",
  location: null,
  registrationUntil: null,
  datePending: false,
  alternatives: [],
  canceled: false,
  priceCents: 21500,
  people: [],
  ...over,
});
const person = (associateId: string, over: Partial<TrainingCourse["people"][number]> = {}) => ({
  associateId,
  name: `Adulto ${associateId}`,
  nickname: null,
  status: "previsto" as const,
  reason: null,
  funded: false,
  listed: true,
  ...over,
});
const action = (over: Partial<TrainingAction> = {}): TrainingAction => ({
  id: "a1",
  associateId: "a",
  name: "Adulto a",
  nickname: null,
  kind: "concluir",
  title: "Encaminhar conclusão do Preliminar",
  line: "dirigente",
  branch: null,
  level: 1,
  year: 2027,
  month: 3,
  status: "previsto",
  reason: null,
  ...over,
});

describe("situação e necessidades", () => {
  it("escreve como na planilha", () => {
    expect(situationLabel(line("escotista", "lobinho", 1, 2))).toBe("nível PRE - curso INT");
    expect(situationLabel(line("dirigente", null, 0, 1))).toBe("curso PRE");
    expect(situationLabel(line("formador", null, 2))).toBe("nível CNGA-2");
    expect(situationLabel(line("dirigente", null, 0))).toBe("-----");
    expect(needLabel(need("n", { line: "escotista", branch: "senior", level: 2 }))).toBe("INT SÊN");
    expect(needLabel(need("n", { title: "EAD APF" }))).toBe("EAD APF");
  });
  it("oferece a sequência e mantém a situação fora dela", () => {
    expect(situationChoices("programa").map((c) => c.value)).toEqual(["0.0", "0.1", "1.0", "1.2", "2.0"]);
    expect(situationChoices("dirigente", { completed: 0, course: 2 }).at(-1)?.value).toBe("0.2");
  });
  it("recusa chaves inválidas", () => {
    expect(parseLineKey("dirigente:lobinho")).toBeNull();
    expect(parseLineKey("escotista:adulto")).toBeNull();
    expect(parseLevelNeed("n:formador:3")).toBeNull();
    expect(parseLevelNeed("n:escotista:lobinho:2")).toEqual({ line: "escotista", branch: "lobinho", level: 2 });
  });
});

describe("avisos de APF", () => {
  const pupil = adult("p", { advisorId: "x", lines: [line("dirigente", null, 1)] });
  it("sem APF, desligado, sem Preliminar e nível", () => {
    expect(advisorIssues(adult("p"), map())).toEqual(["sem_apf"]);
    expect(advisorIssues(pupil, map(adult("x", { active: false })))).toEqual(["apf_desligado"]);
    expect(advisorIssues(pupil, map())).toEqual(["apf_desligado"]);
    expect(advisorIssues(pupil, map(adult("x", { lines: [line("dirigente", null, 0, 1)] })))).toEqual([
      "apf_sem_preliminar",
    ]);
    expect(advisorIssues(pupil, map(adult("x", { lines: [line("dirigente", null, 1)] })))).toEqual(["apf_nivel"]);
    expect(advisorIssues(pupil, map(adult("x", { lines: [line("escotista", "lobinho", 3)] })))).toEqual(["apf_nivel"]);
    expect(advisorIssues(pupil, map(adult("x", { lines: [line("dirigente", null, 2)] })))).toEqual([]);
  });
  it("no topo da linha, o APF com o mesmo nível atende", () => {
    const top = [line("escotista", "lobinho", 3)];
    expect(advisorIssues(adult("p", { advisorId: "x", lines: top }), map(adult("x", { lines: top })))).toEqual([]);
  });
  it("agrupa por APF, sem APF primeiro, e marca acima da referência", () => {
    const list = [
      adult("x"),
      ...["1", "2", "3", "4", "5"].map((id) => adult(id, { advisorId: "x" })),
      adult("fora", { acting: false, registered: false }),
    ];
    const groups = groupByAdvisor(list);
    expect(groups.map((g) => [g.advisor?.id ?? null, g.adults.length, g.overloaded])).toEqual([
      [null, 1, false],
      ["x", 5, true],
    ]);
  });
});

describe("proposta ao marcar realizado", () => {
  it("curso com linha/ramo só muda a linha dele", () => {
    const lines = [line("escotista", "lobinho", 1), line("dirigente", null, 1)];
    expect(proposeLines(lines, { type: "curso", course: course() })).toEqual([lines[0], line("dirigente", null, 1, 2)]);
  });
  it("Preliminar sem linha vale para as linhas que ainda não o têm", () => {
    const lines = [line("escotista", "lobinho", 0), line("dirigente", null, 2)];
    expect(
      proposeLines(lines, { type: "curso", course: { category: "preliminar", line: null, branch: null } }),
    ).toEqual([line("escotista", "lobinho", 0, 1), lines[1]]);
  });
  it("inclui a linha que faltava e não rebaixa ninguém", () => {
    expect(proposeLines([], { type: "curso", course: { category: "cnga1", line: null, branch: null } })).toEqual([
      line("formador", null, 0, 1),
    ]);
    const top = [line("dirigente", null, 3)];
    expect(proposeLines(top, { type: "curso", course: course() })).toEqual(top);
  });
  it("conclusão vira nível e mantém curso acima", () => {
    const done = { type: "nivel", ref: { line: "dirigente", branch: null }, level: 1 } as const;
    expect(proposeLines([line("dirigente", null, 0, 1)], done)).toEqual([line("dirigente", null, 1)]);
    expect(proposeLines([line("dirigente", null, 0, 2)], done)).toEqual([line("dirigente", null, 1, 2)]);
  });
  it("curso técnico não muda a situação", () => {
    const lines = [line("dirigente", null, 1)];
    expect(proposeLines(lines, { type: "curso", course: { category: "tecnico", line: null, branch: null } })).toBe(
      lines,
    );
  });
  it("necessidades: conclusão baixa a do nível; curso, só a escrita com o nome dele", () => {
    const needs = [
      need("nivel", { line: "dirigente", level: 2 }),
      need("texto", { title: "CT Mística I" }),
      need("feita", { title: "CT Mística I", done: true }),
    ];
    expect(proposeNeeds(needs, { type: "curso", course: course() }, "Intermediário Dirigente")).toEqual([]);
    expect(proposeNeeds(needs, { type: "nada" }, "CT MISTICA I - junho")).toEqual(["texto"]);
    expect(proposeNeeds(needs, { type: "nada" }, "CT Mística II")).toEqual([]);
    expect(
      proposeNeeds(needs, { type: "nivel", ref: { line: "dirigente", branch: null }, level: 2 }, "Concluir"),
    ).toEqual(["nivel"]);
  });
});

describe("ano", () => {
  it("ordena por mês, com o atraso de cada linha", () => {
    const rows = forecastRows(
      [course({ people: [person("b")] })],
      [action(), action({ id: "a2", month: null })],
      "2027-05-14",
    );
    expect(rows.map((r) => [r.key, r.late])).toEqual([
      ["a1", true],
      ["c1:b", true],
      ["a2", false],
    ]);
  });
  it("atraso só depois de acabar o mês ou o ano", () => {
    expect(actionLate(action(), "2027-03-31")).toBe(false);
    expect(actionLate(action(), "2027-04-01")).toBe(true);
    expect(actionLate(action({ month: null }), "2027-12-31")).toBe(false);
    expect(actionLate(action({ month: null }), "2028-01-01")).toBe(true);
    expect(actionLate(action({ status: "realizado" }), "2028-01-01")).toBe(false);
  });
  it("curso cancelado fica fora dos totais, do investimento e dos avisos", () => {
    const courses = [
      course({
        people: [person("a", { funded: true }), person("b", { funded: true, status: "nao_realizado", reason: "x" })],
      }),
      course({ id: "c2", canceled: true, people: [person("a", { funded: true })] }),
      course({ id: "c3", category: "ead", line: null, priceCents: null, people: [person("a", { funded: true })] }),
    ];
    expect(statusTotals(forecastRows(courses, [], "2027-01-01"))).toEqual({
      previsto: 2,
      inscrito: 0,
      realizado: 0,
      nao_realizado: 1,
    });
    const result = investment(courses);
    expect(result.totalCents).toBe(21500);
    expect(result.funded).toBe(2);
    expect(result.missingPrice).toBe(1);
    expect(trainingAlerts([adult("a")], courses, [action()], "2027-06-01")).toEqual({
      withoutAdvisor: 1,
      toConfirm: [{ year: 2027, count: 3 }],
    });
  });
});
