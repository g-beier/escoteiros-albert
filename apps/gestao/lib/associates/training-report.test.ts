import { describe, expect, it } from "vitest";
import type { TrainingAdult, TrainingNeed } from "./training";
import { buildTrainingReport } from "./training-report";

const need = (over: Partial<TrainingNeed>): TrainingNeed => ({
  id: "n",
  line: null,
  branch: null,
  level: null,
  title: null,
  done: false,
  doneOn: null,
  month: null,
  courses: [],
  ...over,
});
const adult: TrainingAdult = {
  id: "a",
  name: "Adulto Fictício",
  nickname: null,
  active: true,
  acting: true,
  registered: true,
  advisorId: null,
  notes: null,
  version: "",
  lines: [],
  needs: [
    need({ line: "escotista", branch: "lobinho", level: 2 }),
    need({ title: "EAD de teste", done: true }),
    need({ line: "formador", level: 1 }),
    need({ line: "formador", level: 2 }),
  ],
};

describe("Doc 19 em PDF", () => {
  it("põe cada necessidade na coluna do nível, e cursos, ECF e CNGA em Outros", () => {
    const report = buildTrainingReport({ year: 2027, adults: [adult], courses: [], today: "2027-01-01" });
    expect(report.advisors[0]).toMatchObject({ title: "Sem APF", note: null });
    expect(report.advisors[0]!.adults[0]).toMatchObject({ name: "ADULTO FICTÍCIO", issues: [] });
    expect(report.advisors[0]!.adults[0]!.needs).toEqual([
      [],
      [{ text: "INT LOB", done: false }],
      [],
      [
        { text: "EAD de teste", done: true },
        { text: "ECF", done: false },
        { text: "CNGA-1", done: false },
      ],
    ]);
  });
});
