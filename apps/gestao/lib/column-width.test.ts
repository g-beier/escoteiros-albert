import { describe, expect, it } from "vitest";
import { NAME_WIDTH, nameWidthOf } from "./column-width";

describe("nameWidthOf", () => {
  it("lê o cookie, limita e usa o padrão quando inválido", () => {
    expect(nameWidthOf("250")).toBe(250);
    expect(nameWidthOf("50")).toBe(NAME_WIDTH.min);
    expect(nameWidthOf("9999")).toBe(NAME_WIDTH.max);
    expect(nameWidthOf("abc")).toBe(NAME_WIDTH.default);
    expect(nameWidthOf(undefined)).toBe(NAME_WIDTH.default);
  });
});
