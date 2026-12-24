import { describe, expect, it } from "vitest";
import { FILL_COLOR_HEX } from "@geas/ui/lib/fill-colors";
import { BRANCH_COLORS, ROLE_COLORS } from "./reports";
import type { TrainingLine, TrainingNeed } from "./training";
import { linesColor, needsColor } from "./training-colors";

const line = (kind: TrainingLine["line"], branch: TrainingLine["branch"], completed = 1, course = 0): TrainingLine => ({
  line: kind,
  branch,
  completed,
  course,
});
const need = (over: Partial<TrainingNeed>): TrainingNeed => ({
  id: "n",
  line: "escotista",
  branch: "senior",
  level: 2,
  title: null,
  done: false,
  doneOn: null,
  month: null,
  courses: [],
  ...over,
});

describe("cores do plano de formação", () => {
  it("um ramo só leva a cor dele; dirigente, azul; mais de uma linha/ramo, lilás", () => {
    expect(linesColor([])).toBeNull();
    expect(linesColor([line("escotista", "senior")])).toBe(BRANCH_COLORS.senior);
    expect(linesColor([line("dirigente", null)])).toBe(ROLE_COLORS.dirigente);
    expect(linesColor([line("escotista", "lobinho"), line("escotista", "escoteiro")])).toBe(FILL_COLOR_HEX.lilas);
  });
  it("só o ECF não mistura; a partir do CNGA-1, sim", () => {
    expect(linesColor([line("escotista", "lobinho", 3), line("formador", null, 1)])).toBe(BRANCH_COLORS.lobinho);
    expect(linesColor([line("escotista", "lobinho", 3), line("formador", null, 1, 2)])).toBe(FILL_COLOR_HEX.lilas);
  });
  it("necessidades: a cor é do que está em aberto", () => {
    expect(needsColor([need({})])).toBe(BRANCH_COLORS.senior);
    expect(needsColor([need({}), need({ branch: "lobinho" })])).toBe(FILL_COLOR_HEX.lilas);
    expect(needsColor([need({}), need({ branch: "lobinho", done: true })])).toBe(BRANCH_COLORS.senior);
    expect(needsColor([need({ line: null, branch: null, level: null, title: "EAD APF" })])).toBeNull();
  });
});
