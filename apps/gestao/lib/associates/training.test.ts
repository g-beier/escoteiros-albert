import { describe, expect, it } from "vitest";
import {
  actionLate,
  advisorIssues,
  forecastRows,
  groupByAdvisor,
  investment,
  LEVEL_STEPS,
  needColumn,
  actionAchievement,
  lineKey,
  levelShort,
  needLabel,
  parseLevelNeed,
  parseLineKey,
  proposeLines,
  proposeNeeds,
  rowSearchText,
  situationLabel,
  sortLines,
  sortNeeds,
  stepNeedKey,
  stepValue,
  suggestLine,
  trackSteps,
  trackValue,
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
    expect(situationLabel(line("formador", null, 1, 2))).toBe("ECF - curso CNGA-1");
    expect(situationLabel(line("dirigente", null, 0))).toBe("-----");
    expect(needLabel(need("n", { line: "escotista", branch: "senior", level: 2 }))).toBe("INT SÊN");
    expect(needLabel(need("n", { title: "EAD APF" }))).toBe("EAD APF");
  });
  it("trilha: início, curso e nível de cada etapa; o ECF é uma parada só", () => {
    const stops = (l: TrainingLine) => trackSteps(l).map((s) => [s.label, s.detail].filter(Boolean).join(" "));
    expect(stops(line("escotista", "lobinho", 0))).toEqual([
      "início",
      "curso PRE",
      "nível PRE",
      "curso INT",
      "nível INT",
      "curso AVA",
      "nível AVA",
    ]);
    expect(stops(line("formador", null, 0))).toEqual([
      "início",
      "ECF",
      "curso CNGA-1",
      "nível CNGA-1",
      "curso CNGA-2",
      "nível CNGA-2",
    ]);
    expect(trackSteps(line("programa", null, 0)).map((s) => s.value)).toEqual(["0.0", "0.1", "1.0", "1.2", "2.0"]);
  });
  it("trilha: a parada atual e o que já foi cumprido", () => {
    const done = (l: TrainingLine) => trackSteps(l).flatMap((s) => (s.done ? [s.value] : []));
    const partial = line("dirigente", null, 1, 2);
    expect(trackValue(partial)).toBe("1.2");
    expect(done(partial)).toEqual(["0.0", "0.1", "1.0", "1.2"]);
    // curso pulado: o nível Preliminar segue em aberto no meio do caminho
    const skipped = line("dirigente", null, 0, 2);
    expect(trackValue(skipped)).toBe("1.2");
    expect(done(skipped)).toEqual(["0.0", "0.1", "1.2"]);
    // toda parada é um valor possível da própria trilha
    for (const kind of ["dirigente", "formador", "programa"] as const)
      for (const { value } of trackSteps(line(kind, null, 0))) {
        const [completed = 0, course = 0] = value.split(".").map(Number);
        expect(trackValue(line(kind, null, completed, course))).toBe(value);
      }
  });
  it("ordena por ramo, dirigente, formador e programa; cursos em texto no fim", () => {
    const lines = [
      line("programa", null, 1),
      line("dirigente", null, 1),
      line("escotista", "senior", 1),
      line("formador", null, 1),
      line("escotista", "lobinho", 1),
    ];
    expect(sortLines(lines).map(lineKey)).toEqual([
      "escotista:lobinho",
      "escotista:senior",
      "dirigente",
      "formador",
      "programa",
    ]);
    const needs = [
      need("texto b", { title: "EAD B" }),
      need("cnga", { line: "formador", level: 2 }),
      need("texto a", { title: "EAD A" }),
      need("sen ava", { line: "escotista", branch: "senior", level: 3 }),
      need("sen int", { line: "escotista", branch: "senior", level: 2 }),
      need("lob ava", { line: "escotista", branch: "lobinho", level: 3 }),
    ];
    expect(sortNeeds(needs).map((n) => n.id)).toEqual(["lob ava", "sen int", "sen ava", "cnga", "texto b", "texto a"]);
  });
  it("recusa chaves inválidas", () => {
    expect(parseLineKey("dirigente:lobinho")).toBeNull();
    expect(parseLineKey("escotista:adulto")).toBeNull();
    expect(parseLevelNeed("n:formador:4")).toBeNull();
    expect(parseLevelNeed("n:programa:3")).toBeNull();
    expect(parseLevelNeed("n:escotista:lobinho:2")).toEqual({ line: "escotista", branch: "lobinho", level: 2 });
  });
});

describe("escolha do nível em duas partes", () => {
  it("ECF antes dos CNGA, e cada etapa vale um nível só", () => {
    expect(LEVEL_STEPS.map((s) => s.label)).toEqual([
      "Preliminar",
      "Intermediário",
      "Avançado",
      "ECF",
      "CNGA-1",
      "CNGA-2",
      "CNGPE-1",
      "CNGPE-2",
    ]);
    expect(LEVEL_STEPS.filter((s) => s.needsLine).map((s) => s.label)).toEqual(["Intermediário", "Avançado"]);
    for (const step of LEVEL_STEPS) {
      const target = parseLevelNeed(stepNeedKey(step.value, "escotista:lobinho"))!;
      expect(stepValue(target.line, target.level)).toBe(step.value);
      if (target.line && step.line) expect(levelShort(target.line, target.level)).toBe(step.label);
    }
  });
  it("Preliminar não tem linha: vale para todas", () => {
    expect(parseLevelNeed(stepNeedKey("nivel:1", ""))).toEqual({ line: null, branch: null, level: 1 });
    expect(parseLevelNeed("n:dirigente:1")).toBeNull();
    const pre = need("pre", { level: 1 });
    expect(needLabel(pre)).toBe("PRE");
    expect(needColumn(pre)).toBe(1);
    expect(sortNeeds([need("int", { line: "dirigente", level: 2 }), pre])[0]).toBe(pre);
    const done = actionAchievement(action({ line: null }));
    const lines = [line("escotista", "lobinho", 0, 1), line("dirigente", null, 2), line("programa", null, 0)];
    expect(proposeLines(lines, done)).toEqual([line("escotista", "lobinho", 1), lines[1], lines[2]]);
    expect(proposeNeeds([pre, need("int", { line: "dirigente", level: 2 })], done, "Concluir")).toEqual(["pre"]);
  });
  it("Intermediário e Avançado pedem a linha/ramo; ECF e cursos nacionais, não", () => {
    expect(stepNeedKey("nivel:2", "")).toBe("");
    expect(stepNeedKey("nivel:2", "dirigente")).toBe("n:dirigente:2");
    expect(stepNeedKey("formador:1", "")).toBe("n:formador:1");
    expect(stepNeedKey("", "dirigente")).toBe("");
  });
  it("sugere a linha só quando não há dúvida", () => {
    const lines = [line("escotista", "lobinho", 1), line("dirigente", null, 2)];
    expect(suggestLine(lines, "nivel:2")).toBe("escotista:lobinho");
    expect(suggestLine(lines, "nivel:3")).toBe("");
    expect(suggestLine(lines, "formador:1")).toBe("");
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
  it("em escotista vale o nível de qualquer ramo; o de dirigente não serve", () => {
    const scouter = adult("p", { advisorId: "x", lines: [line("escotista", "escoteiro", 2)] });
    expect(advisorIssues(scouter, map(adult("x", { lines: [line("escotista", "lobinho", 3)] })))).toEqual([]);
    expect(advisorIssues(scouter, map(adult("x", { lines: [line("escotista", "lobinho", 1)] })))).toEqual([
      "apf_nivel",
    ]);
    expect(advisorIssues(scouter, map(adult("x", { lines: [line("dirigente", null, 3)] })))).toEqual(["apf_nivel"]);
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
      line("formador", null, 0, 2),
    ]);
    expect(proposeLines([], { type: "curso", course: { category: "ecf", line: null, branch: null } })).toEqual([
      line("formador", null, 1),
    ]);
    // o ECF não tem nível a concluir: participar resolve a necessidade
    expect(
      proposeNeeds(
        [need("ecf", { line: "formador", level: 1 }), need("cnga", { line: "formador", level: 2 })],
        { type: "curso", course: { category: "ecf", line: null, branch: null } },
        "Encontro regional",
      ),
    ).toEqual(["ecf"]);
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
  it("a busca acha pelo nome, pelo apelido e pelo curso ou ação", () => {
    const [byAction, byCourse] = forecastRows(
      [course({ title: "CT Mística", people: [person("b", { nickname: "Beto" })] })],
      [action({ nickname: "Aninha" })],
      "2027-01-01",
    ).map(rowSearchText);
    expect(byAction).toContain("Adulto a Aninha Encaminhar");
    expect(byCourse).toBe("Adulto b Beto CT Mística");
  });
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
