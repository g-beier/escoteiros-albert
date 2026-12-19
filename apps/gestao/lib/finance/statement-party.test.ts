import { describe, expect, it } from "vitest";
import { statementParty, trnTypeLabel } from "@/lib/finance/statement-party";

// Dados fictícios: CNPJ e CPF gerados só para passar nos dígitos verificadores.
const PIX_EMPRESA =
  "Transferência recebida pelo Pix - EMPRESA EXEMPLO LTDA - 11.222.333/0001-81 - BANCO EXEMPLO S.A. (0999) Agência: 1 Conta: 12345-6";

describe("statementParty", () => {
  it("lê nome, CNPJ, banco, agência e conta de um Pix", () => {
    expect(statementParty({ description: PIX_EMPRESA })).toEqual({
      name: "EMPRESA EXEMPLO LTDA",
      document: { kind: "cnpj", text: "11.222.333/0001-81", digits: "11222333000181", usable: true },
      bank: "BANCO EXEMPLO S.A. (0999)",
      agency: "1",
      account: "12345-6",
    });
  });

  it("prefere a contraparte separada na importação", () => {
    expect(statementParty({ description: PIX_EMPRESA, counterparty: "Empresa Exemplo" }).name).toBe("Empresa Exemplo");
  });

  it("CPF completo pode preencher recibo; mascarado só aparece", () => {
    const full = statementParty({ description: "Pix enviado - FULANO DE TAL - 529.982.247-25 - BANCO X (0001)" });
    expect(full.document).toMatchObject({ kind: "cpf", digits: "52998224725", usable: true });
    const masked = statementParty({ description: "Pix recebido - FULANO DE TAL - •••.982.247-•• - BANCO X (0001)" });
    expect(masked.document).toMatchObject({ kind: "cpf", text: "•••.982.247-••", digits: "", usable: false });
    expect(masked.name).toBe("FULANO DE TAL");
  });

  it("CNPJ com dígito errado não preenche", () => {
    expect(statementParty({ description: "Pix - X - 11.222.333/0001-82" }).document?.usable).toBe(false);
  });

  it("histórico sem dados de contraparte devolve vazio", () => {
    expect(statementParty({ description: "Rendimento líquido" })).toEqual({});
    expect(statementParty({ description: "Pagamento de boleto", counterparty: "COMPANHIA DE AGUA" })).toEqual({
      name: "COMPANHIA DE AGUA",
    });
  });

  it("traduz o TRNTYPE; OTHER e desconhecidos ficam sem nome", () => {
    expect(trnTypeLabel("credit")).toBe("Crédito");
    expect(trnTypeLabel("OTHER")).toBeUndefined();
    expect(trnTypeLabel(null)).toBeUndefined();
  });
});
