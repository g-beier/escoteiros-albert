import { describe, expect, it } from "vitest";
import {
  chooseGroupPlan,
  compareIndicators,
  goalIssues,
  indicatorLabel,
  parseStatement,
  plainStatement,
  codeLines,
  toggleMark,
  type GroupPlan,
} from "@/lib/tasks/group-plan";
import { originsInput, parseOrigins } from "@/lib/tasks/labels";

describe("parseStatement", () => {
  it("separa quanto e o que se mede", () => {
    const text = "Ter *100%* dos jovens *demonstrando por meio de ações* a sua valorização da vida.";
    expect(parseStatement(text)).toEqual([
      { text: "Ter ", mark: null },
      { text: "100%", mark: "alvo" },
      { text: " dos jovens ", mark: null },
      { text: "demonstrando por meio de ações", mark: "medida" },
      { text: " a sua valorização da vida.", mark: null },
    ]);
    expect(plainStatement(text)).toBe("Ter 100% dos jovens demonstrando por meio de ações a sua valorização da vida.");
  });
  it("aceita ** e vários alvos", () => {
    expect(parseStatement("**100%** e *50%*").map((part) => part.mark)).toEqual(["alvo", null, "alvo"]);
  });
  it.each(["2 * 3 * 4", "um * sozinho", "* item\n* outro", "**", "* *", ""])("%j fica como texto", (text) => {
    expect(plainStatement(text)).toBe(text);
    expect(parseStatement(text).every((part) => part.mark === null)).toBe(true);
  });
});

describe("toggleMark", () => {
  it("marca a seleção sem os espaços das pontas e desmarca", () => {
    const marked = toggleMark("Ter 100% dos jovens", 3, 9);
    expect(marked).toEqual({ text: "Ter *100%* dos jovens", from: 5, to: 9 });
    expect(toggleMark(marked.text, marked.from, marked.to).text).toBe("Ter 100% dos jovens");
    expect(toggleMark(marked.text, 4, 10).text).toBe("Ter 100% dos jovens");
  });
  it("sem seleção, marca a palavra do cursor", () => {
    expect(toggleMark("Ter 80% deles", 5, 5).text).toBe("Ter *80%* deles");
  });
  it("nada a marcar: não muda", () => {
    expect(toggleMark("a  b", 2, 2).text).toBe("a  b");
    expect(toggleMark("a\nb", 0, 3).text).toBe("a\nb");
  });
});

describe("plano", () => {
  const plans: GroupPlan[] = [2026, 2027].map((startYear) => ({
    id: String(startYear),
    startYear,
    status: "rascunho",
  }));
  it("códigos em linhas de três", () => {
    expect(codeLines("127", ["128", "129", "131", "132", "133"])).toEqual(["127-128-129", "131-132-133"]);
    expect(codeLines("059")).toEqual(["059"]);
  });
  it("abre a edição do ano; em novembro, a do seguinte", () => {
    expect(chooseGroupPlan(plans, "2026-10-31")?.startYear).toBe(2026);
    expect(chooseGroupPlan(plans, "2026-11-01")?.startYear).toBe(2027);
    expect(chooseGroupPlan(plans, "2028-05-01")?.startYear).toBe(2027);
    expect(chooseGroupPlan(plans, "2025-01-01")?.startYear).toBe(2027);
    expect(chooseGroupPlan(plans, "2026-11-01", 2026)?.startYear).toBe(2026);
    expect(chooseGroupPlan(plans, "2026-11-01", 2020)).toBeNull();
    expect(chooseGroupPlan([], "2026-11-01")).toBeNull();
  });
  it("ordena pelas áreas do documento e pelo código", () => {
    const list = [
      { area: "Gestão", code: "085" },
      { area: "Valores", code: "G01" },
      { area: "Valores", code: "011" },
    ];
    expect(list.sort(compareIndicators).map((item) => item.code)).toEqual(["011", "G01", "085"]);
  });
  it("junta os códigos unidos", () => expect(indicatorLabel("069", ["070", "071"])).toBe("069-070-071"));
  it("meta pede texto e indicador", () => {
    const data = new FormData();
    expect(goalIssues(data).map((issue) => issue.field)).toEqual(["statement", "code"]);
    data.set("statement", "Ter *100%*");
    data.append("code", "059");
    expect(goalIssues(data)).toEqual([]);
  });
});

describe("origem com indicador do grupo", () => {
  it("lê G01 junto dos do catálogo", () => {
    expect(originsInput(parseOrigins("069-G01; g2; 59; Doc01"))).toBe("069; G01; G02; 059; Doc01");
  });
});
