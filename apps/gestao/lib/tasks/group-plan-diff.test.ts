import { describe, expect, it } from "vitest";
import { diffPlans, wordDiff, type PlanSnapshot, type SnapshotTask } from "@/lib/tasks/group-plan-diff";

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
const names = { area: (id: string) => ({ dme: "DME" })[id], adult: () => undefined };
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
