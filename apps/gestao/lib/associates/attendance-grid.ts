// Modelo serializável da grade de frequência (servidor → cliente). Jovens e adultos usam a mesma grade: pessoas
// nas linhas, agrupadas em faixas (seção ou área), datas nas colunas.

import { upperCaseName } from "@geas/ui/lib/text";
import {
  activeOn,
  type AnyMark,
  adultGroups,
  periodSaturdays,
  type AttendancePeriod,
  shortName,
  youthBlocks,
  type AdultMarkRow,
  type AreaMember,
  type PersonHistory,
  type SectionInfo,
  type Session,
  type YouthMarkRow,
} from "@/lib/associates/attendance";
import { countAbsences, type AbsenceCount } from "@/lib/associates/attendance-alerts";
import type { AssociateFunction } from "@/lib/associates/controls";
import { SCOUT_BRANCHES, type ScoutBranch } from "@/lib/associates/model";
import { BRANCH_COLORS, ROLE_COLORS } from "@/lib/associates/reports";
import { AREA_COLOR_FILL, type AreaColor } from "@/lib/tasks/model";

export type GridKind = "jovens" | "adultos";

export type GridColumn = {
  /** Sábado (jovens) ou id do lançamento (adultos). */
  key: string;
  day: string;
  /** Rótulo do lançamento (adultos), ex.: "CDE". */
  label: string | null;
  /** Mais de um lançamento na mesma data: só a primeira coluna do dia mostra o número. */
  firstOfDay: boolean;
  /** Primeira coluna do mês (linha mais forte à esquerda). */
  monthStart: boolean;
  /** Já passou (para "a confirmar"). */
  past: boolean;
  linked?: boolean;
  locked?: boolean;
  provisionalDay?: string;
  provisionalPast?: boolean;
};

export type GridCell = {
  mark: AnyMark | null;
  /** Sem marca e fora do período: mostra "–", como a marca digitada. */
  derived: boolean;
  off: boolean;
  review: boolean;
  /** Adultos (frequência e previsão): observação que acompanha a marca. */
  note?: string | null;
  /** Jovens: seção em que a marca é gravada. */
  sectionId?: string;
  /** Histórico de outra seção: cor do ramo de origem e o nome da seção. */
  originFill?: string;
  originName?: string;
};

export type GridRow = {
  key: string;
  associateId: string;
  name: string;
  fullName: string;
  /** "em transição". */
  tag?: string;
  /** Adultos: % de presença no ano. */
  percent?: number | null;
  /**
   * Jovens ativos: último sábado já visto pela DME no alerta de faltas ("" = nenhum OK). A grade conta as faltas a
   * partir das marcas que mostra (countAbsences), então o alerta acompanha cada marca. Ausente = não conta (inativo).
   */
  ackThrough?: string;
  cells: GridCell[];
};

export type GridGroup = {
  key: string;
  title: string;
  /** Cor da faixa (ramo ou área). */
  fill: string;
  /** Jovens: a seção do bloco (sábado sem atividade). */
  sectionId?: string;
  rows: GridRow[];
};

// Montagem (servidor) ---------------------------------------------------------------------------------------------

const branchFill = (branch: ScoutBranch) => (branch === "adulto" ? ROLE_COLORS.dirigente : BRANCH_COLORS[branch]);

/** Jovens: colunas = sábados do ano; blocos = seções (só as não ocultas); `onlyReview` deixa só quem tem marca a revisar. */
export function youthGrid(input: {
  year: number;
  /** Só os sábados do período de atividades; sem período, o ano inteiro. */
  period?: AttendancePeriod | null;
  today: string;
  sections: SectionInfo[];
  people: PersonHistory[];
  marks: YouthMarkRow[];
  offDays: { section_id: string; day: string }[];
  hidden: Set<string>;
  onlyReview: boolean;
  /** OKs da DME no alerta de faltas: associado → último sábado visto. */
  acks?: Map<string, string>;
}): { columns: GridColumn[]; groups: GridGroup[]; review: number } {
  const days = periodSaturdays(input.year, input.period ?? null);
  const columns: GridColumn[] = days.map((day, i) => ({
    key: day,
    day,
    label: null,
    firstOfDay: true,
    monthStart: i === 0 || day.slice(5, 7) !== days[i - 1].slice(5, 7),
    past: day <= input.today,
  }));
  const sectionName = new Map(input.sections.map((s) => [s.id, s.name]));
  const blocks = youthBlocks({
    year: input.year,
    days,
    sections: input.sections,
    people: input.people,
    marks: input.marks,
    offDays: input.offDays,
    branchOrder: SCOUT_BRANCHES,
  });
  const review = input.marks.filter((m) => m.review_status === "para_revisar").length;
  const groups = blocks
    .filter((b) => !input.hidden.has(b.section.id))
    .map((b): GridGroup => ({
      key: b.section.id,
      title: b.section.name,
      fill: branchFill(b.section.branch),
      sectionId: b.section.id,
      rows: b.rows
        .filter((row) => !input.onlyReview || row.cells.some((c) => c.review))
        .map((row) => ({
          key: `${b.section.id}:${row.person.id}`,
          associateId: row.person.id,
          name: upperCaseName(row.person.name),
          fullName: upperCaseName(row.person.name),
          tag: row.transition ? "em transição" : undefined,
          ackThrough: row.person.active ? (input.acks?.get(row.person.id) ?? "") : undefined,
          cells: row.cells.map((c) => ({
            mark: c.mark,
            derived: c.derived,
            off: c.off,
            review: c.review,
            sectionId: c.sectionId,
            originFill: c.fromBranch ? branchFill(c.fromBranch) : undefined,
            originName: c.fromBranch ? sectionName.get(c.sectionId) : undefined,
          })),
        })),
    }))
    .filter((g) => g.rows.length > 0 || !input.onlyReview);
  return { columns, groups, review };
}

/** Adultos: colunas = lançamentos do ano; blocos = seções (escotistas), áreas das Ações, outros. */
export function adultGrid(input: {
  year: number;
  today: string;
  sessions: Session[];
  people: PersonHistory[];
  functions: AssociateFunction[];
  sections: SectionInfo[];
  areas: AreaMember[];
  marks: AdultMarkRow[];
  onlyReview: boolean;
}): { columns: GridColumn[]; groups: GridGroup[]; review: number } {
  const displayDay = (s: Session) => s.day || s.provisional_day || "";
  const sessions = [...input.sessions].sort(
    (a, b) => (displayDay(a) || "9999").localeCompare(displayDay(b) || "9999") || a.position - b.position,
  );
  const columns: GridColumn[] = sessions.map((s, i) => ({
    key: s.id,
    day: s.day,
    label: s.label,
    firstOfDay: i === 0 || sessions[i - 1].day !== s.day,
    monthStart: i === 0 || s.day.slice(5, 7) !== sessions[i - 1].day.slice(5, 7),
    past: !!s.day && s.day <= input.today,
    linked: !!s.event_id,
    locked: !s.day,
    provisionalDay: s.provisional_day ?? undefined,
    provisionalPast: !!s.provisional_day && s.provisional_day < input.today,
  }));
  const locked = new Set(columns.filter((column) => column.locked).map((column) => column.key));
  const visibleMarks = input.marks.filter((mark) => !locked.has(mark.session_id));
  const markMap = new Map(visibleMarks.map((m) => [`${m.session_id}|${m.associate_id}`, m]));
  const groups = adultGroups({
    year: input.year,
    people: input.people,
    functions: input.functions,
    sections: input.sections,
    areas: input.areas,
    marked: new Set(input.marks.map((m) => m.associate_id)),
    branchOrder: SCOUT_BRANCHES,
    lastDay: sessions.filter((s) => s.day.startsWith(`${input.year}-`)).at(-1)?.day ?? null,
  });
  const review = visibleMarks.filter((m) => m.review_status === "para_revisar").length;
  const result = groups
    .map((g): GridGroup => ({
      key: g.key,
      title: g.title,
      fill:
        g.kind === "section"
          ? branchFill(g.branch)
          : g.kind === "area" && g.color && g.color in AREA_COLOR_FILL
            ? AREA_COLOR_FILL[g.color as AreaColor]
            : ROLE_COLORS.dirigente,
      rows: g.rows
        .map((person) => ({
          key: `${g.key}:${person.id}`,
          associateId: person.id,
          name: shortName(person),
          fullName: upperCaseName(person.name),
          percent: null,
          cells: sessions.map((s) => {
            const m = markMap.get(`${s.id}|${person.id}`);
            return {
              mark: m?.mark ?? null,
              note: m?.note,
              derived: !m && !activeOn(person, s.day),
              off: false,
              review: m?.review_status === "para_revisar",
            };
          }),
        }))
        .filter((row) => !input.onlyReview || row.cells.some((c) => c.review)),
    }))
    .filter((g) => g.rows.length > 0);
  return { columns, groups: result, review };
}

/** Previsão de presença: a grade dos adultos só com quem tem seção ou área (sem "Outros adultos"). */
export function forecastGrid(
  data: Pick<Parameters<typeof adultGrid>[0], "people" | "functions" | "sections" | "areas"> & {
    sessions: (Omit<Session, "day"> & { day: string | null })[];
    responses: AdultMarkRow[];
  },
  year: number,
  today: string,
) {
  const { columns, groups } = adultGrid({
    ...data,
    year,
    today,
    sessions: data.sessions.map((session) => ({ ...session, day: session.day ?? "" })),
    marks: data.responses,
    onlyReview: false,
  });
  return { columns, groups: groups.filter((group) => group.key !== "outros") };
}

export type ForecastTally = { going: number; notGoing: number; unanswered: number };

/** Respostas de uma atividade na previsão, cada pessoa contada uma vez (pode estar em mais de uma área). */
export function forecastTally(grid: { columns: GridColumn[]; groups: GridGroup[] }, sessionId: string): ForecastTally {
  const tally: ForecastTally = { going: 0, notGoing: 0, unanswered: 0 };
  const index = grid.columns.findIndex((column) => column.key === sessionId);
  const cells = new Map(grid.groups.flatMap((g) => g.rows.map((row) => [row.associateId, row.cells[index]] as const)));
  for (const cell of cells.values()) {
    if (!cell || cell.derived) continue;
    if (cell.mark === "sim") tally.going++;
    else if (cell.mark === "nao") tally.notGoing++;
    else if (cell.mark === null) tally.unanswered++;
  }
  return tally;
}

/** Cookie (por aparelho) com as seções recolhidas na grade dos jovens: ids separados por vírgula. */
export const COLLAPSED_SECTIONS_COOKIE = "assoc_freq_recolhidas";
export const collapsedSectionsOf = (value: string | undefined) => (value ?? "").split(",").filter(Boolean);

/**
 * Alerta de faltas de cada jovem a partir das marcas (`markOf(linha, coluna)`): junta as seções da pessoa (OK de
 * qualquer uma vence a F do mesmo sábado), ignora sábados sem atividade e conta até o último sábado passado. O
 * servidor usa para o filtro "com alerta de faltas"; a grade, a cada marca digitada.
 */
export function absenceCounts(
  columns: GridColumn[],
  rows: GridRow[],
  markOf: (r: number, c: number) => AnyMark | null = (r, c) => rows[r].cells[c].mark,
): Map<string, AbsenceCount> {
  const today = columns.filter((col) => col.past).at(-1)?.day ?? "";
  const days = columns.map((col) => col.day);
  const byPerson = new Map<string, { through: string; byDay: Map<number, "ok" | "f"> }>();
  rows.forEach((row, r) => {
    if (row.ackThrough === undefined) return;
    let person = byPerson.get(row.associateId);
    if (!person) byPerson.set(row.associateId, (person = { through: row.ackThrough, byDay: new Map() }));
    row.cells.forEach((cell, c) => {
      const mark = markOf(r, c);
      if (cell.off || (mark !== "ok" && mark !== "f")) return;
      if (mark === "ok" || !person.byDay.has(c)) person.byDay.set(c, mark);
    });
  });
  const map = new Map<string, AbsenceCount>();
  for (const [id, person] of byPerson) {
    const count = countAbsences(days, person.byDay, person.through, today);
    if (count) map.set(id, count);
  }
  return map;
}
