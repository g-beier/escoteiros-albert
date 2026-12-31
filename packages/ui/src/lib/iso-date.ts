/** Datas "AAAA-MM-DD" (o valor do `<input type="date">`) para o calendário, que trabalha com `Date` local, e de volta. */

/** null para vazio, incompleto ou ano ainda sendo digitado ("0002-05-10"). */
export function parseISODate(value: string | number | undefined | null): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1000) return null;
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

export function toISODate(date: Date): string {
  const pad = (value: number, size: number) => String(value).padStart(size, "0");
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;
}

/** Hoje em Brasília, como `todayISO()` do app, qualquer que seja o fuso do aparelho. */
export const todayInBrazil = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export type ISORange = { from: string; to: string };

/**
 * Clique num dia do calendário de período: o primeiro começa um período novo, o segundo o fecha (em qualquer ordem).
 * `start` é o dia do primeiro clique, ou null quando ainda não houve.
 */
export function pickRangeDay(start: string | null, day: string): { range: ISORange; start: string | null } {
  if (!start) return { range: { from: day, to: "" }, start: day };
  return { range: day < start ? { from: day, to: start } : { from: start, to: day }, start: null };
}
