import { describe, expect, it } from "vitest";
import { counterMargin, overLimitMessage, sentLength } from "@geas/ui/lib/live-validation";
import { eventIssues, shortNameTip, taskIssues } from "./validation";

function form(fields: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const v of [value].flat()) data.append(key, v);
  return data;
}
const event = { organizerId: "o", title: "Acampamento", startsOn: "2027-04-10" };
const task = {
  kind: "mes",
  cadence: "unica",
  title: "Revisão",
  responsible: "a:1",
  dueMonth: "2027-04",
  unit: "grupo",
};
const fieldsOf = (issues: { field: string; index?: number }[]) =>
  issues.map((i) => (i.index === undefined ? i.field : `${i.field}.${i.index}`));

describe("eventIssues", () => {
  it("evento completo não tem erro", () => expect(eventIssues(form(event))).toEqual([]));
  it("aponta tudo o que falta de uma vez, com o acompanhamento ligado", () =>
    expect(fieldsOf(eventIssues(form({ follow: "evento" })))).toEqual([
      "organizerId",
      "title",
      "startsOn",
      "followTitle",
      "responsible",
      "followStartsOn",
    ]));
  it("fim antes do início é contradição, não falta", () =>
    expect(eventIssues(form({ ...event, endsOn: "2027-04-09" }))).toEqual([
      { field: "endsOn", message: "O fim não pode ser antes do início." },
    ]));
  it("ano ainda sendo digitado não acusa", () =>
    expect(eventIssues(form({ ...event, endsOn: "0002-04-09" }))).toEqual([]));
  it("diz qual parte e qual data alternativa está errada", () => {
    const parts = { partStartsOn: ["2027-04-01", ""], partEndsOn: ["2027-03-01", ""] };
    expect(fieldsOf(eventIssues(form({ ...event, startsOn: "", ...parts })))).toEqual([
      "partEndsOn.0",
      "partStartsOn.1",
    ]);
    const alternatives = { altStartsOn: ["2027-05-01", "2027-06-02"], altEndsOn: ["", "2027-06-01"] };
    expect(fieldsOf(eventIssues(form({ ...event, ...alternatives })))).toEqual(["altEndsOn.1"]);
  });
  it("“a definir” dispensa o responsável; acompanhar depois do evento não vale", () =>
    expect(
      fieldsOf(
        eventIssues(
          form({
            ...event,
            follow: "evento",
            followTitle: "Prep",
            taskPending: "responsavel",
            followStartsOn: "2027-05-01",
          }),
        ),
      ),
    ).toEqual(["followStartsOn"]));
  it("nome de uma letra e link sem http", () =>
    expect(fieldsOf(eventIssues(form({ ...event, title: "A", link: "www.x.org" })))).toEqual(["title", "link"]));
});

describe("taskIssues", () => {
  it("ação completa não tem erro", () => expect(taskIssues(form(task))).toEqual([]));
  it("cada tipo pede o seu", () => {
    expect(fieldsOf(taskIssues(form({ ...task, dueMonth: "" })))).toEqual(["dueMonth"]);
    expect(fieldsOf(taskIssues(form({ ...task, kind: "continua", cadence: "continua" })))).toEqual(["month"]);
    expect(fieldsOf(taskIssues(form({ ...task, unit: "pessoa" })))).toEqual(["person"]);
    expect(fieldsOf(taskIssues(form({ ...task, unit: "secao" })))).toEqual(["section"]);
  });
  it("diz qual etapa está sem nome", () => {
    const stages = JSON.stringify([
      { label: "1º", startsOn: "2027-01-01", endsOn: "2027-07-01" },
      { label: " ", startsOn: "2027-08-01", endsOn: "2027-12-01" },
    ]);
    expect(fieldsOf(taskIssues(form({ ...task, kind: "sem_data", cadence: "etapas", stages })))).toEqual(["stages.1"]);
  });
});

describe("limites", () => {
  it("sugere o nome curto só quando o nome não cabe e ele está vazio", () => {
    expect(shortNameTip("Acampamento Geral de Grupo 2027", "")).toMatch(/31 caracteres/);
    expect(shortNameTip("Acampamento Geral de Grupo 2027", "AGG")).toBeNull();
    expect(shortNameTip("Acampamento", "")).toBeNull();
  });
  it("contador perto do limite e mensagem de excesso", () => {
    expect([24, 120, 2000].map(counterMargin)).toEqual([5, 24, 50]);
    expect(overLimitMessage(25, 24)).toBe("1 caractere a mais: o limite é 24.");
    expect(sentLength(" a\nb ")).toBe(4);
  });
});
