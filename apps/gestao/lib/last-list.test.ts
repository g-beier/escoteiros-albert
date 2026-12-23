import { describe, expect, it } from "vitest";
import { associatesListHref, tasksListHref } from "./last-list";

describe("última lista lembrada", () => {
  it("mantém os filtros conhecidos", () => {
    expect(associatesListHref("/associados?ramo=lobinho&q=ana+b&ordem=ramo-desc")).toBe(
      "/associados?ramo=lobinho&q=ana+b&ordem=ramo-desc",
    );
    expect(tasksListHref("/acoes/lista?ano=2027&aba=acompanhamento&minhas=1")).toBe(
      "/acoes/lista?ano=2027&aba=acompanhamento&minhas=1",
    );
  });
  it("descarta o aviso de exclusão, parâmetros estranhos e vazios", () => {
    expect(associatesListHref("/associados?excluido=1&x=2&q=&ramo=senior")).toBe("/associados?ramo=senior");
  });
  it("outro endereço vira a lista sem filtros", () => {
    for (const raw of [undefined, null, "", "https://exemplo.com/associados?q=a", "//exemplo.com", "/associados/1?q=a"])
      expect(associatesListHref(raw)).toBe("/associados");
    expect(tasksListHref("/associados?q=a")).toBe("/acoes/lista");
  });
});
