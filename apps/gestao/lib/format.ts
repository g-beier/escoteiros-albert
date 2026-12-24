import { formatInputCents } from "@geas/ui/lib/money";

// Formatadores criados uma vez por processo: construir um `Intl.*Format` custa ~10 µs, e uma lista formata milhares de
// valores (em Materiais eram 25% do tempo da tela).
const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const DATE = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export function money(value: number | string) {
  return BRL.format(Number(value));
}

export function dateBR(value: string) {
  return DATE.format(new Date(`${value}T12:00:00Z`));
}

/** Hora do extrato ("14:32:05" → "14:32"); vazio sem hora. */
export function timeBR(value: string | null | undefined) {
  return value ? value.slice(0, 5) : "";
}

export const MONTHS_SHORT = [
  "jan.",
  "fev.",
  "mar.",
  "abr.",
  "maio",
  "jun.",
  "jul.",
  "ago.",
  "set.",
  "out.",
  "nov.",
  "dez.",
];

/** Mês e ano de `AAAA-MM-DD`: "jan. 2026", "maio 2027". */
export function monthYearBR(value: string) {
  return `${MONTHS_SHORT[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}`;
}

/** Centavos em reais ("R$ 1.234,56"); ausente vale zero. `money` recebe reais. */
export function formatCents(cents: number | string | null | undefined) {
  return money(Number(cents ?? 0) / 100);
}

/** Centavos para o formato do campo de valor (`MoneyInput`): -123456 → "-1.234,56"; ausente → "". */
export function centsToInput(cents: number | null | undefined) {
  return formatInputCents(cents);
}

/** "a1b2c3…f9e8": o FITID do Nubank é um UUID; o começo e o fim bastam para reconhecer. */
export function shortOfxId(id: string) {
  return id.length > 14 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id;
}
