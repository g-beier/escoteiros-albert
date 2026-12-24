import { describe, expect, it } from "vitest";
import {
  activeOn,
  adultGroups,
  attendanceYearOf,
  attendanceYears,
  presencePercent,
  periodSaturdays,
  saturdaysOf,
  sectionOn,
  youthBlocks,
  type PersonHistory,
  type SectionInfo,
  attendanceTotals,
  blockTotals,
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
      ["PRES", ["a2"]],
    ]);
  });
});

describe("adultGroups: funções até a última data com frequência", () => {
  const scouter = person({ id: "a1", branch: "adulto", section_id: null });
  const fn = (id: string, section_id: string, started_on: string, ended_on: string | null) => ({
    id,
    associate_id: "a1",
    kind: "escotista" as const,
    title: null,
    started_on,
    ended_on,
    section_id,
    section: null,
  });
  // passou da Alcateia para a Tropa em 12/12/2026, o último sábado com frequência do ano
  const functions = [fn("f1", "alc", "2025-01-01", "2026-12-12"), fn("f2", "tro", "2026-12-12", null)];
  const groupsOf = (year: number, lastDay: string | null) =>
    adultGroups({
      year,
      people: [scouter],
      functions,
      sections,
      areas: [],
      marked: new Set(),
      branchOrder: SCOUT_BRANCHES,
      lastDay,
    }).map((g) => g.title);

  it("o que começa na última data fica para o ano seguinte", () => {
    expect(groupsOf(2026, "2026-12-12")).toEqual(["Alcateia"]);
    expect(groupsOf(2027, "2027-12-11")).toEqual(["Tropa"]);
  });
  it("o que começa antes da última data já vale no ano", () => {
    expect(groupsOf(2026, "2026-12-19")).toEqual(["Tropa"]);
  });
  it("sem lançamentos no ano, vale até 31/12", () => {
    expect(groupsOf(2026, null)).toEqual(["Tropa"]);
  });
});

describe("adultGroups: a última função, escotista antes de dirigente", () => {
  const someone = person({ id: "a1", branch: "adulto", section_id: null });
  const fn = (id: string, kind: "escotista" | "dirigente", started_on: string, ended_on: string | null) => ({
    id,
    associate_id: "a1",
    kind,
    title: null,
    started_on,
    ended_on,
    section_id: kind === "escotista" ? "alc" : null,
    section: null,
  });
  const titles = (functions: ReturnType<typeof fn>[]) =>
    adultGroups({
      year: 2026,
      people: [someone],
      functions,
      sections,
      areas: [{ area_id: "dir", name: "Diretoria", short: "Diretoria", position: 0, color: null, associate_id: "a1" }],
      marked: new Set(),
      branchOrder: SCOUT_BRANCHES,
      lastDay: "2026-12-12",
    }).map((g) => g.title);

  it("escotista até março, dirigente desde junho: fica na Diretoria", () => {
    expect(
      titles([fn("f1", "escotista", "2025-01-01", "2026-03-01"), fn("f2", "dirigente", "2026-06-01", null)]),
    ).toEqual(["Diretoria"]);
  });
  it("as duas ao mesmo tempo: fica na seção", () => {
    expect(titles([fn("f1", "escotista", "2025-01-01", null), fn("f2", "dirigente", "2026-06-01", null)])).toEqual([
      "Alcateia",
    ]);
  });
  it("saiu da seção na última data: ainda é da seção no ano", () => {
    expect(
      titles([fn("f1", "escotista", "2025-01-01", "2026-12-12"), fn("f2", "dirigente", "2026-12-12", null)]),
    ).toEqual(["Alcateia"]);
  });
});

describe("adultGroups: área com membros automáticos", () => {
  it("Diretoria = quem tem função de dirigente no ano; a área escolhida vem antes pela ordem", () => {
    const a = person({ id: "d1", name: "ANA", nickname: null, branch: "adulto", section_id: null });
    const b = person({ id: "d2", name: "BIA", nickname: null, branch: "adulto", section_id: null });
    const director = (associate_id: string, started_on: string) => ({
      id: `f${associate_id}`,
      associate_id,
      kind: "dirigente" as const,
      title: null,
      started_on,
      ended_on: null,
      section_id: null,
      section: null,
    });
    const groups = adultGroups({
      year: 2026,
      people: [a, b],
      // Bia vira dirigente só na última data do ano: fica de fora de 2026
      functions: [director("d1", "2025-01-01"), director("d2", "2026-12-12")],
      sections,
      areas: [
        { area_id: "da", name: "Diretoria Administrativa", short: "DA", position: 0, color: null, associate_id: "d2" },
        {
          area_id: "dir",
          name: "Diretoria",
          short: "Diretoria",
          position: 9,
          color: null,
          associate_id: null,
          members_from: "dirigente",
        },
      ],
      marked: new Set(),
      branchOrder: SCOUT_BRANCHES,
      lastDay: "2026-12-12",
    });
    expect(groups.map((g) => [g.title, g.rows.map((r) => r.id)])).toEqual([
      ["DA", ["d2"]],
      ["Diretoria", ["d1"]],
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

describe("adultGroups: ordem escolhida nas áreas das Ações", () => {
  it("grupos pela posição da área; pessoas pela ordem dos membros; sem posição, depois e pelo nome", () => {
    const adult = (id: string, name: string) =>
      person({ id, name, nickname: null, branch: "adulto", section_id: null });
    const fn = (associate_id: string, kind: "escotista" | "dirigente", section_id: string | null) => ({
      id: `f${associate_id}`,
      associate_id,
      kind,
      title: null,
      started_on: "2025-01-01",
      ended_on: null,
      section_id,
      section: null,
    });
    const base = { color: null, associate_id: null };
    const pres = { area_id: "pres", name: "Presidência", short: "PRES", position: 0, color: null };
    const groups = adultGroups({
      year: 2026,
      people: [adult("a", "Ana"), adult("b", "Bia"), adult("c", "Caio"), adult("d", "Davi"), adult("e", "Eva")],
      functions: [
        fn("a", "escotista", "alc"),
        fn("b", "escotista", "alc"),
        fn("c", "escotista", "alc"),
        fn("d", "dirigente", null),
        fn("e", "dirigente", null),
      ],
      sections,
      areas: [
        {
          ...base,
          area_id: "alc-area",
          name: "Alcateia",
          short: "ALC",
          position: 1,
          section_id: "alc",
          member_order: ["c", "b"],
        },
        { ...pres, associate_id: "d", member_position: 2 },
        { ...pres, associate_id: "e", member_position: 1 },
      ],
      marked: new Set(),
      branchOrder: SCOUT_BRANCHES,
    });
    expect(groups.map((g) => [g.title, g.rows.map((r) => r.name)])).toEqual([
      ["PRES", ["Eva", "Davi"]],
      ["Alcateia", ["Caio", "Bia", "Ana"]],
    ]);
  });
});

describe("presencePercent", () => {
  it("SIM / (SIM + NÃO), ignora '–' e a confirmar", () => {
    expect(presencePercent(["sim", "nao", "na", null, "sim", "sim"])).toBe(75);
    expect(presencePercent(["na", null])).toBeNull();
  });
});

describe("anos da frequência", () => {
  it("começa em 2026 e vai até o ano que vem", () => {
    expect(attendanceYears("2026-12-16")).toEqual([2026, 2027]);
    expect(attendanceYears("2028-03-01")).toEqual([2026, 2027, 2028, 2029]);
  });
  it("inclui um ano escolhido além, nunca anteriores a 2026", () => {
    expect(attendanceYears("2026-12-16", [2024, 2025, 2030])).toEqual([2026, 2027, 2030]);
  });
  it("ano pedido antes de 2026 ou inválido cai no ano de hoje", () => {
    expect(attendanceYearOf("2025", "2027-05-10")).toBe(2027);
    expect(attendanceYearOf("abc", "2026-12-16")).toBe(2026);
    expect(attendanceYearOf("2027", "2026-12-16")).toBe(2027);
  });
});

describe("totalizadores", () => {
  it("pessoa: atividades com chamada, presença sobre presença + faltas", () => {
    expect(attendanceTotals(["ok", "f", "fj", "averiguar", "na", null, "ok"])).toEqual({
      activities: 5,
      present: 2,
      counted: 3,
      percent: 67,
    });
    expect(attendanceTotals(["sim", "nao", "na", null])).toEqual({
      activities: 2,
      present: 1,
      counted: 2,
      percent: 50,
    });
    expect(attendanceTotals([null, "na"])).toEqual({ activities: 0, present: 0, counted: 0, percent: null });
  });
  it("bloco: datas com chamada de alguém, sem os dias sem atividade; percentual sobre a soma", () => {
    expect(
      blockTotals([
        { marks: ["ok", "f", null, "ok"], off: [false, false, false, true] },
        { marks: ["ok", null, "fj", "ok"], off: [false, false, false, true] },
      ]),
    ).toEqual({ activities: 3, present: 2, counted: 3, percent: 67 });
  });
});
