import { describe, expect, it } from "vitest";
import { checkConfirmable, checkToConfirm, eventToConfirm } from "./review";

describe("a confirmar", () => {
  const today = "2027-04-15";
  it("marca prevista: cobra depois do dia, confirma a partir do dia", () => {
    expect(checkToConfirm({ planned: true, doneOn: "2027-04-14" }, today)).toBe(true);
    expect(checkToConfirm({ planned: true, doneOn: "2027-04-15" }, today)).toBe(false);
    expect(checkConfirmable({ planned: true, doneOn: "2027-04-15" }, today)).toBe(true);
    expect(checkConfirmable({ planned: true, doneOn: "2027-04-16" }, today)).toBe(false);
    expect(checkToConfirm({ planned: false, doneOn: "2027-04-01" }, today)).toBe(false);
    expect(checkToConfirm(null, today)).toBe(false);
  });
  it("evento do grupo terminado sem realização", () => {
    const base = { outcome: null, startsOn: "2027-04-10", endsOn: "2027-04-11", external: false, organizerId: "geas" };
    const none = new Set<string>();
    expect(eventToConfirm(base, today, none)).toBe(true);
    expect(eventToConfirm({ ...base, endsOn: "2027-04-15" }, today, none)).toBe(false);
    expect(eventToConfirm({ ...base, outcome: "realizado" }, today, none)).toBe(false);
    expect(eventToConfirm({ ...base, external: true }, today, none)).toBe(false);
    expect(eventToConfirm(base, today, new Set(["geas"]))).toBe(false);
    expect(eventToConfirm({ ...base, endsOn: null }, today, none)).toBe(true);
  });
});

describe("marca prevista", () => {
  it("não conta como feita até ser confirmada", async () => {
    const { isDone } = await import("./periods");
    const base = { taskId: "t", period: null, stageId: null, sectionId: null, associateId: null, note: null };
    const check = { ...base, value: null, doneOn: "2027-05-01", markedOn: "2027-04-01" };
    expect(isDone({ ...check, planned: true })).toBe(false);
    expect(isDone(check)).toBe(true);
  });
});
