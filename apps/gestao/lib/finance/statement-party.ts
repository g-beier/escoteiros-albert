// Dados de quem está do outro lado de uma movimentação do extrato, lidos do histórico do banco. O Nubank (e outros)
// escrevem o Pix como "Transferência recebida pelo Pix - NOME - 00.000.000/0001-00 - BANCO S.A. (0000) Agência: 1
// Conta: 2-3". Servem para copiar e para preencher recibo e doação de empresa sem redigitar.

import { cnpjValid, cpfValid } from "@/lib/finance/receipts";

export type PartyDocument = {
  kind: "cpf" | "cnpj";
  /** Como veio no extrato (com pontuação; CPF às vezes mascarado, "•••.456.789-••"). */
  text: string;
  /** Só dígitos; vazio quando mascarado. */
  digits: string;
  /** Dígitos completos e verificadores certos: dá para preencher um recibo. */
  usable: boolean;
};

export type StatementParty = {
  name?: string;
  document?: PartyDocument;
  bank?: string;
  agency?: string;
  account?: string;
};

const CNPJ = /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/;
// CPF completo ou com dígitos escondidos (•, *, x) nas pontas, como o banco mostra
const CPF = /(?:[\d•*xX]{3})\.\d{3}\.\d{3}-[\d•*xX]{2}/;
const BANK = /([^-]*?\S)\s*\((\d{3,4})\)/;
const AGENCY = /Ag[êe]ncia:\s*([\w.-]+)/i;
const ACCOUNT = /Conta:\s*([\w.-]+)/i;

function documentOf(text: string): PartyDocument | undefined {
  const cnpj = CNPJ.exec(text);
  if (cnpj) {
    const digits = cnpj[0].replace(/\D/g, "");
    return { kind: "cnpj", text: cnpj[0], digits, usable: cnpjValid(digits) };
  }
  const cpf = CPF.exec(text);
  if (cpf) {
    const digits = cpf[0].replace(/\D/g, "");
    const complete = digits.length === 11;
    return { kind: "cpf", text: cpf[0], digits: complete ? digits : "", usable: complete && cpfValid(digits) };
  }
  return undefined;
}

/**
 * Nome, CPF/CNPJ, banco, agência e conta de uma linha do extrato. O nome vem da contraparte já separada na
 * importação, senão do trecho do histórico logo antes do documento. Campos que o histórico não traz ficam de fora.
 */
export function statementParty(line: { description: string; counterparty?: string | null }): StatementParty {
  const text = line.description;
  const party: StatementParty = {};
  const document = documentOf(text);
  if (document) party.document = document;

  const parts = text.split(/\s+-\s+/).map((part) => part.trim());
  const docIndex = document ? parts.findIndex((part) => part.includes(document.text)) : -1;
  const name = line.counterparty?.trim() || (docIndex > 0 ? parts[docIndex - 1] : undefined);
  if (name && name !== document?.text) party.name = name;

  // banco depois do documento ("BANCO S.A. (0341)"), para não confundir com um nome que tenha parênteses
  const afterDocument = docIndex >= 0 ? parts.slice(docIndex + 1).join(" - ") : text;
  const bank = BANK.exec(afterDocument);
  if (bank) party.bank = `${bank[1]!.trim()} (${bank[2]})`;
  const agency = AGENCY.exec(afterDocument);
  if (agency) party.agency = agency[1];
  const account = ACCOUNT.exec(afterDocument);
  if (account) party.account = account[1];
  return party;
}

const TRN_TYPES: Record<string, string> = {
  CREDIT: "Crédito",
  DEBIT: "Débito",
  INT: "Juros",
  DIV: "Dividendos",
  FEE: "Tarifa",
  SRVCHG: "Tarifa de serviço",
  DEP: "Depósito",
  DIRECTDEP: "Depósito",
  ATM: "Saque",
  CASH: "Saque",
  POS: "Compra no cartão",
  XFER: "Transferência",
  CHECK: "Cheque",
  PAYMENT: "Pagamento",
  DIRECTDEBIT: "Débito automático",
  REPEATPMT: "Pagamento recorrente",
};

/** TRNTYPE do OFX em português, para quando o banco não descreve o tipo; OTHER e desconhecidos ficam sem nome. */
export function trnTypeLabel(trnType: string | null | undefined): string | undefined {
  return trnType ? TRN_TYPES[trnType.toUpperCase()] : undefined;
}
