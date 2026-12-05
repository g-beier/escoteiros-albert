// Recibos de doação (046) e de pagamento (062): regras puras usadas no formulário, na action e no PDF.

/** Doação: o grupo recebe (lançamento de receita). Pagamento: alguém recebe do grupo (lançamento de despesa). */
export type ReceiptKind = "doacao" | "pagamento";

export const RECEIPT_KIND_TITLES: Record<ReceiptKind, string> = {
  doacao: "Recibo de doação",
  pagamento: "Recibo de pagamento",
};

/** Tipo de recibo que cabe no lançamento, pelo sinal do total. */
export const receiptKindOf = (totalCents: number): ReceiptKind => (totalCents > 0 ? "doacao" : "pagamento");

export type PaymentKind = "pix" | "transferencia" | "dinheiro" | "outra";

export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  pix: "Pix",
  transferencia: "Transferência",
  dinheiro: "Dinheiro",
  outra: "Outra",
};
export const PAYMENT_KINDS = ["pix", "transferencia", "dinheiro", "outra"] as const satisfies readonly PaymentKind[];

/** Dados do grupo impressos no recibo (os mesmos do rodapé do modelo do GEAS). */
export const GROUP_INFO = {
  name: "Grupo Escoteiro Albert Schweitzer – 38º RS",
  cnpj: "64.376.475/0001-60",
  address: "R. Cel. Camisão, 30 – Higienópolis - Porto Alegre, RS",
  zip: "CEP 90540-050",
  phone: "Fone (51) 99579-4880",
  site: "escoteirosalbert.com.br",
  city: "Porto Alegre",
} as const;

/** Só os dígitos do CPF digitado ("529.982.247-25" → "52998224725"). */
export const cpfDigits = (value: string) => value.replace(/\D/g, "");

/** CPF com os dígitos verificadores certos (mesma regra de `public.cpf_valid`). */
export function cpfValid(value: string): boolean {
  const cpf = cpfDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digits = [...cpf].map(Number);
  const check = (length: number) => {
    const sum = digits.slice(0, length).reduce((total, digit, i) => total + digit * (length + 1 - i), 0);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === digits[9] && check(10) === digits[10];
}

/** "52998224725" → "529.982.247-25" (o que não tiver 11 dígitos volta como veio). */
export function formatCpf(value: string): string {
  const cpf = cpfDigits(value);
  return cpf.length === 11 ? `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}` : value;
}

/** Máscara do CPF enquanto se digita: "5299822" → "529.982.2"; ignora o que não é dígito e passa de 11. */
export function maskCpf(value: string): string {
  const d = cpfDigits(value).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Só os dígitos do CPF ou CNPJ digitado. */
export const documentDigits = cpfDigits;

/** CNPJ com os dígitos verificadores certos (mesma regra de `public.cnpj_valid`). */
export function cnpjValid(value: string): boolean {
  const cnpj = documentDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digits = [...cnpj].map(Number);
  const weights = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const check = (length: number) => {
    const w = weights.slice(13 - length);
    const rest = digits.slice(0, length).reduce((total, digit, i) => total + digit * w[i], 0) % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === digits[12] && check(13) === digits[13];
}

/** "11222333000181" → "11.222.333/0001-81" (o que não tiver 14 dígitos volta como veio). */
export function formatCnpj(value: string): string {
  const d = documentDigits(value);
  return d.length === 14
    ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
    : value;
}

/** Máscara do CNPJ enquanto se digita: "112223330" → "11.222.333/0". */
export function maskCnpj(value: string): string {
  const d = documentDigits(value).slice(0, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** CPF ou CNPJ enquanto se digita: até 11 dígitos, máscara de CPF; daí em diante, de CNPJ. */
export const maskDocument = (value: string) => (documentDigits(value).length > 11 ? maskCnpj(value) : maskCpf(value));

/** CPF (11 dígitos) ou CNPJ (14) válido. */
export const documentValid = (value: string) => cpfValid(value) || cnpjValid(value);

/** CPF ou CNPJ pelo número de dígitos. */
export const documentKind = (value: string): "CPF" | "CNPJ" => (documentDigits(value).length === 14 ? "CNPJ" : "CPF");

/** CPF ou CNPJ formatado. */
export const formatDocument = (value: string) =>
  documentKind(value) === "CNPJ" ? formatCnpj(value) : formatCpf(value);

/** Forma do recibo sugerida pelo nome da forma de pagamento do lançamento. */
export function paymentKindOf(methodName: string): { kind: PaymentKind; other: string } {
  const name = methodName
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
  if (/\bpix\b/.test(name)) return { kind: "pix", other: "" };
  if (/transf|\bted\b|\bdoc\b|deposito/.test(name)) return { kind: "transferencia", other: "" };
  if (/dinheiro|especie/.test(name)) return { kind: "dinheiro", other: "" };
  return { kind: "outra", other: methodName.trim() };
}

/**
 * O "referente a …" do recibo de pagamento entra no meio da frase, que o recibo fecha com ponto final: sem espaços nem
 * pontuação no fim ("Oficina de nós." → "Oficina de nós").
 */
export const paymentReference = (text: string) => text.trim().replace(/[\s.;:,]+$/u, "");

/** Número com ao menos três algarismos: 3 → "003", 1234 → "1234" (mesma regra de `public.receipt_number`). */
export const padReceiptNumber = (number: number) => String(number).padStart(3, "0");

/** "003/2027" */
export const receiptNumber = (number: number, year: number) => `${padReceiptNumber(number)}/${year}`;

const UNITS = [
  "",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];
const TENS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const HUNDREDS = [
  "",
  "cento",
  "duzentos",
  "trezentos",
  "quatrocentos",
  "quinhentos",
  "seiscentos",
  "setecentos",
  "oitocentos",
  "novecentos",
];

/** 0 < n < 1000 por extenso ("cento e vinte e três"). */
function hundreds(n: number): string {
  if (n === 100) return "cem";
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(HUNDREDS[h]);
  if (rest < 20) {
    if (rest) parts.push(UNITS[rest]);
  } else {
    parts.push(TENS[Math.floor(rest / 10)]);
    if (rest % 10) parts.push(UNITS[rest % 10]);
  }
  return parts.join(" e ");
}

/** Inteiro por extenso, até 999 bilhões ("mil duzentos e trinta e quatro", "dois milhões e cem mil"). */
export function integerInWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) throw new RangeError(`Fora do intervalo: ${n}`);
  if (n === 0) return "zero";
  const scales: [number, string, string][] = [
    [1e9, "bilhão", "bilhões"],
    [1e6, "milhão", "milhões"],
    [1e3, "mil", "mil"],
    [1, "", ""],
  ];
  const groups: { count: number; text: string }[] = [];
  let rest = n;
  for (const [size, one, many] of scales) {
    const count = Math.floor(rest / size);
    rest %= size;
    if (!count) continue;
    const text =
      size === 1e3 && count === 1
        ? "mil"
        : size === 1
          ? hundreds(count)
          : `${hundreds(count)} ${count === 1 ? one : many}`;
    groups.push({ count, text });
  }
  // "e" antes do último grupo quando ele é menor que cem ou centena redonda ("mil e cem", "dois milhões e cem mil");
  // senão, só espaço ("mil duzentos e trinta")
  return groups
    .map((group, i) => {
      if (i === 0) return group.text;
      const small = group.count < 100 || group.count % 100 === 0;
      return i === groups.length - 1 && small ? ` e ${group.text}` : ` ${group.text}`;
    })
    .join("");
}

/** Valor em reais por extenso: 123456 → "mil duzentos e trinta e quatro reais e cinquenta e seis centavos". */
export function moneyInWords(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) throw new RangeError(`Valor inválido: ${cents}`);
  const reais = Math.floor(cents / 100);
  const centavos = cents % 100;
  const parts: string[] = [];
  if (reais) {
    // "um milhão de reais", "dois bilhões de reais"
    const of = reais % 1e6 === 0 ? " de" : "";
    parts.push(`${integerInWords(reais)}${of} ${reais === 1 ? "real" : "reais"}`);
  }
  if (centavos) parts.push(`${integerInWords(centavos)} ${centavos === 1 ? "centavo" : "centavos"}`);
  return parts.length ? parts.join(" e ") : "zero real";
}

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

/** "2026-12-02" → "2 de dezembro de 2026" */
export function longDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return `${day} de ${MONTHS[month - 1]} de ${year}`;
}

/** Nome do arquivo do PDF: "recibo-doacao-003-2027.pdf", "recibo-pagamento-003-2027.pdf" */
export const receiptFilename = (kind: ReceiptKind, number: number, year: number) =>
  `recibo-${kind}-${padReceiptNumber(number)}-${year}.pdf`;

/** "Recibo de pagamento nº 003/2027": a linha que o recibo de pagamento deixa na observação (`receipt_notes_line`). */
export const receiptNotesLine = (number: number, year: number) =>
  `Recibo de pagamento nº ${receiptNumber(number, year)}`;

/** Recibo emitido, como as telas e o PDF o leem. */
export type DonationReceipt = {
  id: string;
  kind: ReceiptKind;
  year: number;
  number: number;
  entryId: string | null;
  /** Doador (doação) ou quem recebeu (pagamento). */
  donorName: string;
  /** CPF ou CNPJ, só dígitos. */
  donorDocument: string;
  amountCents: number;
  receivedOn: string;
  /** "Referente a …" (só pagamento). */
  description: string | null;
  paymentKind: PaymentKind;
  paymentOther: string | null;
  entryReference: string;
  issuedAt: string;
  canceledAt: string | null;
  cancelReason: string | null;
};

/** Doação de empresa sem recibo (048): basta o CNPJ. */
export type ReceiptWaiver = { donorName: string; donorCnpj: string; createdAt: string };

/** Lançamento com rateio em rubrica de doação ainda sem recibo (nem dispensa). */
export type PendingDonation = {
  entryId: string;
  date: string;
  name: string;
  donationCents: number;
  receiptedCents: number;
};

/** Primeiro dia do mês de `today` ("2026-12-02" → "2026-12-01"): antes dele, o mês já fechou. */
export const monthStart = (today: string) => `${today.slice(0, 7)}-01`;

/** Doações de meses já fechados ainda sem recibo: o que o Início acusa. */
export const closedMonthPending = (list: PendingDonation[], today: string) =>
  list.filter((item) => item.date < monthStart(today));

/** Versão atual da assinatura (sem a imagem). */
export type ReceiptSignature = { id: string; presidentName: string; presidentCpf: string; createdAt: string };

/** Sugestões do formulário de emissão a partir do lançamento. */
export type ReceiptDefaults = {
  kind: ReceiptKind;
  /** O que ainda falta cobrir com recibo (total do lançamento menos os recibos válidos). */
  amountCents: number;
  receivedOn: string;
  paymentKind: PaymentKind;
  paymentOther: string;
  /** "Referente a" sugerido (pagamento: o histórico do lançamento). */
  description: string;
};

/** Receita → recibo de doação; despesa → recibo de pagamento. `null` quando os recibos válidos já cobrem o total. */
export function receiptDefaults(
  entry: { date: string; totalCents: number; name?: string },
  paymentMethodName: string,
  receipts: Pick<DonationReceipt, "amountCents" | "canceledAt">[],
): ReceiptDefaults | null {
  if (entry.totalCents === 0) return null;
  const used = receipts.filter((r) => !r.canceledAt).reduce((sum, r) => sum + r.amountCents, 0);
  const amountCents = Math.abs(entry.totalCents) - used;
  if (amountCents <= 0) return null;
  const kind = receiptKindOf(entry.totalCents);
  const payment = paymentKindOf(paymentMethodName);
  return {
    kind,
    amountCents,
    receivedOn: entry.date,
    paymentKind: payment.kind,
    paymentOther: payment.other,
    description: kind === "pagamento" ? (entry.name ?? "").trim().slice(0, 300) : "",
  };
}
