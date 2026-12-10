import { describe, expect, it } from "vitest";
import { sectionLinkItems, type SectionLinkCounts } from "./section-links";

const zero: SectionLinkCounts = {
  associates: 0,
  functions: 0,
  moves: 0,
  patrols: 0,
  tasks: 0,
  checks: 0,
  events: 0,
  months: 0,
  bookings: 0,
  responsibles: 0,
  attendance: 0,
};

describe("sectionLinkItems", () => {
  it("sem vínculos, lista vazia", () => {
    expect(sectionLinkItems(zero)).toEqual([]);
    expect(sectionLinkItems(undefined)).toEqual([]);
  });
  it("só o que existe, no singular e no plural", () => {
    expect(sectionLinkItems({ ...zero, associates: 10, functions: 1, checks: 2 })).toEqual([
      "10 associados",
      "1 função de escotista",
      "2 marcas nas Ações",
    ]);
  });
});
