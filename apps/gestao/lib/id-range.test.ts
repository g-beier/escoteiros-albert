import { describe, expect, it } from "vitest";
import { idRange } from "./id-range";

describe("idRange", () => {
  const list = ["a", "b", "c", "d"];
  it("marca a faixa nos dois sentidos", () => {
    expect(idRange(list, "b", "d")).toEqual(["b", "c", "d"]);
    expect(idRange(list, "d", "b")).toEqual(["b", "c", "d"]);
  });
  it("sem ponto de partida na lista, só a clicada", () => {
    expect(idRange(list, null, "c")).toEqual(["c"]);
    expect(idRange(list, "sumiu", "c")).toEqual(["c"]);
  });
});
