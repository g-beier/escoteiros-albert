import { expect, it } from "vitest";
import { doc10Input } from "./doc10.fixture";
import { buildLifeReport } from "./life-report";
import { ROLE_COLORS } from "./reports";
import type { LifePeriod } from "./scout-life";

it("inclui a comissão fiscal ativa com a mesma cor de um diretor", () => {
  const { rows } = buildLifeReport({ ...doc10Input, periods: new Map(), stars: new Map() });

  expect(rows.find((row) => row.id === "fis")?.color).toBe(ROLE_COLORS.dirigente);
  expect(rows.find((row) => row.id === "eva")?.color).toBe(ROLE_COLORS.dirigente);
});

it("honorífico e colaborador com período registrado levam a cor da função", () => {
  const period = (associate_id: string): LifePeriod => ({
    id: associate_id,
    branch: "adulto",
    started_on: "2010-01-01",
    ended_on: "2015-01-01",
    place: null,
    source: "manual",
  });
  const periods = new Map(["hon", "mae"].map((id) => [id, [period(id)]]));
  const { rows } = buildLifeReport({ ...doc10Input, periods, stars: new Map() });

  expect(rows.find((row) => row.id === "hon")?.color).toBe(ROLE_COLORS.honorifico);
  expect(rows.find((row) => row.id === "mae")?.color).toBe(ROLE_COLORS.colaborador);
});
