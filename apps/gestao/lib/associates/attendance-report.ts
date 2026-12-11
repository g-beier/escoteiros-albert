// PDFs da frequência (Docs 12 e 45, como diário de classe): conteúdo puro, a partir das mesmas grades da tela
// (`youthGrid` / `adultGrid` em attendance-grid.ts). A4 paisagem.
//
// Jovens (Doc 12): uma parte por semestre e seção (cada uma começa em página nova), com totais por jovem no
// semestre (OK, F, FJ e % = OK / (OK + F)) e linhas em branco para quem chegar.
// Semestre com mais sábados do que cabem numa folha se divide em partes seguidas.
// Adultos (Doc 45): transposto, como a tela: lançamentos nas linhas (dia e rótulo à esquerda, por mês), adultos nas
// colunas sob a faixa da seção/área, com o % do ano no começo do nome (vermelho abaixo do limite de Configurações ›
// Frequência).

import {
  MARK_TEXT,
  MONTH_LONG,
  MONTH_SHORT,
  monthOf,
  presencePercent,
  type AnyMark,
} from "@/lib/associates/attendance";
import type { GridColumn, GridGroup } from "@/lib/associates/attendance-grid";

/** Colunas de datas numa folha (A4 paisagem, ~6,5 mm cada). */
export const MAX_REPORT_COLUMNS = 30;
/** Linhas em branco no fim de cada seção dos jovens (quem entrar no semestre). */
export const BLANK_YOUTH_ROWS = 2;

export type ReportColumn = {
  key: string;
  day: string;
  /** Dia do mês ("7"). */
  dayText: string;
  monthStart: boolean;
};

/** Mês sobre as colunas: "abr" sobre `span` colunas. */
export type ReportMonth = { label: string; span: number };

export type ReportCell = {
  text: string;
  /** Célula vazia (sem marca): ponto no centro, como na tela. Fora do período sai "–", igual à marca digitada. */
  dot: boolean;
  /** Sábado sem atividade na seção. */
  off: boolean;
  /** Marca para revisar: texto em vermelho. */
  review: boolean;
  /** Marca dada em outra seção (passagem): cor do ramo de origem. */
  fill: string | null;
};

export type ReportRow = {
  key: string;
  name: string;
  tag: string | null;
  cells: ReportCell[];
  /** Totais do semestre. */
  totals: { ok: number; f: number; fj: number; percent: number | null };
};

export type ReportBand = { key: string; title: string; fill: string; rows: ReportRow[]; blank: number };

export type AttendanceReportPart = {
  key: string;
  /** "1º semestre de 2026" (com "(continuação)" quando o semestre se divide). */
  period: string;
  /** A seção da parte. */
  title: string;
  columns: ReportColumn[];
  months: ReportMonth[];
  bands: ReportBand[];
};

const semesterOf = (day: string) => (Number(day.slice(5, 7)) <= 6 ? 1 : 2);

/** Índices das colunas por semestre, em fatias de até `max` colunas. */
export function columnChunks(columns: Pick<GridColumn, "day">[], max = MAX_REPORT_COLUMNS) {
  const chunks: { semester: 1 | 2; index: number; columns: number[] }[] = [];
  for (const semester of [1, 2] as const) {
    const indexes = columns.flatMap((c, i) => (semesterOf(c.day) === semester ? [i] : []));
    for (let start = 0, index = 0; start < indexes.length; start += max, index++)
      chunks.push({ semester, index, columns: indexes.slice(start, start + max) });
  }
  return chunks;
}

/** Meses sobre as colunas, juntando as vizinhas do mesmo mês. */
export function reportMonths(columns: Pick<ReportColumn, "day">[]): ReportMonth[] {
  const months: ReportMonth[] = [];
  let last = "";
  for (const c of columns) {
    const month = c.day.slice(0, 7);
    if (month === last) months[months.length - 1].span++;
    else months.push({ label: MONTH_SHORT[Number(c.day.slice(5, 7)) - 1], span: 1 });
    last = month;
  }
  return months;
}

const periodLabel = (semester: 1 | 2, year: number, index: number) =>
  `${semester}º semestre de ${year}${index > 0 ? " (continuação)" : ""}`;

function reportColumns(columns: GridColumn[], picked: number[]): ReportColumn[] {
  return picked.map((i, n) => {
    const c = columns[i];
    return {
      key: c.key,
      day: c.day,
      dayText: String(Number(c.day.slice(8, 10))),
      monthStart: n === 0 || c.monthStart,
    };
  });
}

function reportCell(cell: GridGroup["rows"][number]["cells"][number]): ReportCell {
  const mark = cell.mark as AnyMark | null;
  return {
    text: mark ? MARK_TEXT[mark] : cell.derived ? MARK_TEXT.na : "",
    dot: !mark && !cell.derived,
    off: cell.off,
    review: cell.review,
    fill: cell.originFill ?? null,
  };
}

/** Doc 12: grade dos jovens (já sem as seções ocultas) → partes por semestre e seção. */
export function youthReport(input: {
  year: number;
  columns: GridColumn[];
  groups: GridGroup[];
}): Extract<AttendanceReport, { kind: "jovens" }> {
  const parts: AttendanceReportPart[] = [];
  for (const chunk of columnChunks(input.columns)) {
    const columns = reportColumns(input.columns, chunk.columns);
    for (const group of input.groups) {
      if (!group.rows.length) continue;
      const rows = group.rows.map((row): ReportRow => {
        const marks = chunk.columns.map((i) => row.cells[i].mark);
        const count = (mark: AnyMark) => marks.filter((m) => m === mark).length;
        return {
          key: row.key,
          name: row.fullName,
          tag: row.tag ?? null,
          cells: chunk.columns.map((i) => reportCell(row.cells[i])),
          totals: { ok: count("ok"), f: count("f"), fj: count("fj"), percent: presencePercent(marks) },
        };
      });
      parts.push({
        key: `${chunk.semester}:${chunk.index}:${group.key}`,
        period: periodLabel(chunk.semester, input.year, chunk.index),
        title: group.title,
        columns,
        months: reportMonths(columns),
        bands: [{ key: group.key, title: group.title, fill: group.fill, rows, blank: BLANK_YOUTH_ROWS }],
      });
    }
  }
  return { kind: "jovens", year: input.year, parts };
}

/** Pessoas (colunas) numa folha de adultos: A4 paisagem, ~6,5 mm cada. */
export const MAX_ADULT_COLUMNS = 34;

/** Adulto numa coluna: % do ano no começo do nome. */
export type AdultReportPerson = { key: string; name: string; percent: number | null; low: boolean };
/** Faixa sobre as colunas (seção, área, outros): `span` pessoas. */
export type AdultReportGroup = { key: string; title: string; fill: string; span: number };
/** Lançamento numa linha: dia à esquerda (só no primeiro do dia) e o rótulo. */
export type AdultReportSession = { key: string; dayText: string; label: string | null; cells: ReportCell[] };
export type AdultReportMonth = { key: string; label: string; sessions: AdultReportSession[] };

export type AdultReportPart = {
  key: string;
  /** "Adultos 1–34 de 50" quando as pessoas não cabem numa folha; senão null. */
  range: string | null;
  groups: AdultReportGroup[];
  people: AdultReportPerson[];
  months: AdultReportMonth[];
};

export type AttendanceReport =
  | { kind: "jovens"; year: number; parts: AttendanceReportPart[] }
  | { kind: "adultos"; year: number; parts: AdultReportPart[] };

/**
 * Doc 45: como a tela (transposta): lançamentos nas linhas, agrupados por mês, com o dia e o rótulo à esquerda;
 * adultos nas colunas, sob a faixa da seção ou área, com o % do ano no começo do nome. Mais pessoas do que cabem:
 * partes seguidas, cada uma com todos os lançamentos do ano.
 */
export function adultReport(input: {
  year: number;
  columns: GridColumn[];
  groups: GridGroup[];
  /** Percentual abaixo do qual o nome sai em vermelho (null = sem destaque). */
  highlightBelow: number | null;
}): Extract<AttendanceReport, { kind: "adultos" }> {
  const flat = input.groups.flatMap((g) => g.rows.map((row) => ({ group: g, row })));
  const parts: AdultReportPart[] = [];
  for (let start = 0; start < flat.length; start += MAX_ADULT_COLUMNS) {
    const slice = flat.slice(start, start + MAX_ADULT_COLUMNS);
    const groups: AdultReportGroup[] = [];
    for (const { group } of slice) {
      const last = groups.at(-1);
      if (last?.key === group.key) last.span++;
      else groups.push({ key: group.key, title: group.title, fill: group.fill, span: 1 });
    }
    const people = slice.map(({ row }): AdultReportPerson => {
      const percent = presencePercent(row.cells.map((c) => c.mark));
      return {
        key: row.key,
        name: row.name,
        percent,
        low: input.highlightBelow !== null && percent !== null && percent < input.highlightBelow,
      };
    });
    const months: AdultReportMonth[] = [];
    input.columns.forEach((c, i) => {
      const key = c.day.slice(0, 7);
      if (months.at(-1)?.key !== key) months.push({ key, label: MONTH_LONG[monthOf(c.day)], sessions: [] });
      months.at(-1)!.sessions.push({
        key: c.key,
        dayText: c.firstOfDay ? String(Number(c.day.slice(8, 10))) : "",
        label: c.label,
        cells: slice.map(({ row }) => reportCell(row.cells[i])),
      });
    });
    parts.push({
      key: String(start),
      range: flat.length > MAX_ADULT_COLUMNS ? `Adultos ${start + 1}–${start + slice.length} de ${flat.length}` : null,
      groups,
      people,
      months,
    });
  }
  return { kind: "adultos", year: input.year, parts };
}
