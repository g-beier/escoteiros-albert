/** Meses como "AAAA-MM", o mesmo valor do `<input type="month">`. Comparar o texto já compara as datas. */

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export type MonthRange = { from: string; to: string };

export const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** Os doze meses do ano. */
export const monthsOfYear = (year: number) =>
  MONTH_NAMES.map((_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);

/** "Março". */
export const monthName = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1];

/** "Mar". */
export const monthShort = (month: string) => monthName(month).slice(0, 3);

/** "Março de 2027". */
export const monthTitle = (month: string) => `${monthName(month)} de ${month.slice(0, 4)}`;

/** "Março de 2027", "Mar – mai de 2027", "Nov de 2026 – fev de 2027"; vazio sem início. */
export function monthRangeTitle({ from, to }: MonthRange): string {
  if (!from) return "";
  if (!to || from === to) return monthTitle(from);
  const end = `${monthShort(to).toLowerCase()} de ${to.slice(0, 4)}`;
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${monthShort(from)} – ${end}`
    : `${monthShort(from)} de ${from.slice(0, 4)} – ${end}`;
}
