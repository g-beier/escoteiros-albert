import { describe, expect, it } from "vitest";
import type { FunctionKind } from "./controls";
import {
  listRows,
  listSortParam,
  matchesQuery,
  nextListSort,
  parseListSort,
  rowSearchText,
  searchText,
  sortListRows,
} from "./list";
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
const scouterOf = new Map([["Eva", ["Tropa B"]]]);
const names = (list: ReturnType<typeof listRows>) => list.map((row) => row.associate.name);

describe("lista de associados", () => {
  it("a busca acha pela seção, equipe, ramo e função, além do nome", () => {
    const youth = { ...person("Ana", "lobinho", "a1"), section: "Alcateia", patrol: "Matilha Cinza" };
    const list = listRows([youth, rows[4], rows[5]], kinds, new Map([["Eva", ["Alcateia"]]]));
    const found = (q: string) => list.filter((row) => matchesQuery(rowSearchText(row), q)).map((r) => r.associate.name);
    expect(found("alcateia")).toEqual(["Ana", "Eva"]);
    expect(found("cinza")).toEqual(["Ana"]);
    expect(found("lobinho")).toEqual(["Ana"]);
    expect(found("diretor")).toEqual(["Eva", "Fábio"]);
    expect(found("alcateia escotista")).toEqual(["Eva"]);
  });

  it("separa os vínculos: ramo, seções, equipe e funções em campos próprios", () => {
    const youth = { ...person("Ana", "escoteiro", "t1"), section: "Tropa A", patrol: "Lobo" };
    const [ana, eva, gil] = listRows([youth, rows[4], rows[6]], kinds, scouterOf);
    expect(ana).toMatchObject({ branch: "escoteiro", sections: ["Tropa A"], patrol: "Lobo", functions: [] });
    expect(eva).toMatchObject({ branch: "adulto", sections: ["Tropa B"], patrol: null });
    expect(eva.functions).toEqual(["escotista", "dirigente"]);
    expect(gil.functions).toEqual(["honorifico", "comissao_fiscal"]);
  });
  it("busca sem acento e sem maiúsculas, no nome e no apelido, todas as palavras", () => {
    expect(matchesQuery("José Antônio", "jose ANTO")).toBe(true);
    expect(matchesQuery("José Antônio", "antonio jose")).toBe(true);
    expect(matchesQuery("Ana", "bia")).toBe(false);
    expect(matchesQuery("Ana", " ")).toBe(true);
    expect(matchesQuery(searchText({ ...person("Mariana Souza", "lobinho"), nickname: "Manu" }), "manu")).toBe(true);
  });
});

describe("ordem da lista", () => {
  const list = listRows(
    [
      { ...rows[0], section: "Tropa B", birth_date: "2012-01-01" },
      { ...rows[1], section: "Tropa A", birth_date: "2013-01-01" },
      rows[2],
      { ...rows[3], section: "Alcateia", birth_date: "2016-01-01" },
      rows[4],
      rows[5],
      rows[6],
    ],
    kinds,
    scouterOf,
  );
  it("lê e escreve ?ordem=; a padrão (nome A→Z) não vai para a URL", () => {
    expect(parseListSort(undefined)).toEqual({ field: "nome", dir: "asc" });
    expect(parseListSort("secao-desc")).toEqual({ field: "secao", dir: "desc" });
    expect(parseListSort("idade")).toEqual({ field: "nome", dir: "asc" });
    expect(listSortParam({ field: "nome", dir: "asc" })).toBeNull();
    expect(listSortParam({ field: "ramo", dir: "desc" })).toBe("ramo-desc");
    expect(nextListSort({ field: "ramo", dir: "asc" }, "ramo")).toEqual({ field: "ramo", dir: "desc" });
    expect(nextListSort({ field: "ramo", dir: "desc" }, "nome")).toEqual({ field: "nome", dir: "asc" });
  });
  it("ordena por nome, ramo (ordem dos ramos), seção e nascimento; vazios no fim nas duas direções", () => {
    expect(names(sortListRows(list, { field: "nome", dir: "asc" }))).toEqual([
      "Ana",
      "Bia",
      "Caio",
      "Duda",
      "Eva",
      "Fábio",
      "Gil",
    ]);
    expect(names(sortListRows(list, { field: "ramo", dir: "asc" }))).toEqual([
      "Duda",
      "Ana",
      "Bia",
      "Caio",
      "Eva",
      "Fábio",
      "Gil",
    ]);
    expect(names(sortListRows(list, { field: "secao", dir: "asc" }))).toEqual([
      "Duda",
      "Ana",
      "Bia",
      "Eva",
      "Caio",
      "Fábio",
      "Gil",
    ]);
    expect(names(sortListRows(list, { field: "nascimento", dir: "desc" })).slice(0, 4)).toEqual([
      "Duda",
      "Ana",
      "Bia",
      "Caio",
    ]);
    expect(names(sortListRows(list, { field: "funcao", dir: "asc" }))).toEqual([
      "Eva",
      "Fábio",
      "Gil",
      "Ana",
      "Bia",
      "Caio",
      "Duda",
    ]);
  });
});
