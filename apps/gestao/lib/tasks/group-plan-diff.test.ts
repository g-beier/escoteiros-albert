import { describe, expect, it } from "vitest";
import {
  completeBaseline,
  diffPlans,
  wordDiff,
  type PlanSnapshot,
  type SnapshotEvent,
  type SnapshotTask,
} from "@/lib/tasks/group-plan-diff";

const task: SnapshotTask = {
  id: "t1",
  title: "Revisão dos PPFs",
  kind: "mes",
  cadence: "unica",
  startsOn: null,
  dueOn: "2027-03-31",
  dueKind: "ate",
  dateText: null,
  months: [],
  eventStartsOn: null,
  eventEndsOn: null,
  eventRegistrationUntil: null,
  eventDateLabel: null,
  stages: [],
  responsibles: [{ areaId: "dme", associateId: null, service: false }],
  codes: ["069"],
};
const goal: PlanSnapshot["goals"][number] = {
  id: "g1",
  statement: "Ter *80%* dos jovens",
  dueYear: 2029,
  verification: null,
  areaId: null,
  outcome: null,
  codes: ["002"],
};
const base: PlanSnapshot = {
  indicators: [{ code: "002", area: "Valores", text: "Pergunta?", answer: "parcial", situation: "Vai bem." }],
  goals: [goal],
  tasks: [task],
};
const names = {
  area: (id: string) => ({ dme: "DME" })[id],
  adult: () => undefined,
};
const diff = (after: Partial<PlanSnapshot>) => diffPlans(base, { ...base, ...after }, 2027, names);

describe("wordDiff", () => {
  it("marca só as palavras que mudaram", () => {
    expect(wordDiff("Até 31.3 com todos", "Até 30.4 com todos")).toEqual([
      { text: "Até ", op: "igual" },
      { text: "31.3", op: "saiu" },
      { text: "30.4", op: "entrou" },
      { text: " com todos", op: "igual" },
    ]);
  });
  it("vazio de um lado", () => {
    expect(wordDiff("", "novo texto")).toEqual([{ text: "novo texto", op: "entrou" }]);
    expect(wordDiff("", "")).toEqual([]);
  });
  it("os dois lados se remontam", () => {
    const [a, b] = ["um dois  três\nquatro", "dois três cinco\nquatro seis"];
    const parts = wordDiff(a, b);
    const side = (skip: string) => parts.flatMap((part) => (part.op === skip ? [] : [part.text])).join("");
    expect([side("entrou"), side("saiu")]).toEqual([a, b]);
  });
});

describe("diffPlans", () => {
  it("igual não tem alteração", () => expect(diff({})).toEqual([]));
  it("prazo e responsável de uma ação", () => {
    const [item, ...rest] = diff({
      tasks: [
        {
          ...task,
          dueOn: "2027-04-30",
          responsibles: [...task.responsibles, { areaId: null, associateId: "x", service: false }],
        },
      ],
    });
    expect(rest).toEqual([]);
    expect(item).toMatchObject({ kind: "acao", op: "mudou", title: "Revisão dos PPFs" });
    expect(item!.fields.map((field) => field.label)).toEqual(["Responsáveis", "Prazo"]);
  });
  it("destaque da meta não conta como mudança; prazo conta", () => {
    expect(diff({ goals: [{ ...goal, statement: "Ter *80%* dos *jovens*" }] })).toEqual([]);
    expect(diff({ goals: [{ ...goal, dueYear: 2030 }] })[0]!.fields).toEqual([
      { label: "Prazo", parts: wordDiff("fim de 2029", "fim de 2030") },
    ]);
  });
  it("entrou e saiu, inteiros", () => {
    const items = diff({ goals: [{ ...goal, id: "g2", statement: "Outra" }], indicators: [] });
    expect(items.map((item) => `${item.kind} ${item.op} ${item.id}`)).toEqual([
      "indicador saiu 002",
      "meta entrou g2",
      "meta saiu g1",
    ]);
  });
});

describe("o ano inteiro", () => {
  const event: SnapshotEvent = {
    id: "e1",
    title: "Acampamento",
    startsOn: "2027-04-17",
    endsOn: "2027-04-18",
    timeText: null,
    location: "Sítio",
    theme: null,
    registrationUntil: null,
    cancelled: false,
    pending: [],
    organizer: "GEAS",
    sections: ["Alcateia"],
    alternatives: [],
    parts: [],
  };
  const tracking: SnapshotTask = {
    ...task,
    id: "t2",
    title: "Acampamento",
    kind: "evento",
    dueOn: null,
    eventId: "e1",
    eventStartsOn: "2027-04-17",
    eventEndsOn: "2027-04-18",
    codes: null,
  };
  const loose: SnapshotTask = { ...task, id: "t3", title: "Limpeza da sede", codes: null };
  const year: PlanSnapshot = { ...base, scope: "ano", tasks: [task, tracking, loose], events: [event] };
  const moved = { ...event, startsOn: "2027-04-24", endsOn: "2027-04-25" };
  const movedTask = { ...tracking, eventStartsOn: "2027-04-24", eventEndsOn: "2027-04-25" };
  const compare = (after: Partial<PlanSnapshot>, before = year) =>
    diffPlans(before, { ...year, ...after }, 2027, names);

  it("evento que muda de data aparece uma vez, com a ação que o acompanha", () => {
    const items = compare({ events: [moved], tasks: [task, movedTask, loose] });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ kind: "evento", id: "e1", op: "mudou", taskId: "t2", inPlan: false });
    expect(items[0]!.fields.map((field) => field.label)).toEqual(["Data"]);
  });
  it("cancelar, deixar a definir e apagar evento e ação sem indicador", () => {
    const [changed] = compare({ events: [{ ...event, cancelled: true, pending: ["local"] }] });
    expect(changed!.fields.map((field) => field.label)).toEqual(["Situação", "Local"]);
    expect(compare({ events: [], tasks: [task] }).map((item) => `${item.kind} ${item.op} ${item.id}`)).toEqual([
      "evento saiu e1",
      "acao saiu t3",
    ]);
  });
  it("é do Plano de Grupo o que tem ou tinha indicador", () => {
    const items = compare({ tasks: [{ ...task, codes: null }, tracking, { ...loose, dueOn: "2027-05-31" }] });
    expect(items.map((item) => [item.id, item.inPlan])).toEqual([
      ["t1", true],
      ["t3", false],
    ]);
  });
  it("versão antiga contra uma completa: só o que a antiga guardava", () => {
    expect(compare({}, base)).toEqual([]);
    expect(compare({ tasks: [{ ...task, title: "Outro" }, loose] }, base).map((item) => item.id)).toEqual(["t1"]);
  });
  it("ponto de partida completado: guarda a data antiga do evento e não inventa entradas", () => {
    const coded = { ...tracking, codes: ["002"] };
    const old: PlanSnapshot = { ...base, tasks: [task, { ...coded, eventId: undefined }] };
    const full: PlanSnapshot = {
      ...year,
      events: [moved],
      tasks: [task, { ...coded, ...movedTask, codes: ["002"] }, loose],
    };
    const start = completeBaseline(old, full);
    expect(completeBaseline(year, full)).toBe(year);
    expect(diffPlans(start, full, 2027, names).map((item) => [item.id, item.fields.map((f) => f.label)])).toEqual([
      ["e1", ["Data"]],
    ]);
    const later = { ...full, tasks: [...full.tasks, { ...loose, id: "t4" }] };
    expect(diffPlans(start, later, 2027, names).map((item) => `${item.op} ${item.id}`)).toEqual([
      "mudou e1",
      "entrou t4",
    ]);
  });
});

describe("origens e cancelar", () => {
  const now = (over: Partial<SnapshotTask>): SnapshotTask => ({
    ...task,
    origins: [],
    outcome: null,
    outcomeNote: null,
    ...over,
  });
  const compare = (before: SnapshotTask, after: SnapshotTask) =>
    diffPlans({ ...base, tasks: [before] }, { ...base, tasks: [after] }, 2027, names);

  it("versão de antes: campos novos vazios não são alteração, e a origem não se compara", () => {
    expect(compare(task, now({}))).toEqual([]);
    expect(compare(task, now({ origins: ["Calendário"] }))).toEqual([]);
  });
  it("cancelar aparece, com a observação", () => {
    const [item] = compare(task, now({ outcome: "cancelada", outcomeNote: "Sem quórum" }));
    expect(JSON.stringify(item)).toContain("Cancelada: Sem quórum");
  });
  it("origem trocada aparece pelo nome", () => {
    expect(JSON.stringify(compare(now({}), now({ origins: ["Calendário"] })))).toContain("Calendário");
  });
});
