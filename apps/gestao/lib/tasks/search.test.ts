import { describe, expect, it } from "vitest";
import { searchTerms } from "@/lib/inventory/search";
import type { EventRow, TaskRow } from "@/lib/tasks/model";
import { eventMatches, rankEvents, rankTasks } from "@/lib/tasks/search";

const TODAY = "2027-03-20";
const event = (id: string, startsOn: string, more: Partial<EventRow> = {}) =>
  ({
    id,
    title: "Acampamento",
    short: null,
    theme: null,
    location: null,
    parts: [],
    startsOn,
    endsOn: null,
    ...more,
  }) as EventRow;
const task = (id: string, more: Partial<TaskRow> = {}) =>
  ({
    id,
    title: "Comprar lonas",
    short: null,
    kind: "mes",
    eventId: null,
    dueOn: null,
    eventStartsOn: null,
    planYear: 2027,
    ...more,
  }) as TaskRow;
const ids = (items: { id: string }[]) => items.map(({ id }) => id);

describe("busca das Ações", () => {
  it("acha o evento por todas as palavras, sem acento, no tema e no local", () => {
    const e = event("a", TODAY, { theme: "Sertão", location: "Parque São José" });
    expect(eventMatches(e, searchTerms("acamp SERTAO jose"))).toBe(true);
    expect(eventMatches(e, searchTerms("acamp praia"))).toBe(false);
  });

  it("ordena: nome antes de tema, por vir antes do que passou; o evento em curso ainda não passou", () => {
    const events = [
      event("antigo", "2026-03-01"),
      event("recente", "2027-03-01"),
      event("tema", "2027-03-21", { title: "Reunião", theme: "Acampamento" }),
      event("longe", "2027-09-01"),
      event("em curso", "2027-03-19", { endsOn: "2027-03-21" }),
    ];
    expect(ids(rankEvents(events, searchTerms("acampamento"), TODAY))).toEqual([
      "em curso",
      "longe",
      "recente",
      "antigo",
      "tema",
    ]);
  });

  it("não repete o evento achado na ação que o acompanha, mas mantém a preparação", () => {
    const tasks = [
      task("acompanha", { kind: "evento", eventId: "e1", eventStartsOn: "2027-04-01" }),
      task("prepara", { eventId: "e1", dueOn: "2027-03-25" }),
      task("outro evento", { kind: "evento", eventId: "e2", eventStartsOn: "2027-04-02" }),
      task("plano passado", { planYear: 2026 }),
    ];
    expect(ids(rankTasks(tasks, new Set(["e1"]), searchTerms("lonas"), TODAY))).toEqual([
      "prepara",
      "outro evento",
      "plano passado",
    ]);
  });
});
