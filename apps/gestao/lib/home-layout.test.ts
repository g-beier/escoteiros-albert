import { describe, expect, it } from "vitest";
import { HOME_ROW, placeHomeCards, type HomeCard } from "./home-layout";

describe("placeHomeCards", () => {
  it("põe o cartão na coluna que termina antes", () => {
    const { columns } = placeHomeCards([400, 800, 800], [{ key: "a", height: 380, home: 2 }]);
    expect(columns).toEqual([["a"], [], []]);
  });
  it("na dúvida, mantém a coluna de costume e a ordem", () => {
    const cards: HomeCard<string>[] = [
      { key: "a", height: 300, home: 0 },
      { key: "b", height: 300, home: 1 },
      { key: "c", height: 300, home: 2 },
    ];
    expect(placeHomeCards([500, 500, 500], cards).columns).toEqual([["a"], ["b"], ["c"]]);
  });
  it("a lista com mais linhas ocupa a sobra, sem passar da coluna mais longa", () => {
    const { extra } = placeHomeCards(
      [0, 0, 1000],
      [
        { key: "a", height: 900, home: 0 },
        { key: "b", height: 300, home: 1, spare: 40 },
      ],
    );
    expect(extra).toEqual({ b: Math.floor((1000 - 320) / HOME_ROW) });
  });
  it("sem cartões, colunas vazias", () => {
    expect(placeHomeCards([1, 2, 3], []).columns).toEqual([[], [], []]);
  });
});
