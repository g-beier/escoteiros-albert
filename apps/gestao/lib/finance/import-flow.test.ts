import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  dropZeroLines,
  fileOpeningBalance,
  isOfx,
  openingDifference,
  profileAccountUses,
  profileSettingsSummary,
  newOfxSettings,
  ofxSettingsFromProfile,
  parseTextList,
  otherBankThanAccount,
  profileForAccount,
  reconciliationHref,
  signatureBank,
  sameSettings,
  toImportLines,
  chronologicalPositions,
} from "@/lib/finance/import-flow";
import { importLinesSchema, parseStatementLines } from "@/lib/finance/import-schema";
import { applyOfxProfile, decodeBytes, readOfx, type ParsedStatement } from "@/lib/finance/statement-import";

const fixture = (name: string) =>
  decodeBytes(new Uint8Array(readFileSync(new URL(`./statement-import/__fixtures__/${name}`, import.meta.url))));

describe("isOfx", () => {
  it("reconhece OFX pelo conteúdo, não pela extensão", () => {
    expect(isOfx(fixture("itau.ofx").text)).toBe(true);
    expect(isOfx(fixture("nubank.ofx").text)).toBe(true);
    expect(isOfx('<?xml version="1.0"?>\n<?OFX OFXHEADER="200"?>')).toBe(true);
    expect(isOfx("Data,Transação,Valor\n01/10/2026,Pix,10.00")).toBe(false);
  });
});

describe("perfil novo", () => {
  it("OFX: separa o MEMO quando a maioria das linhas tem ' - '", () => {
    expect(newOfxSettings(readOfx(fixture("nubank.ofx").text).lines.map((l) => l.description)).memoSplit).toBe(true);
    expect(newOfxSettings(readOfx(fixture("itau.ofx").text).lines.map((l) => l.description)).memoSplit).toBe(false);
  });
});

describe("perfis salvos", () => {
  it("lê configurações salvas e completa as que faltam", () => {
    expect(ofxSettingsFromProfile({ memoSplit: true, ignoreIf: ["X"] })).toEqual({
      memoSplit: true,
      kindPrefixes: [],
      ignoreIf: ["X"],
    });
    expect(ofxSettingsFromProfile(null)).toEqual({ memoSplit: false, kindPrefixes: [], ignoreIf: [] });
  });

  it("compara configurações sem depender da ordem das chaves nem de listas vazias", () => {
    expect(sameSettings({ a: 1, b: [], c: { d: "x" } }, { c: { d: "x" }, a: 1 })).toBe(true);
    expect(sameSettings({ memoSplit: false }, {})).toBe(true);
    expect(sameSettings({ a: ["x", "y"] }, { a: ["y", "x"] })).toBe(false);
  });

  it("lê a lista de linhas a ignorar sem vazios nem repetidos", () => {
    expect(parseTextList(" SALDO ANTERIOR \n\nsaldo anterior\nTARIFA\r\n")).toEqual(["SALDO ANTERIOR", "TARIFA"]);
  });
});

describe("envio", () => {
  const statement: ParsedStatement = {
    lines: [
      { date: "2026-10-01", amountCents: 0, description: "Estorno", sourceRow: 2 },
      { date: "2026-10-01", amountCents: -500, description: "", counterparty: "Fulano", sourceRow: 3 },
      { date: "2026-10-02", amountCents: 700, description: "x".repeat(600), kind: "k".repeat(300), sourceRow: 5 },
    ],
    errors: [],
    ignored: [{ sourceRow: 4, reason: 'Contém "SALDO"' }],
    totals: { creditsCents: 700, debitsCents: -500, netCents: 200 },
  };

  it("tira linhas de valor zero e as mostra como ignoradas", () => {
    const result = dropZeroLines(statement);
    expect(result.lines.map((line) => line.sourceRow)).toEqual([3, 5]);
    expect(result.ignored).toEqual([
      { sourceRow: 2, reason: "Valor zero" },
      { sourceRow: 4, reason: 'Contém "SALDO"' },
    ]);
    expect(dropZeroLines(result)).toBe(result);
  });

  it("garante histórico e respeita os limites de tamanho", () => {
    const [first, second] = toImportLines(dropZeroLines(statement).lines);
    expect(first).toMatchObject({ description: "Fulano", counterparty: "Fulano", amountCents: -500 });
    expect(second.description).toHaveLength(500);
    expect(second.kind).toHaveLength(200);
    expect(toImportLines([{ date: "2026-01-01", amountCents: 1, description: "", sourceRow: 1 }])[0].description).toBe(
      "Sem histórico",
    );
  });

  it("monta o link da conciliação", () => {
    expect(reconciliationHref("abc", "2026-10-01", "2026-10-31")).toBe(
      "/financeiro/extrato/conciliar?conta=abc&de=2026-10-01&ate=2026-10-31",
    );
    expect(reconciliationHref("abc")).toBe("/financeiro/extrato/conciliar?conta=abc");
  });
});

describe("ordem do extrato", () => {
  const line = (date: string, time?: string) => ({ date, time, amountCents: -1, description: "x", sourceRow: 1 });

  it("arquivo do mais antigo ao mais novo: mantém a ordem do arquivo no mesmo dia", () => {
    expect(chronologicalPositions([line("2026-01-01"), line("2026-01-02"), line("2026-01-02")])).toEqual([0, 1, 2]);
  });

  it("arquivo do mais novo ao mais antigo: lê de trás para frente", () => {
    expect(chronologicalPositions([line("2026-01-02"), line("2026-01-02"), line("2026-01-01")])).toEqual([2, 1, 0]);
  });

  it("a hora do banco vence a ordem do arquivo no mesmo dia", () => {
    expect(chronologicalPositions([line("2026-01-01", "15:00:00"), line("2026-01-01", "09:00:00")])).toEqual([1, 0]);
  });

  it("envia hora e posição sem mudar a ordem das linhas (a prévia responde por índice)", () => {
    const sent = toImportLines([line("2026-01-02", "10:00:00"), line("2026-01-01")]);
    expect(sent.map((item) => [item.date, item.time, item.position])).toEqual([
      ["2026-01-02", "10:00:00", 1],
      ["2026-01-01", undefined, 0],
    ]);
  });
});

describe("arquivo sem perfil até o payload do servidor", () => {
  it.each(["nubank.ofx", "itau.ofx"])("%s gera linhas aceitas pela validação", (name) => {
    const { text } = fixture(name);
    const statement = applyOfxProfile(
      readOfx(text),
      newOfxSettings(readOfx(text).lines.map((line) => line.description)),
    );
    const lines = toImportLines(dropZeroLines(statement).lines);
    expect(lines.length).toBeGreaterThan(0);
    expect(parseStatementLines(lines)).toEqual({ lines: expect.any(Array) });
    const payload = {
      accountId: "00000000-0000-4000-8000-000000000001",
      fileName: name,
      periodFrom: statement.periodFrom,
      periodTo: statement.periodTo,
      lines,
    };
    expect(importLinesSchema.safeParse(payload).success).toBe(true);
  });

  it("Itaú OFX sem perfil: pseudo-linhas de saldo ignoradas e saldo anterior como saldo inicial", () => {
    const { text } = fixture("itau.ofx");
    const statement = applyOfxProfile(readOfx(text), newOfxSettings([]));
    expect(statement.ignored).toHaveLength(3);
    expect(statement.openingBalanceCents).toBe(100000);
    expect(statement.balanceCheck).toEqual({ ok: true });
  });
});

describe("saldo inicial do arquivo", () => {
  const base: ParsedStatement = {
    lines: [],
    errors: [],
    ignored: [],
    totals: { creditsCents: 500, debitsCents: -200, netCents: 300 },
  };

  it("prefere o SALDO ANTERIOR; senão, saldo final menos os movimentos", () => {
    expect(fileOpeningBalance({ ...base, openingBalanceCents: 1000, closingBalanceCents: 1300 })).toEqual({
      cents: 1000,
      source: "saldo-anterior",
    });
    expect(fileOpeningBalance({ ...base, closingBalanceCents: 1300 })).toEqual({ cents: 1000, source: "saldo-final" });
    expect(fileOpeningBalance(base)).toBeNull();
  });

  it("Nubank: LEDGERBAL menos os movimentos", () => {
    const statement = readOfx(fixture("nubank.ofx").text);
    expect(fileOpeningBalance(statement)).toEqual({
      cents: statement.closingBalanceCents! - statement.totals.netCents,
      source: "saldo-final",
    });
  });

  it("calcula a diferença só com os dois saldos", () => {
    expect(openingDifference(1000, 900)).toBe(100);
    expect(openingDifference(1000, 1000)).toBe(0);
    expect(openingDifference(1000, null)).toBeNull();
    expect(openingDifference(undefined, 1000)).toBeNull();
  });
});

describe("lista de perfis", () => {
  it("conta importações por conta e marca o perfil atual de cada conta", () => {
    const uses = profileAccountUses(
      [
        { profile_id: "a", account_id: "nu", imported_at: "2026-10-01T10:00:00Z" },
        { profile_id: "a", account_id: "nu", imported_at: "2026-10-05T10:00:00Z" },
        { profile_id: "b", account_id: "nu", imported_at: "2026-11-01T10:00:00Z" },
        { profile_id: "a", account_id: "cora", imported_at: "2026-11-02T10:00:00Z" },
        { profile_id: null, account_id: "cora", imported_at: "2026-11-03T10:00:00Z" },
      ],
      [
        { id: "nu", name: "Nubank" },
        { id: "cora", name: "Cora" },
      ],
    );
    expect(uses.a).toEqual([
      { accountId: "cora", accountName: "Cora", imports: 1, current: true },
      { accountId: "nu", accountName: "Nubank", imports: 2, current: false },
    ]);
    expect(uses.b).toEqual([{ accountId: "nu", accountName: "Nubank", imports: 1, current: true }]);
  });

  it("resume os ajustes de leitura", () => {
    expect(profileSettingsSummary({ memoSplit: true, kindPrefixes: ["Pix"], ignoreIf: ["A", "B"] })).toBe(
      "separa o MEMO · 1 prefixo de tipo · 2 textos a ignorar",
    );
    expect(profileSettingsSummary({ delimiter: ";" })).toBe("Sem ajustes");
  });
});

describe("profileForAccount", () => {
  const profiles = [
    { id: "nu", format: "ofx" as const, header_signature: "ofx:conversor" },
    { id: "cora", format: "ofx" as const, header_signature: "ofx:conversor" },
    { id: "csv", format: "csv", header_signature: "ofx:outro" },
  ];
  it("prefere o perfil da última importação da conta, depois a assinatura", () => {
    expect(profileForAccount(profiles, "cora", "ofx:conversor")?.id).toBe("cora");
    expect(profileForAccount(profiles, null, "ofx:conversor")?.id).toBe("nu");
    // perfis CSV antigos, que ficaram no banco, nunca são usados
    expect(profileForAccount(profiles, "csv", "ofx:outro")).toBeUndefined();
  });
  it("arquivo de outro banco não usa o perfil da conta", () => {
    const withBanks = [
      { id: "mp", format: "ofx" as const, header_signature: "ofx:mercado pago" },
      { id: "nu", format: "ofx" as const, header_signature: "ofx:nu pagamentos" },
    ];
    expect(profileForAccount(withBanks, "mp", "ofx:nu pagamentos")?.id).toBe("nu");
    expect(profileForAccount(withBanks, "mp", "ofx:itau")).toBeUndefined();
    // arquivo sem banco (convertido) continua com o perfil da conta
    expect(profileForAccount(withBanks, "mp", "ofx:")?.id).toBe("mp");
  });
});

describe("otherBankThanAccount", () => {
  it("acusa só assinaturas conhecidas e diferentes", () => {
    expect(otherBankThanAccount({ header_signature: "ofx:mercado pago" }, "ofx:nu pagamentos")).toBe(true);
    expect(otherBankThanAccount({ header_signature: "ofx:mercado pago" }, "ofx:mercado pago")).toBe(false);
    expect(otherBankThanAccount({ header_signature: "ofx:mercado pago" }, "ofx:")).toBe(false);
    expect(otherBankThanAccount({ header_signature: null }, "ofx:itau")).toBe(false);
    expect(otherBankThanAccount(undefined, "ofx:itau")).toBe(false);
    expect(signatureBank("ofx:nu pagamentos")).toBe("NU PAGAMENTOS");
    expect(signatureBank("ofx:")).toBe("");
    expect(signatureBank("ofx:nu pagamentos s.a.")).toBe("NU PAGAMENTOS S.A");
    expect(signatureBank("ofx:000")).toBe("banco de código 000");
  });
});
