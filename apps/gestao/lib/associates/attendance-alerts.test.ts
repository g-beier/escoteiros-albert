import { describe, expect, it } from "vitest";
import { absenceAlerts, absenceText, adultPending, sectionPresence, youthPending } from "./attendance-alerts";
import type { GridCell, PersonHistory, SectionInfo, YouthBlock, YouthMark } from "./attendance";
import type { GridColumn, GridGroup } from "./attendance-grid";

const DAYS = ["2026-03-07", "2026-03-14", "2026-03-21", "2026-03-28", "2026-04-04", "2026-04-11", "2026-04-18"];
const TODAY = "2026-04-20";
const alcateia: SectionInfo = { id: "s1", name: "Alcateia Teste", branch: "lobinho", active: true };

const person = (id: string, name: string): PersonHistory => ({
  id,
  name,
  nickname: null,
  branch: "lobinho",
  active: true,
  section_id: "s1",
  joined_on: null,
  left_on: null,
  transition_started_on: null,
  moves: [],
  movements: [],
});

/** Uma letra por sábado: o ok, f falta, j fj, . sem marca, - não estava. */
function cells(pattern: string): GridCell[] {
  const marks: Record<string, YouthMark | null> = { o: "ok", f: "f", j: "fj", ".": null, "-": null };
  return [...pattern].map((ch) => ({
    sectionId: "s1",
    mark: marks[ch],
    derived: ch === "-",
    off: false,
    review: false,
    fromBranch: null,
  }));
}

const block = (rows: [string, string][], off: boolean[] = DAYS.map(() => false)): YouthBlock => ({
  section: alcateia,
  off,
  rows: rows.map(([name, pattern], i) => ({ person: person(`p${i}`, name), transition: false, cells: cells(pattern) })),
});

describe("youthPending", () => {
  it("sábados passados com alguém sem marca, fora os sem atividade e os 'não estava'", () => {
    const off = DAYS.map((_, i) => i === 1);
    const [pending] = youthPending(
      [
        block(
          [
            ["Lobo Um", "o.oooo."],
            ["Loba Dois", "-.o.oo."],
          ],
          off,
        ),
      ],
      DAYS,
      TODAY,
    );
    expect(pending.days).toEqual(["2026-03-28", "2026-04-18"]);
    expect(pending.cells).toBe(3);
  });
  it("hoje e o futuro não contam", () => {
    expect(youthPending([block([["Lobo Um", "oooooo."]])], DAYS, "2026-04-18")).toEqual([]);
  });
});

describe("absenceAlerts", () => {
  it("três faltas seguidas; FJ e sem marca não quebram a sequência", () => {
    const [alert] = absenceAlerts([block([["Lobo Um", "ofj.ffo"]])], DAYS, new Map(), TODAY);
    expect(alert).toMatchObject({ kind: "seguidas", streak: 3, absences: 3, lastDay: "2026-04-11" });
    expect(absenceText(alert)).toBe("3 seguidas");
  });
  it("cinco alternadas no ano", () => {
    const [alert] = absenceAlerts([block([["Lobo Um", "ffoffof"]])], DAYS, new Map(), TODAY);
    expect(alert).toMatchObject({ kind: "alternadas", absences: 5, streak: 2, lastDay: "2026-04-18" });
    expect(absenceText(alert)).toBe("5 no ano");
  });
  it("o OK da DME zera as faltas até o dia dele", () => {
    const rows: [string, string][] = [["Lobo Um", "fffoooo"]];
    expect(absenceAlerts([block(rows)], DAYS, new Map(), TODAY)).toHaveLength(1);
    expect(absenceAlerts([block(rows)], DAYS, new Map([["p0", "2026-03-21"]]), TODAY)).toEqual([]);
  });
  it("presença quebra a sequência", () => {
    expect(absenceAlerts([block([["Lobo Um", "ffofoof"]])], DAYS, new Map(), TODAY)).toEqual([]);
  });
});

describe("adultPending", () => {
  it("lançamentos passados com alguém em branco", () => {
    const columns = [
      { key: "a", day: "2026-04-01", label: "CDE", firstOfDay: true, monthStart: true, past: true },
      { key: "b", day: "2026-04-11", label: null, firstOfDay: true, monthStart: false, past: true },
      { key: "c", day: "2026-05-02", label: null, firstOfDay: true, monthStart: true, past: false },
    ] as GridColumn[];
    const row = (marks: (string | null)[], derived = [false, false, false]) => ({
      cells: marks.map((mark, i) => ({ mark, derived: derived[i] })),
    });
    const groups = [
      { rows: [row(["sim", null, null]), row([null, "nao", null], [true, false, false])] },
    ] as unknown as GridGroup[];
    expect(adultPending(columns, groups, TODAY)).toEqual([{ day: "2026-04-11", label: null, blank: 1 }]);
  });
});

describe("sectionPresence", () => {
  it("compara os 4 sábados mais novos com os anteriores e pula os sem chamada", () => {
    const [presence] = sectionPresence(
      [
        block([
          ["Lobo Um", "ooo.off"],
          ["Loba Dois", "oof.ojf"],
        ]),
      ],
      DAYS,
      TODAY,
    );
    expect(presence.days.map((d) => [d.day, d.percent])).toEqual([
      ["2026-03-07", 100],
      ["2026-03-14", 100],
      ["2026-03-21", 50],
      ["2026-04-04", 100],
      ["2026-04-11", 0],
      ["2026-04-18", 0],
    ]);
    // poucos jovens: só a contagem. Novos: 1/2, 2/2, 0/1, 0/2 = 3 de 7
    expect(presence).toMatchObject({ percent: 43, tally: { present: 3, counted: 7 }, change: null });
  });

  it("com 5 jovens ou mais, dá o percentual e a variação", () => {
    const rows = Array.from({ length: 5 }, (_, i): [string, string] => [`Lobo ${i}`, "ooo.off"]);
    const [presence] = sectionPresence([block(rows)], DAYS, TODAY);
    expect(presence).toMatchObject({ percent: 50, tally: null, change: -50 });
  });

  it("mostra até 16 sábados, mas compara só com os 4 anteriores", () => {
    const start = Date.UTC(2026, 2, 7);
    const days = Array.from({ length: 18 }, (_, i) => new Date(start + i * 7 * 86_400_000).toISOString().slice(0, 10));
    const pattern = "f".repeat(10) + "oooo" + "oooo";
    const [presence] = sectionPresence(
      [
        block(
          Array.from({ length: 5 }, (_, i): [string, string] => [`Lobo ${i}`, pattern]),
          days.map(() => false),
        ),
      ],
      days,
      "2026-12-31",
    );
    expect(presence.days).toHaveLength(16);
    expect(presence).toMatchObject({ percent: 100, change: 0 });
  });

  it("sem comparação com um só sábado anterior; sem marcas ou sem atividade, a seção não aparece", () => {
    const five = Array.from({ length: 5 }, (_, i): [string, string] => [`Lobo ${i}`, "ooooo.."]);
    expect(sectionPresence([block(five)], DAYS, TODAY)[0]).toMatchObject({ tally: null, change: null });
    expect(sectionPresence([block([["Lobo Um", "...jj.."]])], DAYS, TODAY)).toEqual([]);
    expect(
      sectionPresence(
        [
          block(
            [["Lobo Um", "ooooooo"]],
            DAYS.map(() => true),
          ),
        ],
        DAYS,
        TODAY,
      ),
    ).toEqual([]);
  });

  it("não conta o histórico trazido de outra seção nem sábado futuro", () => {
    const b = block([["Lobo Um", "ooooooo"]]);
    b.rows[0].cells[0].sectionId = "outra";
    const [presence] = sectionPresence([b], DAYS, "2026-03-21");
    expect(presence.days.map((d) => d.day)).toEqual(["2026-03-14", "2026-03-21"]);
  });
});
