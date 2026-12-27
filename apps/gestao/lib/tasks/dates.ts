// Datas das Ações: meses como `AAAA-MM-01` e o formato curto do Doc 04 ("16-17.1", "Até 10.5").

import { MONTHS } from "@/lib/finance/export/period";

const pad = (n: number) => String(n).padStart(2, "0");

/** 1º dia do mês de uma data `AAAA-MM-DD` (ou `AAAA-MM`). */
export const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`;

/** Mês `AAAA-MM` de uma data. */
export const monthSlug = (iso: string) => iso.slice(0, 7);

/** `AAAA-MM` válido → 1º dia do mês; senão nulo. */
export function parseMonthSlug(value: string | undefined | null): string | null {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return `${value}-01`;
}

/** Soma meses a um 1º dia de mês. */
export function addMonths(month: string, delta: number): string {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1 + delta;
  const y = year + Math.floor(index / 12);
  const m = ((index % 12) + 12) % 12;
  return `${y}-${pad(m + 1)}-01`;
}

/** Meses de `from` até `to` (inclusive), ambos 1º dia. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = monthOf(from); m <= monthOf(to) && out.length < 240; m = addMonths(m, 1)) out.push(m);
  return out;
}

/** Soma dias a `AAAA-MM-DD`. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Dias de `from` até `to` (negativo = antes). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Dia da semana (0 = domingo). */
export const weekday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();

/** "Maio", "Novembro". */
export const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];

/** "MAIO", "NOV/26" (com o ano curto quando `withYear`). */
export function monthHeading(month: string, withYear = false): string {
  const name = monthName(month).toUpperCase();
  return withYear ? `${name.slice(0, 3)}/${month.slice(2, 4)}` : name;
}

/**
 * Meses marcados (1–12) como texto curto, em trechos: "mar-mai", "mar, jun", "fev-abr, ago"; nenhum ou todos = vazio.
 */
export function monthsLabel(months: number[]): string {
  const sorted = [...new Set(months)].filter((m) => m >= 1 && m <= 12).sort((a, b) => a - b);
  if (!sorted.length || sorted.length === 12) return "";
  const short = (m: number) => MONTHS[m - 1].slice(0, 3).toLowerCase();
  const runs: number[][] = [];
  for (const m of sorted) {
    const last = runs.at(-1);
    if (last && m === last.at(-1)! + 1) last.push(m);
    else runs.push([m]);
  }
  return runs.map((r) => (r.length === 1 ? short(r[0]) : `${short(r[0])}-${short(r.at(-1)!)}`)).join(", ");
}

/** "Maio de 2027". */
export const monthTitle = (month: string) => `${monthName(month)} de ${month.slice(0, 4)}`;

/** Dia do mês sem zero à esquerda: "4", "29". */
const day = (iso: string) => String(Number(iso.slice(8, 10)));

/** "29.4" (formato da planilha: sem zero à esquerda). */
export const dayMonth = (iso: string) => `${day(iso)}.${Number(iso.slice(5, 7))}`;

/**
 * Data ou período no formato do Doc 04: "30.1", "16-17.1", "28.1-12.2". Ano diferente do `year` de referência entra no
 * fim ("30.11.26").
 */
export function shortRange(start: string, end?: string | null, year?: number): string {
  const suffix = (iso: string) => (year !== undefined && Number(iso.slice(0, 4)) !== year ? `.${iso.slice(2, 4)}` : "");
  if (!end || end === start) return `${dayMonth(start)}${suffix(start)}`;
  if (start.slice(0, 7) === end.slice(0, 7)) return `${day(start)}-${dayMonth(end)}${suffix(end)}`;
  return `${dayMonth(start)}${suffix(start)}-${dayMonth(end)}${suffix(end)}`;
}

/**
 * Datas possíveis de um evento, como no Doc 04: "17 ou 24.4", "16-17 ou 23-24.1" no mesmo mês; "29.4 ou 6.5" entre
 * meses. Uma só: a de sempre (`shortRange`).
 */
export function optionsLabel(options: { startsOn: string; endsOn: string | null }[], year?: number): string {
  const labels = options.map((o) => shortRange(o.startsOn, o.endsOn, year));
  if (labels.length <= 1) return labels[0] ?? "";
  const month = (l: string) => l.slice(l.lastIndexOf("."));
  const sameMonth = labels.every((l) => month(l) === month(labels[0]) && !l.slice(0, l.lastIndexOf(".")).includes("."));
  return sameMonth
    ? `${labels.map((l) => l.slice(0, l.lastIndexOf("."))).join(" ou ")}${month(labels[0])}`
    : labels.join(" ou ");
}

/** Dias de uma data alternativa no calendário, sempre com o dia: "24", "23-24", "29.4-1.5". */
export function rangeDays(start: string, end?: string | null): string {
  if (!end || end === start) return day(start);
  return start.slice(0, 7) === end.slice(0, 7) ? `${day(start)}-${day(end)}` : `${dayMonth(start)}-${dayMonth(end)}`;
}

/** Sábados de um ano (colunas da linha do tempo, como a aba Datas). */
export function saturdays(year: number): string[] {
  const out: string[] = [];
  let day = `${year}-01-01`;
  while (weekday(day) !== 6) day = addDays(day, 1);
  for (; day.startsWith(String(year)); day = addDays(day, 7)) out.push(day);
  return out;
}

const longNumber = (iso: string) => (iso.endsWith("-01") ? "1º" : day(iso));
const longMonth = (iso: string, year?: number) =>
  `${monthName(iso).toLowerCase()}${year !== undefined && Number(iso.slice(0, 4)) !== year ? ` de ${iso.slice(0, 4)}` : ""}`;

/** "1º de dezembro", "19 de fevereiro"; com o ano, se for outro que não `year`. */
export const longDay = (iso: string, year?: number) => `${longNumber(iso)} de ${longMonth(iso, year)}`;

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/**
 * Data de um evento por extenso, com as outras possíveis: "Sábado, 20 de fevereiro", "16 e 17 de janeiro", "25 a 29 de
 * janeiro", "18 de março a 9 de abril", "13 ou 20 de março".
 */
export function longDates(options: { startsOn: string; endsOn: string | null }[], year?: number): string {
  const [first] = options;
  if (!first) return "";
  if (options.length === 1 && (!first.endsOn || first.endsOn === first.startsOn))
    return `${WEEKDAYS[weekday(first.startsOn)]}, ${longDay(first.startsOn, year)}`;
  const days = ({ startsOn, endsOn }: (typeof options)[number]) =>
    !endsOn || endsOn === startsOn
      ? longNumber(startsOn)
      : `${longNumber(startsOn)} ${daysBetween(startsOn, endsOn) === 1 ? "e" : "a"} ${longNumber(endsOn)}`;
  const month = first.startsOn.slice(0, 7);
  if (options.every((o) => o.startsOn.startsWith(month) && (o.endsOn ?? o.startsOn).startsWith(month)))
    return `${options.map(days).join(" ou ")} de ${longMonth(first.startsOn, year)}`;
  return options
    .map((o) =>
      o.endsOn && o.endsOn !== o.startsOn
        ? `${longDay(o.startsOn, year)} a ${longDay(o.endsOn, year)}`
        : longDay(o.startsOn, year),
    )
    .join(" ou ");
}

/** Distância até um evento: "já passou", "em andamento", "hoje", "amanhã", "em 5 dias", "em 3 semanas". */
export function fromToday(today: string, start: string, end?: string | null): string {
  if ((end ?? start) < today) return "já passou";
  if (start < today) return "em andamento";
  const days = daysBetween(today, start);
  if (days === 0) return "hoje";
  if (days === 1) return "amanhã";
  return days < 14 ? `em ${days} dias` : `em ${Math.round(days / 7)} semanas`;
}
