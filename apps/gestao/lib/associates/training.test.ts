import { describe, expect, it } from "vitest";
import {
  advisorIssues,
  groupByAdvisor,
  investment,
  LEVEL_STEPS,
  needColumn,
  lineKey,
  levelShort,
  levelTag,
  needLabel,
  parseLevelNeed,
  parseLineKey,
  chooseValue,
  coursesWithoutPeople,
  groupForecast,
  markDecision,
  monthRows,
  planRows,
  rowMark,
  yearRows,
  rowSearchText,
  situationLabel,
  sortLines,
  stepNeedKey,
  stepValue,
  suggestLine,
  trackSteps,
  trackValue,
  statusTotals,
  trainingAlerts,
  type TrainingAdult,
  type TrainingCourse,
  type TrainingLine,
  type TrainingNeed,
  LINE_CHOICES,
  refTag,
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
  version: "",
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
  month: null,
  courses: [],
  ...over,
});

const course = (over: Partial<TrainingCourse> = {}): TrainingCourse => ({
  id: "c1",
  title: "Intermediário Dirigente",
  short: null,
  startsOn: "2027-04-10",
  endsOn: "2027-05-13",
  location: null,
  registrationUntil: null,
  datePending: false,
  alternatives: [],
  canceled: false,
  tracked: true,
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
/** Necessidade ligada a cursos (ids). */
const linked = (id: string, events: string[], over: Partial<TrainingNeed> = {}) =>
  need(id, { line: "dirigente", level: 2, courses: events.map((eventId) => ({ eventId, reviewed: false })), ...over });

describe("situação e necessidades", () => {
  it("escreve como na planilha", () => {
    expect(situationLabel(line("escotista", "lobinho", 1, 2))).toBe("nível PRE - curso INT");
    expect(situationLabel(line("dirigente", null, 0, 1))).toBe("curso PRE");
    expect(situationLabel(line("formador", null, 1, 2))).toBe("ECF - curso CNGA-1");
    expect(situationLabel(line("dirigente", null, 0))).toBe("-----");
    expect(needLabel(need("n", { line: "escotista", branch: "senior", level: 2 }))).toBe("INT SÊN");
    expect(needLabel(need("n", { title: "EAD APF" }))).toBe("EAD APF");
  });
  it("ponto mais alto da situação: o curso feito acima do nível concluído vem antes dele", () => {
    expect(levelTag(line("escotista", "pioneiro", 1, 2))).toBe("curso INT");
    expect(levelTag(line("escotista", "pioneiro", 2))).toBe("INT");
    expect(levelTag(line("dirigente", null, 0, 1))).toBe("curso PRE");
    expect(levelTag(line("formador", null, 0, 1))).toBe("ECF");
    expect(levelTag(line("formador", null, 1, 2))).toBe("curso CNGA-1");
    expect(levelTag(line("dirigente", null, 0))).toBe("-----");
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
  it("Gestor Institucional: igual ao de Programa, sem ECF", () => {
    expect(trackSteps(line("institucional", null, 0)).map((s) => s.value)).toEqual(["0.0", "0.1", "1.0", "1.2", "2.0"]);
    expect(situationLabel(line("institucional", null, 1, 2))).toBe("nível CNGI-1 - curso CNGI-2");
    expect(needLabel(need("n", { line: "institucional", level: 1 }))).toBe("CNGI-1");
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
    for (const kind of ["dirigente", "formador", "programa", "institucional"] as const)
      for (const { value } of trackSteps(line(kind, null, 0))) {
        const [completed = 0, course = 0] = value.split(".").map(Number);
        expect(trackValue(line(kind, null, completed, course))).toBe(value);
      }
  });
  it("siglas de todas as linhas", () => {
    expect(LINE_CHOICES.map(refTag)).toEqual(["LOB", "ESC", "SÊN", "PIO", "DIR", "GA", "GP", "GI"]);
  });
  it("ordena por ramo, dirigente e as de gestor", () => {
    const lines = [
      line("institucional", null, 1),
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
      "institucional",
    ]);
  });
  it("recusa chaves inválidas", () => {
    expect(parseLineKey("dirigente:lobinho")).toBeNull();
    expect(parseLineKey("escotista:adulto")).toBeNull();
    expect(parseLevelNeed("n:formador:4")).toBeNull();
    expect(parseLevelNeed("n:programa:3")).toBeNull();
    expect(parseLevelNeed("n:institucional:3")).toBeNull();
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
      "CNGI-1",
      "CNGI-2",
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

describe("passos da previsão", () => {
  const JAN = "2027-01-10";
  const plan = (needs: TrainingNeed[], courses: TrainingCourse[] = [], today = JAN, lines: TrainingLine[] = []) =>
    planRows([adult("a", { needs, lines })], courses, today);

  it("dois cursos: escolher, no mês e até o fim das inscrições do primeiro", () => {
    const courses = [
      course({ id: "x", startsOn: "2027-05-08", registrationUntil: "2027-04-20" }),
      course({ id: "y", startsOn: "2027-06-12" }),
    ];
    const [row, ...rest] = plan([linked("n", ["y", "x"])], courses);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ kind: "escolher", month: "2027-04-01", deadline: "2027-04-20", late: false });
    expect(row!.options.map((c) => c.id)).toEqual(["y", "x"]);
    expect(plan([linked("n", ["y", "x"])], courses, "2027-04-21")[0]!.late).toBe(true);
    // aparece antes do prazo, e no mês dele ainda é do mês, não atrasada
    expect(row!.from).toBe("2027-03-01");
    expect(monthRows([row!], "2027-04-01").current).toHaveLength(1);
    // a escolha deixa só o curso; a marca compara com o que a tela mostrava
    expect(rowMark(row!)).toMatchObject({ kind: "escolha", needId: "n", base: "y,x" });
    expect(chooseValue(row!, "x")).toBe("x");
  });
  it("um curso: acompanhado desde antes do prazo das inscrições, ou do mês escolhido, até o fim do curso", () => {
    const cnga = course({ startsOn: "2027-04-10", endsOn: null, registrationUntil: "2027-03-31" });
    const row = (month: string | null, c = cnga, today = JAN) => plan([linked("n", ["c1"], { month })], [c], today)[0]!;
    // sem mês: 30 dias antes do prazo; a linha continua sendo do mês do curso
    expect(row(null)).toMatchObject({ month: "2027-04-01", from: "2027-03-01", deadline: "2027-03-31", late: false });
    expect(row(null, { ...cnga, registrationUntil: "2027-03-05" }).from).toBe("2027-02-01");
    // sem prazo no evento: 30 dias antes do curso
    expect(row(null, { ...cnga, registrationUntil: null })).toMatchObject({ from: "2027-03-01", deadline: null });
    // o mês escolhido vale, mas nunca depois do prazo
    expect(row("2027-02-01").from).toBe("2027-02-01");
    expect(row("2027-04-01").from).toBe("2027-03-01");
    const shown = (month: string) => monthRows([row("2027-02-01")], month).current.length;
    expect(["2027-01-01", "2027-02-01", "2027-03-01", "2027-04-01", "2027-05-01"].map(shown)).toEqual([0, 1, 1, 1, 0]);
    // inscrições encerradas sem marca
    expect(row(null, cnga, "2027-04-01").late).toBe(true);
    const enrolled = { ...cnga, people: [person("a", { status: "inscrito" })] };
    expect(row(null, enrolled, "2027-04-01")).toMatchObject({ from: "2027-03-01", deadline: null, late: false });
  });
  it("um curso: a linha é a do curso, uma vez só, mesmo com a pessoa já na lista", () => {
    const rows = plan([linked("n", ["c1"])], [course({ people: [person("a", { status: "inscrito" })] })]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ key: "c1:a", kind: "curso", month: "2027-04-01", status: "inscrito", issue: null });
    expect(rowMark(rows[0]!)).toMatchObject({ kind: "curso", eventId: "c1", associateId: "a", base: "inscrito" });
  });
  it("avisa do curso escolhido sem acompanhamento ou com a pessoa fora da lista, até ser conferido", () => {
    expect(plan([linked("n", ["c1"])], [course({ tracked: false })])[0]!.issue).toBe("sem_acompanhamento");
    expect(plan([linked("n", ["c1"])], [course()])[0]!.issue).toBe("fora_da_lista");
    expect(plan([linked("n", ["c1"])], [course({ people: [person("a")] })])[0]!.issue).toBeNull();
    const seen = linked("n", [], { courses: [{ eventId: "c1", reviewed: true }] });
    expect(plan([seen], [course()])[0]!.issue).toBeNull();
  });
  it("sem curso: concluir o nível se o curso já consta; senão, escolher um; à mão, o texto", () => {
    const needs = [need("n", { line: "escotista", branch: "lobinho", level: 2 }), need("t", { title: "EAD de teste" })];
    const text = (lines: TrainingLine[]) => plan(needs, [], JAN, lines).map((r) => [r.kind, r.text]);
    expect(text([line("escotista", "lobinho", 1, 2)])).toEqual([
      ["concluir", "Concluir o nível Intermediário Lobinho"],
      ["livre", "EAD de teste"],
    ]);
    expect(text([line("escotista", "lobinho", 1)])[0]).toEqual(["procurar", "Escolher o curso Intermediário Lobinho"]);
    // nível já concluído na situação: não há o que concluir, só baixar a necessidade
    expect(text([line("escotista", "lobinho", 2)])[0]![1]).toMatch(/^Confirmar que está resolvida/);
    // o curso de outro ramo não conta
    expect(text([line("escotista", "senior", 2)])[0]![0]).toBe("procurar");
  });
  it("curso realizado: fica a linha dele e a conclusão do nível, sem o mês que era o do curso", () => {
    const done = course({ people: [person("a", { status: "realizado" })] });
    const rows = plan([linked("n", ["c1"], { month: "2027-04-01" })], [done], "2027-06-01");
    expect(rows.map((r) => [r.kind, r.month, r.late])).toEqual([
      ["curso", "2027-04-01", false],
      ["concluir", null, false],
    ]);
    // cancelado ou não realizado volta a ser curso a escolher
    const off = course({ people: [person("a", { status: "nao_realizado", reason: "x" })] });
    expect(plan([linked("n", ["c1"])], [off]).map((r) => r.kind)).toEqual(["curso", "procurar"]);
  });
  it("ECF e curso escrito à mão não têm nível a concluir depois do curso", () => {
    const done = course({ people: [person("a", { status: "realizado" })] });
    const ecf = linked("n", ["c1"], { line: "formador", level: 1 });
    expect(plan([ecf], [done]).find((r) => !r.course)!.text).toMatch(/^Confirmar que está resolvida: /);
  });
  it("o ano traz os seus meses e, do atual em diante, o em aberto de antes e o sem mês", () => {
    const needs = [
      need("antes", { title: "Antes", month: "2026-11-01" }),
      need("agora", { title: "Agora", month: "2027-03-01" }),
      need("sem", { title: "Sem mês" }),
      need("feita", { title: "Feita", month: "2026-10-01", done: true, doneOn: "2026-10-05" }),
    ];
    const rows = plan(needs);
    expect(yearRows(rows, 2027, JAN).map((r) => r.key)).toEqual(["antes", "agora", "sem"]);
    expect(yearRows(rows, 2026, JAN).map((r) => r.key)).toEqual(["feita", "antes"]);
    expect(groupForecast(yearRows(rows, 2027, JAN), "mes", 2027).map((g) => g.title)).toEqual([
      "Em aberto de anos anteriores",
      "Março",
      "Sem mês definido",
    ]);
  });
  it("cartão do mês: o do mês, o em aberto de antes (até o mês em que foi feito) e o histórico do ano", () => {
    const needs = [
      need("jan", { title: "Janeiro", month: "2027-01-01" }),
      need("fev", { title: "Fevereiro", month: "2027-02-01", done: true, doneOn: "2027-03-20" }),
      need("sem", { title: "Sem mês" }),
    ];
    const rows = plan(needs, [], "2027-03-25");
    const at = (month: string) => {
      const { carried, current, history } = monthRows(rows, month);
      return [carried, current, history].map((list) => list.map((r) => r.key));
    };
    expect(at("2027-02-01")).toEqual([["jan"], ["fev"], []]);
    expect(at("2027-03-01")).toEqual([["jan", "fev"], [], []]);
    expect(at("2027-04-01")).toEqual([["jan"], [], ["fev"]]);
    // dezembro em aberto continua em janeiro; o resolvido no ano anterior não vai para o histórico
    expect(at("2028-01-01")).toEqual([["jan"], [], []]);
  });
  it("marca repetida é igual; mudança de outra pessoa é conflito", () => {
    expect(markDecision({ base: "previsto", value: "inscrito" }, "inscrito")).toBe("igual");
    expect(markDecision({ base: "previsto", value: "inscrito" }, "previsto")).toBe("gravar");
    expect(markDecision({ base: "previsto", value: "inscrito" }, "realizado")).toBe("conflito");
  });
  it("a busca acha pelo nome, pelo apelido, pelo curso e pela necessidade", () => {
    const [row] = plan(
      [linked("n", ["c1"])],
      [course({ title: "CT Mística", people: [person("a", { nickname: "Beto" })] })],
    );
    expect(rowSearchText(row!)).toBe("Adulto a Beto CT Mística INT DIR Intermediário Dirigente");
  });
  it("curso cancelado fica fora dos totais, do investimento e dos avisos", () => {
    const courses = [
      course({
        people: [person("a", { funded: true }), person("b", { funded: true, status: "nao_realizado", reason: "x" })],
      }),
      course({ id: "c2", canceled: true, people: [person("a", { funded: true })] }),
      course({ id: "c3", priceCents: null, people: [person("a", { funded: true })] }),
    ];
    expect(statusTotals(planRows([], courses, "2027-01-01"))).toEqual({
      previsto: 2,
      inscrito: 0,
      realizado: 0,
      nao_realizado: 1,
    });
    const result = investment(courses);
    expect(result.totalCents).toBe(21500);
    expect(result.funded).toBe(2);
    expect(result.missingPrice).toBe(1);
    expect(result.courses.map((c) => c.course.id)).toEqual(["c1", "c3"]);
    // sem ninguém previsto, o curso não tem linha na previsão: é listado à parte
    const lonely = [...courses, course({ id: "c4" }), course({ id: "c5", canceled: true })];
    expect(coursesWithoutPeople(lonely).map((c) => c.id)).toEqual(["c4"]);
    expect(trainingAlerts([adult("a")], courses, "2027-06-01")).toEqual({ withoutAdvisor: 1, late: 2, toReview: 0 });
  });
});
