import { describe, expect, it } from "vitest";
import { parseISODate, pickRangeDay, todayInBrazil, toISODate } from "@geas/ui/lib/iso-date";

describe("datas do calendário", () => {
  it("vai e volta sem mudar o dia", () => {
    for (const day of ["2024-02-29", "2026-12-31", "2018-11-04"]) expect(toISODate(parseISODate(day)!)).toBe(day);
  });

  it("recusa vazio, dia que não existe e ano incompleto", () => {
    for (const text of ["", undefined, "2027-02-31", "0002-05-10", "31/12/2026"]) expect(parseISODate(text)).toBeNull();
  });

  it("hoje é o de Brasília, mesmo com o UTC no dia seguinte", () => {
    expect(todayInBrazil(new Date("2027-01-01T01:30:00Z"))).toBe("2026-12-31");
  });

  it("período: o primeiro clique começa, o segundo fecha em qualquer ordem", () => {
    const first = pickRangeDay(null, "2027-03-10");
    expect(first).toEqual({ range: { from: "2027-03-10", to: "" }, start: "2027-03-10" });
    expect(pickRangeDay(first.start, "2027-03-20").range).toEqual({ from: "2027-03-10", to: "2027-03-20" });
    expect(pickRangeDay(first.start, "2027-03-02")).toEqual({
      range: { from: "2027-03-02", to: "2027-03-10" },
      start: null,
    });
  });
});
