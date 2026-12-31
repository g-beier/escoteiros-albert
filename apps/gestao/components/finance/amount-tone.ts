/**
 * Cor de um valor que entrou ou saiu (lançamento, linha do extrato, rateio): receita verde, despesa laranja, como na
 * Transparência do site; o sinal vem do texto. Saldos e resultados só ganham cor (`text-expense`) quando negativos.
 * Vermelho é atraso ou erro, nunca despesa.
 */
export const amountTone = (cents: number) => (cents < 0 ? "text-expense" : cents > 0 ? "text-income" : undefined);

/** Cor do tipo da rubrica. */
export const kindTone = (kind: "receita" | "despesa" | null | undefined) =>
  kind === "receita" ? "text-income" : kind === "despesa" ? "text-expense" : "text-muted-foreground";
