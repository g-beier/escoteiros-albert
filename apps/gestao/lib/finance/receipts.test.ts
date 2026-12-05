import { describe, expect, it } from "vitest";
import {
  closedMonthPending,
  cnpjValid,
  cpfValid,
  documentKind,
  documentValid,
  formatCnpj,
  formatCpf,
  formatDocument,
  integerInWords,
  longDate,
  maskCnpj,
  maskCpf,
  maskDocument,
  moneyInWords,
  paymentKindOf,
  paymentReference,
  receiptDefaults,
  receiptFilename,
  receiptNotesLine,
  receiptNumber,
} from "./receipts";

describe("cpfValid", () => {
  it("confere os dígitos verificadores", () => {
    expect(cpfValid("529.982.247-25")).toBe(true);
    expect(cpfValid("11144477735")).toBe(true);
    expect(cpfValid("52998224724")).toBe(false);
    expect(cpfValid("111.111.111-11")).toBe(false);
    expect(cpfValid("1234")).toBe(false);
  });
  it("máscara ao digitar", () => {
    expect(maskCpf("529")).toBe("529");
    expect(maskCpf("5299")).toBe("529.9");
    expect(maskCpf("5299822")).toBe("529.982.2");
    expect(maskCpf("5299822472")).toBe("529.982.247-2");
    expect(maskCpf("529.982.247-25999")).toBe("529.982.247-25");
    expect(maskCpf("abc")).toBe("");
  });
  it("formata", () => {
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
    expect(formatCpf("123")).toBe("123");
  });
});

describe("cnpjValid", () => {
  it("confere os dígitos verificadores", () => {
    expect(cnpjValid("64.376.475/0001-60")).toBe(true);
    expect(cnpjValid("11222333000181")).toBe(true);
    expect(cnpjValid("11222333000182")).toBe(false);
    expect(cnpjValid("11.111.111/1111-11")).toBe(false);
    expect(cnpjValid("52998224725")).toBe(false);
  });
  it("máscara e formato", () => {
    expect(maskCnpj("11")).toBe("11");
    expect(maskCnpj("112")).toBe("11.2");
    expect(maskCnpj("112223330")).toBe("11.222.333/0");
    expect(maskCnpj("1122233300018")).toBe("11.222.333/0001-8");
    expect(maskCnpj("11.222.333/0001-81999")).toBe("11.222.333/0001-81");
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
  });
});

describe("CPF ou CNPJ", () => {
  it("máscara troca de CPF para CNPJ a partir do 12º dígito", () => {
    expect(maskDocument("52998224725")).toBe("529.982.247-25");
    expect(maskDocument("529.982.247-251")).toBe("52.998.224/7251");
    expect(maskDocument("11222333000181")).toBe("11.222.333/0001-81");
  });
  it("valida, formata e diz o tipo", () => {
    expect(documentValid("529.982.247-25")).toBe(true);
    expect(documentValid("11.222.333/0001-81")).toBe(true);
    expect(documentValid("52998224724")).toBe(false);
    expect(documentKind("11222333000181")).toBe("CNPJ");
    expect(documentKind("52998224725")).toBe("CPF");
    expect(formatDocument("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatDocument("52998224725")).toBe("529.982.247-25");
  });
});

it("closedMonthPending: só as doações de meses já fechados", () => {
  const item = (date: string) => ({ entryId: date, date, name: "Doação", donationCents: 100, receiptedCents: 0 });
  expect(closedMonthPending([item("2026-11-30"), item("2026-12-01"), item("2026-12-02")], "2026-12-02")).toEqual([
    item("2026-11-30"),
  ]);
});

describe("integerInWords", () => {
  it.each([
    [1, "um"],
    [15, "quinze"],
    [21, "vinte e um"],
    [100, "cem"],
    [101, "cento e um"],
    [999, "novecentos e noventa e nove"],
    [1000, "mil"],
    [1005, "mil e cinco"],
    [1100, "mil e cem"],
    [1234, "mil duzentos e trinta e quatro"],
    [2300, "dois mil e trezentos"],
    [21000, "vinte e um mil"],
    [101200, "cento e um mil e duzentos"],
    [1000000, "um milhão"],
    [2100000, "dois milhões e cem mil"],
    [1200345, "um milhão duzentos mil trezentos e quarenta e cinco"],
  ])("%i", (n, words) => expect(integerInWords(n)).toBe(words));
});

describe("moneyInWords", () => {
  it.each([
    [100, "um real"],
    [5, "cinco centavos"],
    [1, "um centavo"],
    [150, "um real e cinquenta centavos"],
    [123456, "mil duzentos e trinta e quatro reais e cinquenta e seis centavos"],
    [100000000, "um milhão de reais"],
    [100000100, "um milhão e um reais"],
  ])("%i", (cents, words) => expect(moneyInWords(cents)).toBe(words));
});

describe("paymentKindOf", () => {
  it("sugere pela forma do lançamento", () => {
    expect(paymentKindOf("PIX")).toEqual({ kind: "pix", other: "" });
    expect(paymentKindOf("Transferência (TED)")).toEqual({ kind: "transferencia", other: "" });
    expect(paymentKindOf("Dinheiro")).toEqual({ kind: "dinheiro", other: "" });
    expect(paymentKindOf("Cartão de crédito")).toEqual({ kind: "outra", other: "Cartão de crédito" });
  });
});

it("longDate", () => {
  expect(longDate("2026-03-01")).toBe("1 de março de 2026");
});

describe("receiptDefaults", () => {
  it("receita sugere recibo de doação com o que falta", () => {
    expect(
      receiptDefaults({ date: "2027-03-02", totalCents: 10000, name: "Doação" }, "PIX", [
        { amountCents: 4000, canceledAt: null },
        { amountCents: 9000, canceledAt: "2027-03-03T10:00:00Z" },
      ]),
    ).toEqual({
      kind: "doacao",
      amountCents: 6000,
      receivedOn: "2027-03-02",
      paymentKind: "pix",
      paymentOther: "",
      description: "",
    });
  });

  it("despesa sugere recibo de pagamento com o histórico como referência", () => {
    expect(receiptDefaults({ date: "2027-04-10", totalCents: -25000, name: "Oficina de nós" }, "Dinheiro", [])).toEqual(
      {
        kind: "pagamento",
        amountCents: 25000,
        receivedOn: "2027-04-10",
        paymentKind: "dinheiro",
        paymentOther: "",
        description: "Oficina de nós",
      },
    );
  });

  it("nada quando os recibos válidos já cobrem o total", () => {
    expect(
      receiptDefaults({ date: "2027-04-10", totalCents: -25000 }, "PIX", [{ amountCents: 25000, canceledAt: null }]),
    ).toBeNull();
  });
});

it("nome do arquivo e linha da observação", () => {
  expect(receiptFilename("pagamento", 3, 2027)).toBe("recibo-pagamento-003-2027.pdf");
  expect(receiptFilename("doacao", 1, 2027)).toBe("recibo-doacao-001-2027.pdf");
  expect(receiptNotesLine(3, 2027)).toBe("Recibo de pagamento nº 003/2027");
});

it("paymentReference tira a pontuação do fim (o recibo fecha a frase)", () => {
  expect(paymentReference(" oficina de nós. ")).toBe("oficina de nós");
  expect(paymentReference("parcela 2/3;")).toBe("parcela 2/3");
  expect(paymentReference("NF 123")).toBe("NF 123");
});

it("receiptNumber: três algarismos por padrão", () => {
  expect(receiptNumber(3, 2027)).toBe("003/2027");
  expect(receiptNumber(42, 2027)).toBe("042/2027");
  expect(receiptNumber(1234, 2027)).toBe("1234/2027");
});
