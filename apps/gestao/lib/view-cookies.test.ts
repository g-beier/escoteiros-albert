import { describe, expect, it } from "vitest";
import { FEES_FOLDED, viewCookie, viewList } from "./view-cookies";

const valueOf = (cookie: string) => decodeURIComponent(cookie.split("; ")[0].split("=").slice(1).join("="));

describe("preferências de tela em cookie", () => {
  it("guarda listas com acento, vírgula e ponto e vírgula", () => {
    const names = ["Alcateia Única, manhã", "Tropa; tarde"];
    expect(viewList(valueOf(viewCookie(FEES_FOLDED, names)))).toEqual(names);
  });
  it("vazio apaga o cookie", () => {
    expect(viewCookie(FEES_FOLDED, [])).toContain("Max-Age=0");
    expect(viewCookie(FEES_FOLDED, "")).toContain("Max-Age=0");
  });
  it("valor estragado vira lista vazia", () => {
    expect(viewList(undefined)).toEqual([]);
    expect(viewList("a,b")).toEqual([]);
    expect(viewList('{"a":1}')).toEqual([]);
  });
});
