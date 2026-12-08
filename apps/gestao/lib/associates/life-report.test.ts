import { expect, it } from "vitest";
import { doc10Input } from "./doc10.fixture";
import { buildLifeReport } from "./life-report";

it("inclui a comissão fiscal ativa com a mesma cor de um diretor", () => {
  const { rows } = buildLifeReport({ ...doc10Input, periods: new Map(), stars: new Map() });

  expect(rows.find((row) => row.id === "fis")?.color).toBe("#93C6FB");
  expect(rows.find((row) => row.id === "eva")?.color).toBe("#93C6FB");
});
