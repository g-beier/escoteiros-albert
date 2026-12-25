import { describe, expect, it } from "vitest";
import type { AnyMark } from "./attendance";
import { forecastTally, type GridColumn, type GridGroup } from "./attendance-grid";

describe("forecastTally", () => {
  const row = (associateId: string, marks: (AnyMark | null | "fora")[]) => ({
    associateId,
    cells: marks.map((mark) => ({
      mark: mark === "fora" ? null : mark,
      derived: mark === "fora",
      off: false,
      review: false,
    })),
  });
  const grid = {
    columns: [{ key: "antes" }, { key: "sabado" }] as GridColumn[],
    groups: [
      { rows: [row("a", ["nao", "sim"]), row("b", ["sim", "nao"]), row("c", ["sim", null]), row("e", ["sim", "na"])] },
      // a mesma pessoa em outra área e alguém que ainda não estava no grupo
      { rows: [row("a", ["nao", "sim"]), row("d", ["sim", "fora"])] },
    ] as GridGroup[],
  };

  it("conta cada pessoa uma vez, só na atividade pedida; – não entra na conta", () => {
    expect(forecastTally(grid, "sabado")).toEqual({ going: 1, notGoing: 1, unanswered: 1 });
  });

  it("atividade fora da grade não conta ninguém", () => {
    expect(forecastTally(grid, "outra")).toEqual({ going: 0, notGoing: 0, unanswered: 0 });
  });
});
