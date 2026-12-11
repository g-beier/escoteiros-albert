import { describe, expect, it } from "vitest";
import {
  activeOn,
  adultGroups,
  presencePercent,
  periodSaturdays,
  saturdaysOf,
  sectionOn,
  youthBlocks,
  type PersonHistory,
  type SectionInfo,
} from "./attendance";
import { SCOUT_BRANCHES } from "./model";

const sections: SectionInfo[] = [
  { id: "alc", name: "Alcateia", branch: "lobinho", active: true },
  { id: "tro", name: "Tropa", branch: "escoteiro", active: true },
];

const person = (over: Partial<PersonHistory>): PersonHistory => ({
  id: "p1",
  name: "FULANA DE TAL",
  nickname: null,
  branch: "lobinho",
  active: true,
  section_id: "alc",
  joined_on: "2020-01-01",
  left_on: null,
  transition_started_on: null,
  moves: [],
  movements: [{ movement_date: "2020-01-01", kind: "entrada" }],
  ...over,
});

const days = ["2026-03-07", "2026-03-14", "2026-03-21", "2026-03-28"];

describe("periodSaturdays", () => {
  it("só os sábados do período; sem período, o ano todo", () => {
    const list = periodSaturdays(2026, { startsOn: "2026-02-28", endsOn: "2026-12-12" });
    expect(list[0]).toBe("2026-02-28");
    expect(list.at(-1)).toBe("2026-12-12");
    expect(periodSaturdays(2026, null)).toEqual(saturdaysOf(2026));
  });
});

describe("saturdaysOf", () => {
  it("lista os sábados do ano", () => {
    const list = saturdaysOf(2026);
    expect(list[0]).toBe("2026-01-03");
    expect(list.at(-1)).toBe("2026-12-26");
    expect(list).toHaveLength(52);
  });
});

describe("activeOn / sectionOn", () => {
  it("segue entradas e saídas", () => {
    const p = person({
      movements: [
        { movement_date: "2026-03-10", kind: "entrada" },
        { movement_date: "2026-03-25", kind: "saida" },
      ],
    });
    expect(days.map((d) => activeOn(p, d))).toEqual([false, true, true, false]);
  });
  it("antes da passagem, a seção de origem", () => {
    const p = person({
      branch: "escoteiro",
      section_id: "tro",
      moves: [{ move_date: "2026-03-15", from_section_id: "alc", to_section_id: "tro", to_branch: "escoteiro" }],
    });
    expect(days.map((d) => sectionOn(p, d))).toEqual(["alc", "alc", "tro", "tro"]);
  });
});

describe("youthBlocks", () => {
  const base = { year: 2026, days, sections, offDays: [], branchOrder: SCOUT_BRANCHES };

  it("depois da passagem, a seção nova traz o histórico da anterior, e a anterior fica com '–' depois", () => {
    const p = person({
      branch: "escoteiro",
      section_id: "tro",
      moves: [{ move_date: "2026-03-15", from_section_id: "alc", to_section_id: "tro", to_branch: "escoteiro" }],
    });
    const blocks = youthBlocks({
      ...base,
      people: [p],
      marks: [{ associate_id: "p1", section_id: "alc", day: "2026-03-07", mark: "ok", review_status: "revisado" }],
    });
    const tropa = blocks.find((b) => b.section.id === "tro")!.rows[0];
    expect(tropa.cells[0]).toMatchObject({ sectionId: "alc", mark: "ok", fromBranch: "lobinho", derived: false });
    expect(tropa.cells[2]).toMatchObject({ sectionId: "tro", mark: null, fromBranch: null, derived: false });
    const alcateia = blocks.find((b) => b.section.id === "alc")!.rows[0];
    expect(alcateia.cells[0]).toMatchObject({ sectionId: "alc", mark: "ok", derived: false });
    expect(alcateia.cells[3]).toMatchObject({ sectionId: "alc", derived: true });
  });

  it("em transição, aparece nas duas seções, com marcas próprias em cada uma", () => {
    const p = person({ transition_started_on: "2026-03-14" });
    const blocks = youthBlocks({
      ...base,
      people: [p],
      marks: [
        { associate_id: "p1", section_id: "alc", day: "2026-03-14", mark: "ok", review_status: "revisado" },
        { associate_id: "p1", section_id: "tro", day: "2026-03-14", mark: "f", review_status: "para_revisar" },
      ],
    });
    const tropa = blocks.find((b) => b.section.id === "tro")!.rows[0];
    expect(tropa.transition).toBe(true);
    expect(tropa.cells[1]).toMatchObject({ sectionId: "tro", mark: "f", review: true });
    expect(tropa.cells[2]).toMatchObject({ sectionId: "tro", derived: false });
    expect(blocks.find((b) => b.section.id === "alc")!.rows[0].cells[1]).toMatchObject({ mark: "ok" });
  });

  it("sábado sem atividade vale só para a seção", () => {
    const blocks = youthBlocks({
      ...base,
      people: [person({})],
      marks: [],
      offDays: [{ section_id: "alc", day: "2026-03-21" }],
    });
    expect(blocks.find((b) => b.section.id === "alc")!.off).toEqual([false, false, true, false]);
  });
});

describe("adultGroups", () => {
  it("escotista na seção; dirigente na primeira área; uma linha só", () => {
    const scouter = person({ id: "a1", branch: "adulto", section_id: null });
    const director = person({ id: "a2", branch: "adulto", section_id: null });
    const groups = adultGroups({
      year: 2026,
      people: [scouter, director],
      functions: [
        {
          id: "f1",
          associate_id: "a1",
          kind: "escotista",
          title: null,
          started_on: "2025-01-01",
          ended_on: null,
          section_id: "alc",
          section: "Alcateia",
        },
        {
          id: "f2",
          associate_id: "a2",
          kind: "dirigente",
          title: "Diretor",
          started_on: "2025-01-01",
          ended_on: null,
          section_id: null,
          section: null,
        },
      ],
      sections,
      areas: [
        { area_id: "x", name: "Financeiro", short: "FIN", position: 2, color: null, associate_id: "a2" },
        { area_id: "y", name: "Presidência", short: "PRES", position: 1, color: null, associate_id: "a2" },
        { area_id: "y", name: "Presidência", short: "PRES", position: 1, color: null, associate_id: "a1" },
      ],
      marked: new Set(),
      branchOrder: SCOUT_BRANCHES,
    });
    expect(groups.map((g) => [g.title, g.rows.map((r) => r.id)])).toEqual([
      ["Alcateia", ["a1"]],
      ["Presidência", ["a2"]],
    ]);
  });
});

describe("adultGroups: ordem dentro da área", () => {
  it("pela próxima área de cada um na ordem das Ações; sem outra área por último; empate pelo nome", () => {
    const adults = ["Zeca", "Ana", "Bia", "Caio"].map((name, i) =>
      person({ id: `d${i}`, name, nickname: null, branch: "adulto", section_id: null }),
    );
    const area = (area_id: string, name: string, position: number, associate_id: string) => ({
      area_id,
      name,
      short: name,
      position,
      color: null,
      associate_id,
    });
    const groups = adultGroups({
      year: 2026,
      people: adults,
      functions: adults.map((p) => ({
        id: `f${p.id}`,
        associate_id: p.id,
        kind: "dirigente" as const,
        title: null,
        started_on: "2025-01-01",
        ended_on: null,
        section_id: null,
        section: null,
      })),
      sections,
      areas: [
        ...adults.map((p) => area("dir", "Diretoria", 0, p.id)),
        area("pres", "Presidência", 1, "d0"),
        area("fin", "Financeira", 3, "d1"),
        area("dme", "DME", 2, "d2"),
      ],
      marked: new Set(),
      branchOrder: SCOUT_BRANCHES,
    });
    expect(groups.map((g) => [g.title, g.rows.map((r) => r.name)])).toEqual([
      ["Diretoria", ["Zeca", "Bia", "Ana", "Caio"]],
    ]);
  });
});

describe("presencePercent", () => {
  it("SIM / (SIM + NÃO), ignora '–' e a confirmar", () => {
    expect(presencePercent(["sim", "nao", "na", null, "sim", "sim"])).toBe(75);
    expect(presencePercent(["na", null])).toBeNull();
  });
});
