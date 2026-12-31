import { describe, expect, it } from "vitest";
import {
  actionMonth,
  usualDueYear,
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
import { questionResolver, taskMotives, type PlanGoal } from "@/lib/tasks/group-plan";
import { originsInput, parseOrigins } from "@/lib/tasks/labels";

describe("quadro do plano", () => {
  it("o prazo da maioria vai para o título", () => {
    expect(usualDueYear([{ dueYear: 2029 }, { dueYear: 2028 }, { dueYear: 2029 }], 2028)).toBe(2029);
    expect(usualDueYear([], 2027)).toBe(2029);
  });
  it("mês da ação: prazo, evento ou primeiro mês marcado", () => {
    const task = { kind: "mes", cadence: "unica", dueOn: null, eventStartsOn: null, months: [] };
    expect(actionMonth({ ...task, dueOn: "2027-03-31" }, 2027)).toBe("2027-03");
    expect(actionMonth({ ...task, kind: "evento", eventStartsOn: "2026-12-12" }, 2027)).toBe("2026-12");
    expect(actionMonth({ ...task, kind: "sem_data", months: [6, 3] }, 2027)).toBe("2027-03");
    expect(actionMonth({ ...task, kind: "sem_data" }, 2027)).toBeNull();
    expect(actionMonth({ ...task, kind: "continua", cadence: "continua", months: [3] }, 2027)).toBeNull();
  });
});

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
    indicators: 1,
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

describe("taskMotives", () => {
  const sources = {
    catalog: [
      { code: "069", merged: ["070"], text: "Texto do cadastro?" },
      { code: "124", merged: [], text: "Fora do plano?" },
    ],
    indicators: [
      {
        code: "069",
        area: "Valores" as const,
        text: "Texto do plano?",
        merged: ["070"],
        answer: "parcial" as const,
        situation: "Vai bem.",
        currentText: null,
      },
    ],
    goals: [{ id: "g1", statement: "Ter *2*", dueYear: 2029, codes: ["069"] } as PlanGoal],
  };
  it("pergunta, diagnóstico e metas do ano; o código unido leva ao principal, uma vez só", () => {
    const motives = taskMotives(
      [
        { kind: "indicador", code: "070" },
        { kind: "indicador", code: "069" },
        { kind: "indicador", code: "124" },
        { kind: "outra", name: "Calendário" },
      ],
      sources,
    );
    expect(motives).toEqual([
      {
        code: "069",
        merged: ["070"],
        text: "Texto do plano?",
        plan: { answer: "parcial", situation: "Vai bem.", goals: [{ id: "g1", statement: "Ter *2*", dueYear: 2029 }] },
      },
      { code: "124", merged: [], text: "Fora do plano?", plan: null },
    ]);
  });
});

describe("questionResolver", () => {
  const questions = questionResolver([
    { code: "069", merged: ["070"], text: "Hoje?", plans: [{ year: 2027, text: "Em 2027?" }] },
  ]);
  it("o texto do ano da ação, uma vez por indicador, sempre o mesmo objeto", () => {
    const origins = [
      { kind: "indicador", code: "070" },
      { kind: "indicador", code: "069" },
      { kind: "indicador", code: "999" },
      { kind: "outra", name: "Calendário" },
    ] as const;
    expect(questions(origins, 2027)).toEqual([{ label: "069-070", text: "Em 2027?" }]);
    expect(questions(origins, 2028)).toEqual([{ label: "069-070", text: "Hoje?" }]);
    expect(questions(origins, 2027)[0]).toBe(questions([origins[0]], 2027)[0]);
  });
});
