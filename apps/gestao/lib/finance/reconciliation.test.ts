import { describe, expect, it } from "vitest";
import {
  chosenEntryName,
  closingCheck,
  entryCandidates,
  defaultPeriod,
  defaultResolveMode,
  guessPaymentMethod,
  isWholeMonth,
  lineSuggestion,
  matchText,
  monthLabel,
  monthOf,
  monthStrip,
  monthWindow,
  nextOpenLine,
  parseLineView,
  reconciliationHref,
  searchEntries,
  shiftMonth,
  ignoreReasonText,
  parsePeriod,
  safeReconciliationHref,
  selectionSummary,
  similarity,
  statementDate,
  statementUndo,
  suggestedEntryName,
  suggestMatches,
  type OpenEntry,
  type OpenLine,
} from "./reconciliation";

const line = (
  id: string,
  date: string,
  amountCents: number,
  counterparty: string | null = null,
  description = counterparty ?? "linha",
): OpenLine => ({ id, date, amountCents, counterparty, description, kind: null });
const entry = (id: string, date: string, totalCents: number, name = id): OpenEntry => ({ id, date, totalCents, name });

describe("suggestMatches", () => {
  it("pairs a single candidate on each side with same date and signed amount", () => {
    const result = suggestMatches(
      [line("l1", "2026-05-18", -23990, "Lucas T F"), line("l2", "2026-05-18", -15000, "Comunidade")],
      [
        entry("e1", "2026-05-18", -23990, "Lucas material"),
        entry("e2", "2026-05-18", -15000, "Aluguel salão"),
        entry("e3", "2026-05-19", -15000),
      ],
    );
    expect(result.exact).toEqual([
      { lineId: "l2", entryId: "e2" },
      { lineId: "l1", entryId: "e1" },
    ]);
    expect(result.ambiguous).toEqual([]);
  });

  it("does not match opposite signs; a different date is only a near suggestion", () => {
    const result = suggestMatches(
      [line("l1", "2026-05-18", 5000)],
      [entry("e1", "2026-05-18", -5000), entry("e2", "2026-05-17", 5000), entry("e3", "2026-05-10", 5000)],
    );
    expect(result).toEqual({ exact: [], ambiguous: [], near: [{ lineId: "l1", entryId: "e2", days: -1 }] });
  });

  it("groups several candidates without auto pairing, ranked by name similarity", () => {
    const result = suggestMatches(
      [line("l-ana", "2026-05-20", 2000, "ANA SOUZA"), line("l-bia", "2026-05-20", 2000, "Beatriz Lima")],
      [
        entry("e-bia", "2026-05-20", 2000, "Mensalidade Beatriz"),
        entry("e-ana", "2026-05-20", 2000, "Mensalidade Ana Souza"),
        entry("e-x", "2026-05-20", 2000, "Outro"),
      ],
    );
    expect(result.exact).toEqual([]);
    expect(result.ambiguous).toHaveLength(1);
    const [group] = result.ambiguous;
    expect(group.lineIds).toEqual(["l-ana", "l-bia"]);
    expect(group.candidates["l-ana"][0]).toBe("e-ana");
    expect(group.candidates["l-bia"][0]).toBe("e-bia");
    expect(group.entryIds).toEqual(["e-ana", "e-bia", "e-x"]);
  });

  it("excludes rejected pairs, which can turn an ambiguous group into exact pairs", () => {
    const lines = [line("l1", "2026-05-20", 2000), line("l2", "2026-05-20", 2000)];
    const entries = [entry("e1", "2026-05-20", 2000), entry("e2", "2026-05-20", 2000)];
    const result = suggestMatches(lines, entries, [
      { lineId: "l1", entryId: "e2" },
      { lineId: "l2", entryId: "e1" },
    ]);
    expect(result.exact).toEqual([
      { lineId: "l1", entryId: "e1" },
      { lineId: "l2", entryId: "e2" },
    ]);
    expect(result.ambiguous).toEqual([]);
  });

  it("never suggests a rejected 1:1 pair again", () => {
    const result = suggestMatches(
      [line("l1", "2026-05-18", -100)],
      [entry("e1", "2026-05-18", -100)],
      [{ lineId: "l1", entryId: "e1" }],
    );
    expect(result).toEqual({ exact: [], ambiguous: [], near: [] });
  });

  it("keeps one line with two candidate entries ambiguous", () => {
    const result = suggestMatches(
      [line("l1", "2026-05-18", -100, "Papelaria")],
      [entry("e1", "2026-05-18", -100, "Mercado"), entry("e2", "2026-05-18", -100, "Papelaria Central")],
    );
    expect(result.exact).toEqual([]);
    expect(result.ambiguous[0].candidates.l1).toEqual(["e2", "e1"]);
  });
});

describe("similarity", () => {
  it("ignores accents and case and accepts truncated prefixes", () => {
    expect(similarity("PIX TRANSF MARC", "Márcia")).toBe(1);
    expect(similarity("PIX TRANSF MARCIA 14 08", "Márcia Oliveira")).toBe(0.5);
    expect(similarity("Comunidade São José", "Aluguel salão")).toBe(0);
    expect(similarity("", "x")).toBe(0);
  });
});

describe("selectionSummary", () => {
  it("enables linking only when sums match and selection is not many-to-many", () => {
    expect(selectionSummary([-60000], [-40000, -20000])).toMatchObject({ canLink: true, difference: 0 });
    expect(selectionSummary([-60000], [-40000])).toMatchObject({ canLink: false, difference: -20000 });
    expect(selectionSummary([1000, 1000], [1000, 1000])).toMatchObject({ canLink: false, manyToMany: true });
    expect(selectionSummary([], [])).toMatchObject({ canLink: false });
  });
});

describe("períodos por mês", () => {
  it("mês da data, mês inteiro, deslocamento e rótulo", () => {
    expect(monthOf("2028-02-15")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(isWholeMonth({ from: "2026-10-01", to: "2026-10-31" })).toBe(true);
    expect(isWholeMonth({ from: "2026-10-01", to: "2026-10-30" })).toBe(false);
    expect(shiftMonth({ from: "2026-01-01" }, -1)).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(shiftMonth({ from: "2026-12-10" }, 1)).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(monthLabel({ from: "2026-10-01" })).toBe("out. 2026");
  });
  it("abre no mês da linha aberta mais antiga, senão no da última importação, senão no atual", () => {
    const now = new Date("2026-12-18T15:00:00Z");
    expect(defaultPeriod({ firstOpenLine: "2026-10-05", lastImportTo: "2026-11-30" }, now).from).toBe("2026-10-01");
    expect(defaultPeriod({ firstOpenLine: null, lastImportTo: "2026-11-30" }, now).from).toBe("2026-11-01");
    expect(defaultPeriod({ firstOpenLine: null, lastImportTo: null }, now).from).toBe("2026-12-01");
  });
});

describe("parsePeriod", () => {
  const now = new Date("2026-02-10T15:00:00Z");
  it("defaults to the current month", () => {
    expect(parsePeriod(undefined, undefined, now)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("accepts valid dates and swaps inverted ones", () => {
    expect(parsePeriod("2026-05-01", "2026-05-31", now)).toEqual({ from: "2026-05-01", to: "2026-05-31" });
    expect(parsePeriod("2026-05-31", "2026-05-01", now)).toEqual({ from: "2026-05-01", to: "2026-05-31" });
    expect(parsePeriod("lixo", "2026-13-01", now)).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
});

describe("safeReconciliationHref", () => {
  it("keeps only known, valid params", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    expect(safeReconciliationHref(`?conta=${id}&de=2026-05-01&ate=2026-05-31&x=1`)).toBe(
      `/financeiro/extrato?conta=${id}&de=2026-05-01&ate=2026-05-31`,
    );
    expect(safeReconciliationHref("conta=https://mal.com")).toBe("/financeiro/extrato");
    expect(safeReconciliationHref(undefined)).toBe("/financeiro/extrato");
  });
});

describe("suggestMatches — datas próximas", () => {
  it("sugere mesmo valor a até 3 dias, com a diferença em dias", () => {
    const result = suggestMatches(
      [line("l1", "2026-06-08", -9000, "Papelaria")],
      [entry("e1", "2026-06-05", -9000, "Papelaria Central"), entry("e2", "2026-06-01", -9000)],
    );
    expect(result.exact).toEqual([]);
    expect(result.near).toEqual([{ lineId: "l1", entryId: "e1", days: -3 }]);
  });
  it("desempata pelo nome e não sugere quando duas linhas disputam o mesmo lançamento", () => {
    const tie = suggestMatches(
      [line("l1", "2026-06-08", 2000, "Ana"), line("l2", "2026-06-09", 2000, "Ana")],
      [entry("e1", "2026-06-07", 2000, "Ana")],
    );
    expect(tie.near).toEqual([]);
    const named = suggestMatches(
      [line("l1", "2026-06-08", 2000, "Ana Souza"), line("l2", "2026-06-09", 2000, "Bia Lima")],
      [entry("e1", "2026-06-07", 2000, "Mensalidade Bia"), entry("e2", "2026-06-07", 2000, "Mensalidade Ana")],
    );
    expect(named.near).toEqual([
      { lineId: "l1", entryId: "e2", days: -1 },
      { lineId: "l2", entryId: "e1", days: -2 },
    ]);
  });
  it("não repete o que já é sugestão exata e respeita recusas", () => {
    const result = suggestMatches(
      [line("l1", "2026-06-08", 100), line("l2", "2026-06-08", 200)],
      [entry("e1", "2026-06-08", 100), entry("e2", "2026-06-06", 200)],
      [{ lineId: "l2", entryId: "e2" }],
    );
    expect(result.exact).toEqual([{ lineId: "l1", entryId: "e1" }]);
    expect(result.near).toEqual([]);
  });
});

describe("guessPaymentMethod by OFX TRNTYPE", () => {
  const methods = [
    { id: "pix", name: "PIX", active: true },
    { id: "boleto", name: "Boleto", active: true },
    { id: "tarifa", name: "Tarifa bancária", active: true },
  ];
  it("uses TRNTYPE when the description says nothing", () => {
    expect(guessPaymentMethod({ kind: null, description: "CONTA LUZ", trnType: "PAYMENT" }, methods)).toBe("boleto");
    expect(guessPaymentMethod({ kind: null, description: "MANUTENCAO", trnType: "srvchg" }, methods)).toBe("tarifa");
    expect(guessPaymentMethod({ kind: null, description: "XYZ", trnType: "DEBIT" }, methods)).toBeUndefined();
  });
  it("prefers the description over TRNTYPE", () => {
    expect(guessPaymentMethod({ kind: "Pix enviado", description: "Fulano", trnType: "PAYMENT" }, methods)).toBe("pix");
  });
});

describe("guessPaymentMethod", () => {
  const methods = [
    { id: "pix", name: "PIX", active: true },
    { id: "boleto", name: "Boleto", active: true },
    { id: "tarifa", name: "Tarifa bancária", active: true },
    { id: "transf", name: "Transferência", active: false },
  ];
  it("maps statement kinds to existing active methods", () => {
    expect(guessPaymentMethod({ kind: "Pix enviado", description: "Pix enviado Fulano" }, methods)).toBe("pix");
    expect(guessPaymentMethod({ kind: "Pagamento de conta", description: "Pagamento de conta Enel" }, methods)).toBe(
      "boleto",
    );
    expect(guessPaymentMethod({ kind: null, description: "TARIFA PACOTE" }, methods)).toBe("tarifa");
    expect(guessPaymentMethod({ kind: null, description: "TED recebida" }, methods)).toBeUndefined();
    expect(guessPaymentMethod({ kind: null, description: "Compra" }, methods)).toBeUndefined();
  });
});

describe("helpers", () => {
  it("suggests the counterparty, else the description, as entry name", () => {
    expect(suggestedEntryName({ counterparty: " Fulano ", description: "Pix" })).toBe("Fulano");
    expect(suggestedEntryName({ counterparty: null, description: "TARIFA" })).toBe("TARIFA");
  });
  it("builds the ignore reason", () => {
    expect(ignoreReasonText("Linha duplicada", "")).toBe("Linha duplicada");
    expect(ignoreReasonText("Outro", "teste de banco")).toBe("Outro: teste de banco");
    expect(ignoreReasonText("Outro", " ")).toBe("");
  });
});

describe("closingCheck", () => {
  const period = { from: "2026-05-01", to: "2026-05-31" };
  const lines = [
    { date: "2026-05-02", amountCents: -1000, status: "conciliada" as const, ignoredReason: null },
    { date: "2026-05-03", amountCents: 500, status: "ignorada" as const, ignoredReason: "Estorno que se anula" },
    { date: "2026-05-03", amountCents: -500, status: "ignorada" as const, ignoredReason: "Estorno que se anula" },
    { date: "2026-05-04", amountCents: -999, status: "ignorada" as const, ignoredReason: "Linha duplicada" },
    { date: "2026-05-05", amountCents: -300, status: "aberta" as const, ignoredReason: null },
  ];
  it("compares opening + resolved movements with the statement closing balance", () => {
    const result = closingCheck(
      period,
      [{ periodFrom: "2026-05-01", periodTo: "2026-05-31", openingCents: 10000, closingCents: 8700 }],
      { openingBalanceCents: 0, openingDate: null },
      lines,
    );
    expect(result).toMatchObject({
      ok: true,
      openingCents: 10000,
      movementsCents: -1000,
      pendingCents: -300,
      closingCents: 8700,
      differenceCents: -300,
    });
  });
  it("falls back to the account opening balance when it starts in the period", () => {
    const result = closingCheck(
      period,
      [{ periodFrom: "2026-05-01", periodTo: "2026-05-31", openingCents: null, closingCents: 9000 }],
      { openingBalanceCents: 10000, openingDate: "2026-05-01" },
      lines,
    );
    expect(result).toMatchObject({ ok: true, differenceCents: 0 });
  });
  it("says why it cannot compute", () => {
    expect(closingCheck(period, [], { openingBalanceCents: 0, openingDate: null }, lines)).toMatchObject({ ok: false });
    const noClosing = closingCheck(
      period,
      [{ periodFrom: "2026-05-01", periodTo: "2026-05-31", openingCents: 100, closingCents: null }],
      { openingBalanceCents: 0, openingDate: null },
      lines,
    );
    expect(noClosing.ok).toBe(false);
  });
});

describe("painel da linha", () => {
  const lines = [line("l1", "2026-11-05", 8000, "Marina"), line("l2", "2026-11-06", 16000, "Carla")];
  const entries = [
    entry("mesmo", "2026-11-05", 8000, "Mensalidade de Marina"),
    entry("bia", "2026-11-06", 8001, "Mensalidade de Bia"),
    entry("longe", "2026-11-25", 7999, "Outra mensalidade"),
    entry("valor", "2026-11-25", 16000, "Doação da Carla"),
    entry("saida", "2026-11-06", -8000, "Papelaria"),
  ];
  const suggestions = suggestMatches(lines, entries);
  const ids = (list: OpenEntry[]) => list.map((e) => e.id);

  it("o par único vem marcado; candidatos empatados, não", () => {
    expect(lineSuggestion("l1", suggestions)).toEqual({ entryIds: ["mesmo"], pair: true });
    const tied = suggestMatches([lines[0]], [entries[0], entry("b", "2026-11-05", 8000, "Outro")]);
    expect(lineSuggestion("l1", tied)).toEqual({ entryIds: ["mesmo", "b"], pair: false });
    expect(lineSuggestion("l2", suggestions)).toEqual({ entryIds: [], pair: false });
  });
  it("oferece sugeridos, mesmo valor e mesmo sinal por perto, sem o par de outra linha", () => {
    expect(ids(entryCandidates([lines[0]], entries, suggestions))).toEqual(["mesmo", "bia"]);
    expect(ids(entryCandidates([lines[1]], entries, suggestions))).toEqual(["valor", "bia"]);
    expect(entryCandidates([], entries, suggestions)).toEqual([]);
  });
  it("com várias linhas, procura o valor da soma", () => {
    const parts = [line("p1", "2026-11-20", 10000), line("p2", "2026-11-21", 6000)];
    expect(ids(entryCandidates(parts, entries, suggestions))[0]).toBe("valor");
  });
  it("abre em vincular só com um lançamento do valor (ou da soma); senão, em criar", () => {
    const mode = (chosen: OpenLine[]) => defaultResolveMode(chosen, entryCandidates(chosen, entries, suggestions));
    expect(mode([lines[0]])).toBe("vincular");
    expect(mode([line("p1", "2026-11-20", 10000), line("p2", "2026-11-21", 6000)])).toBe("vincular");
    expect(mode([line("p1", "2026-11-20", 10000), line("p2", "2026-11-21", 6100)])).toBe("criar");
  });
  it("busca por nome sem acento e por valor", () => {
    expect(ids(searchEntries(entries, "doacao carla"))).toEqual(["valor"]);
    expect(ids(searchEntries(entries, "160,00"))).toEqual(["valor"]);
    expect(ids(searchEntries([entry("mil", "2026-11-01", 123456)], "1.234,56"))).toEqual(["mil"]);
    expect(searchEntries(entries, "inexistente")).toEqual([]);
  });
  it("diz o quanto o lançamento combina", () => {
    expect(matchText(lines[0], entries[0])).toBe("mesmo valor, mesmo dia");
    expect(matchText(lines[0], entry("x", "2026-11-04", 8000))).toBe("mesmo valor, 1 dia antes");
    expect(matchText(lines[0], entry("x", "2026-11-07", 8000))).toBe("mesmo valor, 2 dias depois");
    expect(matchText(lines[0], entries[1])).toBe("");
  });
  it("passa para a próxima linha aberta e, no fim, volta à primeira que sobrou", () => {
    expect(nextOpenLine(["a", "b", "c"], ["b"])).toBe("c");
    expect(nextOpenLine(["a", "b", "c"], ["c"])).toBe("a");
    expect(nextOpenLine(["a", "b", "c"], ["a", "b"])).toBe("c");
    expect(nextOpenLine(["a"], ["a"])).toBeNull();
  });
});

describe("faixa de meses e filtro", () => {
  it("mostra seis meses, atravessando o ano, com o que falta em cada um", () => {
    const strip = monthStrip(
      { from: "2027-01-01", to: "2027-01-31" },
      [{ month: "2026-12", lines: 9, open: 2 }],
      "2027-02-01",
    );
    expect(strip.map((m) => m.month)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(strip[3]).toMatchObject({ from: "2026-12-01", to: "2026-12-31", lines: 9, open: 2, current: false });
    expect(strip[4]).toMatchObject({ lines: 0, open: 0, current: true });
  });
  it("não oferece mês que ainda não chegou: a faixa termina no mês atual", () => {
    const january = { from: "2027-01-01", to: "2027-01-31" };
    const strip = monthStrip(january, [], "2027-01-31");
    expect(strip.map((m) => m.month)).toEqual(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(monthWindow(january, "2027-01-31")).toEqual({ from: "2026-08-01", to: "2027-01-31" });
    expect(monthWindow(january, "2027-02-01")).toEqual({ from: "2026-09-01", to: "2027-02-28" });
  });
  it("um período livre não marca mês nenhum", () => {
    expect(monthStrip({ from: "2027-01-05", to: "2027-02-10" }, [], "2027-03-01").some((m) => m.current)).toBe(false);
  });
  it("só leva para a URL o filtro diferente do padrão", () => {
    expect(parseLineView("outra")).toBe("pendentes");
    expect(parseLineView("todas")).toBe("todas");
    expect(reconciliationHref({ de: "2027-01-01", mostrar: "pendentes" })).not.toContain("mostrar");
    expect(reconciliationHref({ de: "2027-01-01", mostrar: "resolvidas" })).toContain("mostrar=resolvidas");
  });
});

describe("o extrato corrige o lançamento", () => {
  const bank = {
    id: "l",
    date: "2026-05-20",
    amountCents: -100,
    description: "PIX",
    kind: null,
    counterparty: "Loja X",
  };

  it("várias linhas: a data da primeira", () => {
    expect(statementDate([{ date: "2026-05-22" }, { date: "2026-05-20" }, { date: "2026-05-21" }])).toBe("2026-05-20");
  });

  it("nome: o do Gestão é o padrão; o do extrato ou outro só por escolha", () => {
    const entry = { name: "Material" };
    expect(chosenEntryName(entry, bank, undefined)).toEqual({ name: "Material" });
    expect(chosenEntryName(entry, bank, { from: "extrato", text: "" })).toEqual({ name: "Loja X" });
    expect(chosenEntryName(entry, bank, { from: "outro", text: "  Barbante " })).toEqual({ name: "Barbante" });
    expect(chosenEntryName(entry, bank, { from: "outro", text: " a " }).error).toBeTruthy();
    // o texto digitado não vale enquanto a escolha é outra
    expect(chosenEntryName(entry, bank, { from: "gestao", text: "Barbante" })).toEqual({ name: "Material" });
  });

  it("desfazer promete só o que continua como a conciliação deixou", () => {
    const correction = {
      before: { entry_date: "2026-05-18", name: "Material", account_id: "a" },
      after: { entry_date: "2026-05-20", name: "Loja X", account_id: "b" },
    };
    expect(statementUndo(correction, { date: "2026-05-20", name: "Loja X" })).toEqual({
      date: "2026-05-18",
      name: "Material",
      account: true,
    });
    expect(statementUndo(correction, { date: "2026-05-21", name: "Mudei" })).toEqual({ account: true });
    expect(statementUndo({ before: { name: "A1" }, after: { name: "B1" } }, { date: "x", name: "C1" })).toBeUndefined();
    expect(statementUndo(null, { date: "x", name: "y" })).toBeUndefined();
  });
});
