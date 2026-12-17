import { describe, expect, it } from "vitest";
import { compareResponsibles, monthCard, responsibleGroups, type MonthCard } from "@/lib/tasks/monthly";
import type { Responsible, TaskRow } from "@/lib/tasks/model";

// ordem de Configurações › Áreas (como no organograma); adultos não têm posição
const AREAS = ["PRES", "DME", "DA", "DF", "Lobinho"];
const rank = (name: string) => {
  const index = AREAS.indexOf(name);
  return index < 0 ? Number.POSITIVE_INFINITY : index;
};
const keys = (names: string[]) => names.map((name) => ({ rank: rank(name), name }));

const card = (id: string, names: string[], key = names.join("|")) =>
  ({
    task: { id },
    responsible: names.join(", "),
    responsibleKey: key,
    responsibleSort: keys(names),
    fill: "",
  }) as unknown as MonthCard;

describe("grupos de responsável", () => {
  it("ordena pelo principal na ordem das áreas, depois pelos demais; adultos depois das áreas, a definir por último", () => {
    const lists = [
      ["DF", "Zanini"],
      ["DA"],
      ["DF"],
      ["DF", "Etiane"],
      [],
      ["Ricardo", "Etiane", "Gustav"],
      ["Ricardo"],
      ["DF", "DME"],
      ["Lobinho"],
      ["PRES", "DF"],
      ["Ana"],
    ];
    expect(
      [...lists]
        .map(keys)
        .sort(compareResponsibles)
        .map((list) => list.map((k) => k.name)),
    ).toEqual([
      ["PRES", "DF"],
      ["DA"],
      ["DF"],
      ["DF", "DME"],
      ["DF", "Etiane"],
      ["DF", "Zanini"],
      ["Lobinho"],
      ["Ana"],
      ["Ricardo"],
      ["Ricardo", "Etiane", "Gustav"],
      [],
    ]);
  });

  it("a ordem importa: Ricardo e Etiane não é o mesmo grupo que Etiane e Ricardo", () => {
    const groups = responsibleGroups([
      card("1", ["Ricardo", "Etiane"]),
      card("2", ["Etiane", "Ricardo"]),
      card("3", ["Ricardo", "Etiane"]),
    ]);
    expect(groups.map((g) => [g.responsible, g.cards.map((c) => c.task.id)])).toEqual([
      ["Etiane, Ricardo", ["2"]],
      ["Ricardo, Etiane", ["1", "3"]],
    ]);
  });

  it("junta pela identidade, não pelo nome (dois adultos com o mesmo apelido ficam separados)", () => {
    const groups = responsibleGroups([card("1", ["Ana"], "a:1"), card("2", ["Ana"], "a:2"), card("3", ["Ana"], "a:1")]);
    expect(groups.map((g) => g.cards.map((c) => c.task.id))).toEqual([["1", "3"], ["2"]]);
  });

  it("seção de serviço entra na posição da área da seção do mês", () => {
    const service: Responsible = {
      associateId: null,
      areaId: null,
      service: true,
      label: "Seção de serviço",
      name: "Seção de serviço",
      color: null,
      sectionId: null,
    };
    const lobinho: Responsible = {
      associateId: null,
      areaId: "lob",
      service: false,
      label: "Lobinho",
      name: "Alcateia",
      color: null,
      sectionId: "s1",
    };
    const task = {
      id: "t",
      planId: "p",
      kind: "continua",
      cadence: "continua",
      unit: "grupo",
      months: [],
      responsibles: [service],
      sectionIds: [],
      people: [],
      origins: [],
    } as unknown as TaskRow;
    const built = monthCard({
      task,
      month: "2027-03-01",
      checks: new Map(),
      plan: { startsOn: "2026-11-01", year: 2027 },
      today: "2027-03-10",
      sectionName: () => "Alcateia",
      branchOf: () => "lobinho",
      service: () => lobinho,
      areaRank: (id) => (id === "lob" ? 4 : undefined),
    });
    expect(built.responsibleSort).toEqual([{ rank: 4, name: "Lobinho" }]);
  });
});
