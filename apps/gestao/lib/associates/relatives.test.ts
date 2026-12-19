import { describe, expect, it } from "vitest";
import {
  activeRelativeIds,
  familyChoices,
  guardianOrder,
  kinshipNoteError,
  relativeHomes,
  kinshipText,
  linkableRelatives,
  linksByAssociate,
  relativeRows,
  roleText,
  siblingText,
  type RelativeLink,
} from "./relatives";

const link = (associate_id: string, relative_id: string, extra: Partial<RelativeLink> = {}): RelativeLink => ({
  id: `${associate_id}-${relative_id}`,
  associate_id,
  relative_id,
  relative_name: relative_id,
  relative_associate_id: null,
  kinship: "mae",
  kinship_note: null,
  legal: true,
  financial: false,
  position: 0,
  sibling_count: 0,
  ...extra,
});

describe("responsáveis", () => {
  it("parentesco e papéis em texto", () => {
    expect(kinshipText(link("a", "r"))).toBe("Mãe");
    expect(kinshipText(link("a", "r", { kinship: "outro", kinship_note: "Irmã" }))).toBe("Irmã");
    expect(kinshipText(link("a", "r", { kinship: "outro" }))).toBe("Outro");
    expect(roleText({ legal: true })).toBe("responsável legal");
    expect(roleText({ legal: false })).toBe("familiar");
    expect(siblingText(1)).toBe("compartilhado com 1 irmão");
    expect(siblingText(2)).toBe("compartilhado com 2 irmãos");
  });
  it("descrição obrigatória só para outro", () => {
    expect(kinshipNoteError("mae", null)).toBeNull();
    expect(kinshipNoteError("outro", null)).toMatch(/Descreva/);
    expect(kinshipNoteError("outro", "x".repeat(41))).toMatch(/40/);
    expect(kinshipNoteError("outro", "Avó")).toBeNull();
  });
  it("vínculos por jovem, em ordem; linhas da matriz; ativos pelo jovem", () => {
    const links = [
      link("a", "tio", { kinship: "outro", kinship_note: "Tio", legal: false }),
      link("a", "pai", { kinship: "pai" }),
      link("a", "mae"),
      link("b", "mae"),
    ];
    const by = linksByAssociate(links);
    expect(by.get("a")!.map((l) => l.relative_id)).toEqual(["mae", "pai", "tio"]);
    const active = activeRelativeIds(links, new Set(["b"]));
    expect([...active]).toEqual(["mae"]);
    expect(relativeRows(by.get("a")!, active)).toEqual([
      {
        id: "mae",
        name: "mae",
        relative: true,
        audiences: ["responsavel"],
        active: true,
        detail: "Mãe",
        relativeRole: "responsável legal",
      },
      {
        id: "pai",
        name: "pai",
        relative: true,
        audiences: ["responsavel"],
        active: false,
        detail: "Pai",
        relativeRole: "responsável legal",
      },
      {
        id: "tio",
        name: "tio",
        relative: true,
        audiences: ["responsavel"],
        active: false,
        detail: "Tio",
        relativeRole: "familiar",
      },
    ]);
  });
  it("responsável que também é associado ativo sai da matriz; desligado, volta", () => {
    const links = [link("a", "mae", { relative_associate_id: "adulta" }), link("a", "pai", { kinship: "pai" })];
    const ids = (active: Set<string>) => relativeRows(links, new Set(["mae", "pai"]), active).map((r) => r.id);
    expect(ids(new Set(["a", "adulta"]))).toEqual(["pai"]);
    expect(ids(new Set(["a"]))).toEqual(["mae", "pai"]);
  });
  it("vincular existente: só os que não estão ligados ao jovem, por nome", () => {
    const relatives = [
      { id: "2", name: "Zélia", associate_id: null, notes: null },
      { id: "1", name: "Ana", associate_id: null, notes: null },
      { id: "3", name: "Bruno", associate_id: null, notes: null },
    ];
    expect(linkableRelatives(relatives, [{ relative_id: "3" }]).map((r) => r.name)).toEqual(["Ana", "Zélia"]);
  });
});

describe("relativeHomes", () => {
  const l = (associate_id: string, relative_id: string, kinship: "mae" | "pai" | "outro", legal: boolean) => ({
    associate_id,
    relative_id,
    kinship,
    legal,
  });
  const order = new Map([
    ["isa", 0],
    ["sol", 1],
    ["bia", 2],
    ["davi", 3],
  ]);

  it("legal, depois mãe/pai, depois o primeiro da lista; fora da lista não conta", () => {
    const homes = relativeHomes(
      [
        l("isa", "luana", "outro", false),
        l("sol", "luana", "mae", true),
        l("isa", "roberto", "pai", true),
        l("sol", "roberto", "outro", false),
        l("bia", "avo", "outro", false),
        l("davi", "avo", "outro", false),
        l("davi", "tia", "outro", false),
        l("bia", "tia", "mae", false),
        l("fora", "x", "mae", true),
      ],
      order,
    );
    expect(Object.fromEntries(homes)).toEqual({ luana: "sol", roberto: "isa", avo: "bia", tia: "bia" });
  });
});

describe("guardianOrder", () => {
  const l = (relative_name: string, kinship: "mae" | "pai" | "outro", legal: boolean, position: number) => ({
    relative_name,
    kinship,
    legal,
    position,
  });

  it("legais primeiro, depois mãe/pai, depois outro; no grupo, a ordem do cadastro", () => {
    // Isa sozinha na tela: Luana ("outro", não legal) cadastrada antes do Roberto (pai legal)
    expect(
      guardianOrder([l("Luana", "outro", false, 1), l("Roberto", "pai", true, 2)]).map((x) => x.relative_name),
    ).toEqual(["Roberto", "Luana"]);
    expect(
      guardianOrder([
        l("Tia", "outro", false, 1),
        l("Mãe", "mae", false, 2),
        l("Avó guardiã", "outro", true, 3),
        l("Pai", "pai", true, 4),
      ]).map((x) => x.relative_name),
    ).toEqual(["Pai", "Avó guardiã", "Mãe", "Tia"]);
  });
});

describe("familyChoices", () => {
  const relatives = [
    { id: "r1", name: "Ana Mãe", associate_id: null },
    { id: "r2", name: "Bia Escotista", associate_id: "a2" },
  ];
  const associates = [
    { id: "a1", name: "Caio Chefe", active: true, branch: "adulto" },
    { id: "a2", name: "Bia Escotista", active: true, branch: "adulto" },
    { id: "a3", name: "Davi Antigo", active: false, branch: "adulto" },
    { id: "a4", name: "Eva Pioneira", active: true, branch: "pioneiro" },
  ];
  it("familiares primeiro; associados ativos que ainda não são familiar depois, como a:<id>", () =>
    expect(familyChoices(relatives, associates)).toEqual([
      { value: "r1", label: "ANA MÃE", kind: "familiar" },
      { value: "r2", label: "BIA ESCOTISTA · associado", kind: "familiar" },
      { value: "a:a1", label: "CAIO CHEFE · associado", kind: "associado" },
      { value: "a:a4", label: "EVA PIONEIRA · associado (jovem)", kind: "associado" },
    ]));
  it("deixa de fora a própria pessoa (retorno)", () =>
    expect(familyChoices(relatives, associates, "a2").map((c) => c.value)).toEqual(["r1", "a:a1", "a:a4"]));
});
