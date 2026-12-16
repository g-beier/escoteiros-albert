import { describe, expect, it } from "vitest";
import type { FunctionKind } from "./controls";
import { byRegistration, cardSorts, listGroups, matchesQuery, nextCardSort, sortRows, withCardSort } from "./list";
import type { AssociateProfile, ScoutBranch } from "./model";

const person = (name: string, branch: ScoutBranch, section_id: string | null = null): AssociateProfile => ({
  id: name,
  name,
  branch,
  active: true,
  section_id,
  section: null,
  patrol_id: null,
  patrol: null,
  birth_date: null,
  promise_date: null,
  joined_on: null,
  notes: null,
  left_on: null,
});
const rows = [
  person("Bia", "escoteiro", "t2"),
  person("Ana", "escoteiro", "t1"),
  person("Caio", "escoteiro"),
  person("Duda", "lobinho", "a1"),
  person("Eva", "adulto"),
  person("Fábio", "adulto"),
  person("Gil", "adulto"),
];
const kinds = new Map<string, Set<FunctionKind>>([
  ["Eva", new Set(["escotista", "dirigente"])],
  ["Fábio", new Set(["dirigente"])],
  ["Gil", new Set(["honorifico", "comissao_fiscal"])],
]);
const shape = (groups: ReturnType<typeof listGroups>) =>
  groups.map((g) => `${g.level}:${g.label}(${g.count}):${g.rows.map((r) => r.name).join(",")}`);

describe("lista de associados", () => {
  it("aba Todos: só por ramo, sem seções; adultos por função", () => {
    expect(shape(listGroups(rows, "", kinds))).toEqual([
      "root:Lobinho(1):Duda",
      "root:Escoteiro(3):Ana,Bia,Caio",
      "root:Adultos(3):",
      "sub:Escotistas(1):Eva",
      "sub:Diretores(2):Eva,Fábio",
      "sub:Honoríficos(1):Gil",
      "sub:Comissão Fiscal(1):Gil",
    ]);
  });
  it("aba de um ramo: um grupo só; Adultos só os subgrupos", () => {
    expect(shape(listGroups(rows, "escoteiro", kinds))).toEqual(["root:Escoteiro(3):Ana,Bia,Caio"]);
    expect(listGroups(rows, "adulto", kinds).map((g) => g.label)).toEqual([
      "Escotistas",
      "Diretores",
      "Honoríficos",
      "Comissão Fiscal",
    ]);
    expect(listGroups(rows, "adulto").map((g) => [g.label, g.count])).toEqual([["Sem função", 3]]);
    expect(listGroups(rows, "senior")).toEqual([]);
  });
  it("busca sem acento e sem maiúsculas", () => {
    expect(matchesQuery("José Antônio", "jose ANTO")).toBe(true);
    expect(matchesQuery("Ana", "bia")).toBe(false);
    expect(matchesQuery("Ana", " ")).toBe(true);
  });
  it("divide os jovens em registro definitivo e provisório só quando há provisório", () => {
    const youth = [person("Ana", "lobinho"), { ...person("Bia", "lobinho"), registration: "provisorio" as const }];
    expect(shape(byRegistration("a1", [youth[0]]))).toEqual(["root:(1):Ana"]);
    expect(shape(byRegistration("a1", youth))).toEqual([
      "sub:Registro definitivo(1):Ana",
      "sub:Registro provisório(1):Bia",
    ]);
    expect(shape(byRegistration("a1", [youth[1]]))).toEqual(["sub:Registro provisório(1):Bia"]);
  });
});

describe("ordem dos cartões", () => {
  const at = (name: string, birth: string | null, section: string | null, patrol: string | null) => ({
    ...person(name, "escoteiro"),
    birth_date: birth,
    section,
    patrol,
  });
  const card = [
    at("Caio", "2013-05-01", "Tropa", "Águia"),
    at("Ana", null, "Tropa", "Lobo"),
    at("Bia", "2012-01-10", "Tropa", null),
    at("Duda", "2012-01-10", "Tropa", "Águia"),
  ];
  const names = (rows: AssociateProfile[]) => rows.map((row) => row.name);

  it("lê só valores conhecidos e deixa a padrão (nome crescente) fora da URL", () => {
    const sorts = cardSorts([
      "lobinho:nascimento-desc",
      "Tropa Sênior:equipe",
      "x:idade",
      "y:nome",
      "z:nome-desc",
      ":nascimento",
    ]);
    expect([...sorts]).toEqual([
      ["lobinho", { field: "nascimento", dir: "desc" }],
      ["Tropa Sênior", { field: "equipe", dir: "asc" }],
      ["z", { field: "nome", dir: "desc" }],
    ]);
    expect(withCardSort(sorts, "lobinho", { field: "nome", dir: "asc" })).toEqual([
      "Tropa Sênior:equipe",
      "z:nome-desc",
    ]);
    expect(withCardSort(sorts, "escoteiro", { field: "nascimento", dir: "desc" })).toContain(
      "escoteiro:nascimento-desc",
    );
  });

  it("o mesmo cabeçalho inverte a direção; outro começa crescente", () => {
    expect(nextCardSort({ field: "nascimento", dir: "asc" }, "nascimento")).toEqual({
      field: "nascimento",
      dir: "desc",
    });
    expect(nextCardSort({ field: "nascimento", dir: "desc" }, "nascimento")).toEqual({
      field: "nascimento",
      dir: "asc",
    });
    expect(nextCardSort({ field: "nascimento", dir: "desc" }, "nome")).toEqual({ field: "nome", dir: "asc" });
  });

  it("ordena por nome, nascimento e seção › equipe nas duas direções, vazios sempre no fim", () => {
    const asc = (field: "nome" | "nascimento" | "equipe") => ({ field, dir: "asc" as const });
    const desc = (field: "nome" | "nascimento" | "equipe") => ({ field, dir: "desc" as const });
    expect(names(sortRows(card, asc("nome")))).toEqual(["Ana", "Bia", "Caio", "Duda"]);
    expect(names(sortRows(card, desc("nome")))).toEqual(["Duda", "Caio", "Bia", "Ana"]);
    expect(names(sortRows(card, asc("nascimento")))).toEqual(["Bia", "Duda", "Caio", "Ana"]);
    expect(names(sortRows(card, desc("nascimento")))).toEqual(["Caio", "Bia", "Duda", "Ana"]);
    expect(names(sortRows(card, asc("equipe")))).toEqual(["Caio", "Duda", "Ana", "Bia"]);
    expect(names(sortRows(card, desc("equipe")))).toEqual(["Ana", "Caio", "Duda", "Bia"]);
    const scouter = { ...person("Eva", "adulto"), section: null };
    expect(
      names(
        sortRows([at("Zé", null, null, null), scouter], asc("equipe"), (row) =>
          row.id === "Eva" ? ["Alcateia"] : undefined,
        ),
      ),
    ).toEqual(["Eva", "Zé"]);
  });
});
