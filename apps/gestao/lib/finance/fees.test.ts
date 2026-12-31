import { describe, expect, it } from "vitest";
import {
  annualAmounts,
  brazilHolidays,
  buildFeeRows,
  cellState,
  feeAmounts,
  feeBalance,
  feePayers,
  siblingPrices,
  withAdultExemptions,
  groupFeeSuggestions,
  chargedMonths,
  monthsInGroup,
  priceForAssociate,
  dueDate,
  easter,
  monthSummary,
  overdueRanking,
  suggestFeeMonths,
  todayInSaoPaulo,
  type FeeSplit,
} from "./fees";

describe("feriados", () => {
  it("calcula a Páscoa e os feriados móveis", () => {
    expect(easter(2026).toISOString().slice(0, 10)).toBe("2026-04-05");
    const holidays = brazilHolidays(2026);
    for (const day of ["2026-02-16", "2026-02-17", "2026-04-03", "2026-06-04", "2026-04-21", "2026-11-20"])
      expect(holidays.has(day)).toBe(true);
  });
});

describe("dueDate", () => {
  it("dia fixo, mesmo caindo no domingo", () => {
    expect(dueDate(2026, 5, { dueRule: "dia_fixo", dueDay: 10 })).toBe("2026-05-10");
  });
  it("fim do mês", () => {
    expect(dueDate(2026, 4, { dueRule: "fim_do_mes", dueDay: 10 })).toBe("2026-04-30");
    expect(dueDate(2028, 2, { dueRule: "fim_do_mes", dueDay: 10 })).toBe("2028-02-29");
  });
  it("N-ésimo dia útil pula fins de semana e feriados", () => {
    // março/2026 começa num domingo: 1º dia útil = 02/03; 10º = 13/03
    expect(dueDate(2026, 3, { dueRule: "dia_util", dueDay: 1 })).toBe("2026-03-02");
    expect(dueDate(2026, 3, { dueRule: "dia_util", dueDay: 10 })).toBe("2026-03-13");
    // abril/2026: Sexta-feira Santa (03/04) e Tiradentes (21/04)
    expect(dueDate(2026, 4, { dueRule: "dia_util", dueDay: 2 })).toBe("2026-04-02");
    expect(dueDate(2026, 4, { dueRule: "dia_util", dueDay: 3 })).toBe("2026-04-06");
    expect(dueDate(2026, 4, { dueRule: "dia_util", dueDay: 14 })).toBe("2026-04-22");
  });
});

describe("cellState", () => {
  const record = { associateId: "a", month: 3, status: "pago" as const, note: null, splitIds: [] };
  it("registro manda; sem registro, atrasado só depois do vencimento", () => {
    expect(cellState(record, "2026-03-10", "2026-05-01", false)).toBe("pago");
    expect(cellState({ ...record, status: "atencao" }, "2026-03-10", "2026-03-01", false)).toBe("atencao");
    expect(cellState(undefined, "2026-03-10", "2026-03-10", false)).toBe("vazio");
    expect(cellState(undefined, "2026-03-10", "2026-03-11", false)).toBe("atrasado");
    expect(cellState(undefined, "2026-03-10", "2026-03-11", true)).toBe("sugestao");
  });
  it("hoje no fuso de São Paulo", () => {
    expect(todayInSaoPaulo(new Date("2026-03-11T02:00:00Z"))).toBe("2026-03-10");
  });
});

describe("suggestFeeMonths", () => {
  const split = (splitId: string, associateId: string, entryDate: string, linkedPeriods: number[] = []): FeeSplit => ({
    splitId,
    associateId,
    entryId: "e",
    entryDate,
    amountCents: 3000,
    description: "",
    linkedPeriods,
  });
  it("usa o mês do lançamento; se ocupado ou fora de março–dezembro, o primeiro livre", () => {
    const result = suggestFeeMonths(
      2026,
      [
        split("s1", "a", "2026-04-08"),
        split("s2", "a", "2026-04-20"),
        split("s3", "b", "2026-01-15"),
        split("s4", "b", "2026-05-02", [202605]),
        split("s5", "c", "2025-12-01"),
      ],
      [{ associateId: "a", month: 3, status: "pago", note: null, splitIds: [] }],
    );
    expect(result).toEqual([
      { associateId: "b", month: 3, splitId: "s3", status: "pago" },
      { associateId: "a", month: 4, splitId: "s1", status: "pago" },
      { associateId: "a", month: 5, splitId: "s2", status: "pago" },
    ]);
  });
});

describe("groupFeeSuggestions", () => {
  const split = (splitId: string, entryDate: string): FeeSplit => ({
    splitId,
    associateId: "a",
    entryId: `e-${splitId}`,
    entryDate,
    amountCents: 6000,
    description: "Mensalidade",
    linkedPeriods: [],
  });
  it("junta por rateio, na ordem da data, com os meses em ordem", () => {
    const groups = groupFeeSuggestions(
      [
        { associateId: "a", month: 5, splitId: "s2", status: "pago" },
        { associateId: "a", month: 4, splitId: "s2", status: "atencao", note: "pagou R$ 30,00 de R$ 60,00" },
        { associateId: "a", month: 3, splitId: "s1", status: "pago" },
        { associateId: "a", month: 6, splitId: "sumiu", status: "pago" },
      ],
      { a: [split("s2", "2026-04-02"), split("s1", "2026-03-05")] },
    );
    expect(groups.map((g) => [g.split.splitId, g.months.map((m) => m.month)])).toEqual([
      ["s1", [3]],
      ["s2", [4, 5]],
    ]);
  });
});

describe("feePayers", () => {
  it("irmãos ficam com o mesmo responsável; a mãe associada entra na família", () => {
    const payers = feePayers([
      { associateId: "bruno", relativeId: "marta", relativeName: "Marta", relativeAssociateId: "marta-escotista" },
      { associateId: "lia", relativeId: "marta", relativeName: "Marta", relativeAssociateId: "marta-escotista" },
      { associateId: "caio", relativeId: "paulo", relativeName: "Paulo", relativeAssociateId: null },
    ]);
    expect(payers.bruno).toEqual({ key: "marta", name: "Marta" });
    expect(payers.lia).toEqual(payers.bruno);
    expect(payers["marta-escotista"]).toEqual(payers.bruno);
    expect(payers.caio).toEqual({ key: "paulo", name: "Paulo" });
    expect(payers.edu).toBeUndefined();
  });
});

describe("desconto de irmãos e adulto isento (070)", () => {
  const price = { monthlyCents: 6000, discountPct: 0, deadline: null, siblingDiscountPct: 25, siblingDiscountFrom: 2 };
  const kid = (id: string, birthDate: string | null, extra = {}) => ({
    id,
    name: id,
    branch: "escoteiro",
    active: true,
    birthDate,
    ...extra,
  });
  const payers = {
    ana: { key: "mae", name: "Mãe" },
    bia: { key: "mae", name: "Mãe" },
    caio: { key: "mae", name: "Mãe" },
    davi: { key: "pai", name: "Pai" },
  };
  it("do 2º irmão em diante, do mais velho para o mais novo; sem nascimento por último", () => {
    const result = siblingPrices(
      [kid("bia", "2015-01-01"), kid("ana", "2012-05-01"), kid("caio", null), kid("davi", "2014-01-01")],
      payers,
      [],
      price,
    );
    expect(result).toEqual({ bia: { rank: 2, monthlyCents: 4500 }, caio: { rank: 3, monthlyCents: 4500 } });
  });
  it("isento, inativo e adulto não contam; a partir do 3º", () => {
    const result = siblingPrices(
      [kid("ana", "2012-05-01"), kid("bia", "2015-01-01"), kid("caio", "2016-01-01")],
      payers,
      [{ associateId: "ana", reason: "bolsa" }],
      { ...price, siblingDiscountFrom: 3 },
    );
    expect(result).toEqual({});
  });
  it("sem percentual, nada", () => {
    expect(
      siblingPrices([kid("ana", null), kid("bia", null)], payers, [], { ...price, siblingDiscountPct: 0 }),
    ).toEqual({});
  });
  it("o individual vale por cima do desconto de irmão", () => {
    expect(priceForAssociate(price, undefined, 4500)?.monthlyCents).toBe(4500);
    expect(priceForAssociate(price, 3000, 4500)?.monthlyCents).toBe(3000);
    expect(priceForAssociate(price, undefined, undefined)?.monthlyCents).toBe(6000);
  });
  it("anuidade do irmão: 10 mensalidades com o desconto de irmão e o integral reconhecido sobre elas", () => {
    const own = priceForAssociate({ ...price, discountPct: 10, deadline: "2026-03-31" }, undefined, 4500)!;
    expect(annualAmounts(own)).toEqual({ full: 45000, discounted: 40500 });
    const split = {
      splitId: "s",
      associateId: "bia",
      entryId: "e",
      entryDate: "2026-03-10",
      amountCents: 40500,
      description: "anuidade",
      linkedPeriods: [],
    };
    expect(suggestFeeMonths(2026, [split], [], own).filter((s) => s.integral)).toHaveLength(10);
    expect(feeBalance({ exemption: null }, [split], 2026, own)).toMatchObject({
      expected: 40500,
      open: 0,
      integral: true,
    });
  });
  it("adulto ativo é isento por padrão, a não ser que pague", () => {
    const people = [
      { id: "edu", branch: "adulto", active: true },
      { id: "fab", branch: "adulto", active: true },
      { id: "gil", branch: "adulto", active: false },
      { id: "ana", branch: "escoteiro", active: true },
    ];
    const result = withAdultExemptions(people, [{ associateId: "fab", reason: "diretoria" }], new Set(["hal"]));
    expect(result.map((e) => `${e.associateId}:${e.automatic ? "auto" : e.reason}`)).toEqual([
      "fab:diretoria",
      "edu:auto",
    ]);
    expect(withAdultExemptions(people, [], new Set(["edu"])).map((e) => e.associateId)).toEqual(["fab"]);
  });
});

describe("feeBalance: em aberto × atrasado", () => {
  const price = { monthlyCents: 3000 } as Parameters<typeof feeBalance>[3];
  it("mês no prazo está em aberto, mas não atrasado", () => {
    expect(feeBalance({ exemption: null, monthsInGroup: 1, overdue: 0 }, [], 2026, price)).toMatchObject({
      open: 3000,
      late: 0,
    });
  });
  it("só os meses vencidos contam como atrasados", () => {
    expect(feeBalance({ exemption: null, monthsInGroup: 4, overdue: 2 }, [], 2026, price)).toMatchObject({
      open: 12000,
      late: 6000,
    });
  });
  it("o atraso nunca passa do que está em aberto", () => {
    expect(feeBalance({ exemption: null, monthsInGroup: 1, overdue: 2 }, [], 2026, price).late).toBe(3000);
  });
});

describe("monthSummary", () => {
  it("conta cada estado por mês e soma atrasados com não pagos", () => {
    const row = (first: string) => [first, ...Array(9).fill("vazio")] as never;
    expect(monthSummary([row("pago"), row("atrasado"), row("nao_pago"), row("sugestao")])[0]).toEqual({
      pago: 1,
      atencao: 0,
      nao_pago: 1,
      isento: 0,
      atrasado: 1,
      sugestao: 1,
      vazio: 0,
      fora: 0,
      late: 2,
    });
    expect(monthSummary([row("pago")])[1].vazio).toBe(1);
  });
});

describe("buildFeeRows e overdueRanking", () => {
  const associates = [
    { id: "c", name: "Carla", branch: "adulto", section: null, active: true },
    { id: "a", name: "ana", branch: "lobinho", section: "Alcateia", active: true },
    { id: "b", name: "Bruno", branch: "escoteiro", section: null, active: false },
    { id: "d", name: "Davi", branch: "senior", section: null, active: true },
  ];
  const rows = buildFeeRows({
    year: 2026,
    today: "2026-05-20",
    settings: { dueRule: "dia_fixo", dueDay: 10, categoryId: null },
    associates,
    records: [
      { associateId: "a", month: 3, status: "pago", note: null, splitIds: [] },
      { associateId: "b", month: 3, status: "pago", note: null, splitIds: [] },
    ],
    exemptions: [{ associateId: "d", reason: "Voluntário" }],
    suggestions: [{ associateId: "c", month: 4, splitId: "s", status: "pago" }],
  });
  it("ordena por nome, inclui inativo com registro e calcula estados", () => {
    expect(rows.map((r) => r.associate.name)).toEqual(["ana", "Bruno", "Carla", "Davi"]);
    expect(rows[0].cells.slice(0, 4).map((c) => c.state)).toEqual(["pago", "atrasado", "atrasado", "vazio"]);
    expect(rows[2].cells.slice(0, 3).map((c) => c.state)).toEqual(["atrasado", "sugestao", "atrasado"]);
    expect(rows[3].overdue).toBe(0);
  });
  it("ranking de atrasos em ordem decrescente, sem isentos", () => {
    expect(overdueRanking(rows).map((r) => [r.associate.name, r.overdue])).toEqual([
      ["ana", 2],
      ["Bruno", 2],
      ["Carla", 2],
    ]);
  });
});

describe("feeAmounts", () => {
  it("soma por associado e por mês do lançamento; jan/fev fora da grade; outro ano não conta", () => {
    const split = (associateId: string, entryDate: string, amountCents: number): FeeSplit => ({
      splitId: `${associateId}${entryDate}`,
      associateId,
      entryId: "e",
      entryDate,
      amountCents,
      description: "",
      linkedPeriods: [],
    });
    const result = feeAmounts(2026, {
      a: [split("a", "2026-03-08", 9000), split("a", "2026-04-02", 3000)],
      b: [split("b", "2026-02-10", 3000), split("b", "2025-12-20", 3000)],
    });
    expect(result.byAssociate).toEqual({ a: 12000, b: 3000 });
    expect(result.byMonth.slice(0, 2)).toEqual([9000, 3000]);
    expect(result.outsideGrid).toBe(3000);
    expect([result.total, result.count]).toEqual([15000, 3]);
  });
});

describe("valor do ano", () => {
  const price = { monthlyCents: 6000, discountPct: 10, deadline: "2026-03-31" };
  const split = (splitId: string, entryDate: string, amountCents: number): FeeSplit => ({
    splitId,
    associateId: "a",
    entryId: "e",
    entryDate,
    amountCents,
    description: "",
    linkedPeriods: [],
  });
  it("integral com desconto até a data-limite cobre os 10 meses", () => {
    const result = suggestFeeMonths(2026, [split("s1", "2026-03-20", 54000)], [], price);
    expect(result).toHaveLength(10);
    expect(result.every((r) => r.status === "pago" && r.integral)).toBe(true);
  });
  it("valor com desconto depois do prazo não é integral: vale 9 mensalidades, a partir do mês do lançamento", () => {
    const result = suggestFeeMonths(2026, [split("s1", "2026-04-02", 54000)], [], price);
    expect(result.map((r) => r.month)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(result.some((r) => r.integral || r.status !== "pago")).toBe(false);
  });
  it("mês do lançamento ocupado: começa no primeiro livre; sobra vira atenção com nota", () => {
    const result = suggestFeeMonths(
      2026,
      [split("s1", "2026-05-05", 15000)],
      [{ associateId: "a", month: 5, status: "pago", note: null, splitIds: [] }],
      price,
    );
    expect(result.map((r) => [r.month, r.status, r.note])).toEqual([
      [3, "pago", undefined],
      [4, "pago", undefined],
      [6, "atencao", "pagou R$\u00a030,00 de R$\u00a060,00"],
    ]);
  });
  it("previsto, recebido e em aberto", () => {
    expect(feeBalance({ exemption: null }, [split("s1", "2026-03-20", 54000)], 2026, price)).toEqual({
      expected: 54000,
      received: 54000,
      open: 0,
      late: 0,
      integral: true,
    });
    expect(feeBalance({ exemption: null }, [split("s1", "2026-04-20", 12000)], 2026, price)).toEqual({
      expected: 60000,
      received: 12000,
      open: 48000,
      late: 0,
      integral: false,
    });
    expect(feeBalance({ exemption: { associateId: "a", reason: "x" } }, [], 2026, price).expected).toBe(0);
  });
});

describe("valor individual e não pago", () => {
  it("valor individual substitui o do ano e mantém o desconto", () => {
    expect(priceForAssociate({ monthlyCents: 6000, discountPct: 10, deadline: "2026-03-31" }, 4000)).toEqual({
      monthlyCents: 4000,
      discountPct: 10,
      deadline: "2026-03-31",
    });
    expect(priceForAssociate(null, 0)).toEqual({ monthlyCents: 0, discountPct: 0, deadline: null });
    const split = {
      splitId: "s",
      associateId: "irmao",
      entryId: "e",
      entryDate: "2026-04-05",
      amountCents: 8000,
      description: "",
      linkedPeriods: [],
    };
    const result = suggestFeeMonths(2026, [split], [], (id) =>
      priceForAssociate({ monthlyCents: 6000, discountPct: 0, deadline: null }, id === "irmao" ? 4000 : undefined),
    );
    expect(result.map((r) => [r.month, r.status])).toEqual([
      [4, "pago"],
      [5, "pago"],
    ]);
  });
  it("não pago registrado conta como dívida", () => {
    const rows = buildFeeRows({
      year: 2026,
      today: "2026-03-01",
      settings: { dueRule: "dia_fixo", dueDay: 10, categoryId: null },
      associates: [{ id: "a", name: "Ana", branch: "lobinho", section: null, active: true }],
      records: [{ associateId: "a", month: 3, status: "nao_pago", note: "viagem", splitIds: [] }],
      exemptions: [],
      suggestions: [],
    });
    expect(rows[0].cells[0].state).toBe("nao_pago");
    expect(rows[0].overdue).toBe(1);
    expect(monthSummary([rows[0].cells.map((c) => c.state)])[0].late).toBe(1);
  });
});

describe("mês isento", () => {
  it("não conta como pago, dívida nem alerta e sai do previsto", () => {
    const rows = buildFeeRows({
      year: 2026,
      today: "2026-12-31",
      settings: { dueRule: "dia_fixo", dueDay: 10, categoryId: null },
      associates: [{ id: "a", name: "Ana", branch: "lobinho", section: null, active: true }],
      records: [3, 4].map((month) => ({
        associateId: "a",
        month,
        status: "isento" as const,
        note: "bolsa",
        splitIds: [],
      })),
      exemptions: [],
      suggestions: [],
    });
    expect(rows[0].cells[0].state).toBe("isento");
    expect(rows[0]).toMatchObject({ paid: 0, overdue: 8, exemptMonths: 2, hidden: null });
    const summary = monthSummary([rows[0].cells.map((c) => c.state)])[0];
    expect([summary.isento, summary.late, summary.atencao]).toEqual([1, 0, 0]);
    expect(feeBalance(rows[0], [], 2026, { monthlyCents: 6000, discountPct: 10, deadline: null }).expected).toBe(48000);
  });
});

describe("entradas e saídas", () => {
  const mv = (date: string, kind: "entrada" | "saida") => ({ date, kind });
  it("sem movimentação, todos os meses; saída e retorno recortam o ano", () => {
    expect([...monthsInGroup(2026, [])]).toHaveLength(10);
    expect([...monthsInGroup(2026, [mv("2026-06-15", "saida")])]).toEqual([3, 4, 5, 6]);
    expect([...monthsInGroup(2026, [mv("2026-06-15", "saida"), mv("2026-09-10", "entrada")])]).toEqual([
      3, 4, 5, 6, 9, 10, 11, 12,
    ]);
    expect([...monthsInGroup(2026, [mv("2026-08-01", "entrada")])]).toEqual([8, 9, 10, 11, 12]);
    expect([...monthsInGroup(2026, [mv("2025-11-30", "saida")])]).toEqual([]);
  });
  it("entrada e saída no mesmo dia (desistência): só aquele mês; saída e retorno no mesmo dia: segue no grupo", () => {
    expect([...monthsInGroup(2026, [mv("2026-12-17", "entrada"), mv("2026-12-17", "saida")])]).toEqual([12]);
    expect([...monthsInGroup(2026, [mv("2026-12-17", "saida"), mv("2026-12-17", "entrada")])]).toEqual([12]);
    expect([
      ...monthsInGroup(2026, [mv("2026-02-01", "entrada"), mv("2026-06-15", "saida"), mv("2026-06-15", "entrada")]),
    ]).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
  it("cobra a partir do mês do registro definitivo; depois do vencimento, do mês seguinte; provisório não paga", () => {
    const all = monthsInGroup(2026, []);
    const rule = { dueRule: "dia_fixo" as const, dueDay: 10 };
    const charged = (definitiveOn: string | null, registration = "definitivo") => [
      ...chargedMonths(2026, all, { registration, definitiveOn }, rule),
    ];
    expect(charged(null, "provisorio")).toEqual([]);
    expect(charged(null)).toHaveLength(10);
    expect(charged("2026-10-10")).toEqual([10, 11, 12]);
    expect(charged("2026-10-11")).toEqual([11, 12]);
    expect(charged("2026-12-17")).toEqual([]);
    expect(charged("2025-12-20")).toHaveLength(10);
    expect(charged("2027-01-10")).toEqual([]);
  });
  it("fora do grupo: sem atraso, previsto proporcional e linha oculta se o ano todo", () => {
    const base = {
      year: 2026,
      today: "2026-12-20",
      settings: { dueRule: "dia_fixo" as const, dueDay: 10, categoryId: null },
      records: [],
      exemptions: [],
      suggestions: [],
    };
    const rows = buildFeeRows({
      ...base,
      associates: [
        { id: "a", name: "Ana", branch: "lobinho", section: null, active: true },
        { id: "b", name: "Bia", branch: "lobinho", section: null, active: false },
      ],
      movements: [
        { id: "m1", associateId: "a", date: "2026-06-15", kind: "saida", reason: "Evasão" },
        { id: "m2", associateId: "b", date: "2025-12-01", kind: "saida", reason: null },
      ],
    });
    expect(rows[0].cells.map((c) => c.state)).toEqual([
      "atrasado",
      "atrasado",
      "atrasado",
      "atrasado",
      "fora",
      "fora",
      "fora",
      "fora",
      "fora",
      "fora",
    ]);
    expect([rows[0].overdue, rows[0].monthsInGroup, rows[0].hidden]).toEqual([4, 4, null]);
    expect([rows[1].hidden, rows[1].overdue]).toEqual(["fora", 0]);
    expect(
      feeBalance(rows[0], [], 2026, { monthlyCents: 6000, discountPct: 10, deadline: "2026-03-31" }).expected,
    ).toBe(24000);
  });
});
