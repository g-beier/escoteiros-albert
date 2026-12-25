import { describe, expect, it } from "vitest";
import { initials, displayCase, shortPersonName, titleCasePt, upperCaseName } from "@geas/ui/lib/text";

// Nomes fictícios.
describe("displayCase (breadcrumbs)", () => {
  it("capitaliza nomes em maiúsculas, com partículas em minúsculas", () => {
    expect(displayCase("JOSÉ AUGUSTO DA SILVA")).toBe("José Augusto da Silva");
    expect(displayCase("ANA DOS SANTOS E SOUZA")).toBe("Ana dos Santos e Souza");
    expect(titleCasePt("MARIA-CLARA DE ÁVILA")).toBe("Maria-Clara de Ávila");
  });
  it("deixa como está o que não está todo em maiúsculas, e siglas soltas", () => {
    expect(displayCase("Vida escoteira")).toBe("Vida escoteira");
    expect(displayCase("Ana da Silva")).toBe("Ana da Silva");
    expect(displayCase("PDF")).toBe("PDF");
  });
});

it("formata nomes completos e apelidos para exibição", () => {
  expect(upperCaseName("João da Silva")).toBe("JOÃO DA SILVA");
  expect(titleCasePt("BIA DA LUZ")).toBe("Bia da Luz");
  expect(titleCasePt("ana-clara")).toBe("Ana-Clara");
});

it("iniciais: primeiro e último nome; um nome só, uma letra", () => {
  expect(["Tropa Sênior", "Alcateia", "clã dos pioneiros", " Tropa  Élia "].map(initials)).toEqual([
    "TS",
    "A",
    "CP",
    "TÉ",
  ]);
});

it("nome curto: apelido, senão o primeiro nome, só com as iniciais maiúsculas", () => {
  expect(shortPersonName("MARIA CLARA SOUZA")).toBe("Maria");
  expect(shortPersonName("maria clara", "BIA")).toBe("Bia");
  expect(shortPersonName("ANA-CLARA DA LUZ", "  ")).toBe("Ana-Clara");
});
