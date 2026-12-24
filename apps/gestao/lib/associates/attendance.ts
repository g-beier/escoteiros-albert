// Frequência (071): regras puras das grades de jovens e de adultos, compartilhadas pela tela e pelos PDFs.
//
// Jovens: uma coluna por sábado do ano, as seções empilhadas. A marca é do associado na seção em que foi dada
// (associado + seção + sábado): em transição o jovem aparece nas duas seções e pode ter marca nas duas; depois da
// passagem, a linha na seção nova mostra os sábados anteriores com as marcas da seção de origem (borda na cor do
// ramo), editáveis. "–" = não conta falta, mas não estava (antes da entrada, depois da saída, fora da seção):
// derivado quando não há marca, ou digitado.
//
// Adultos: colunas = lançamentos do Editor (data + rótulo), linhas = escotistas por seção, depois os demais adultos
// pela primeira área das Ações de que fazem parte; dentro da área, pela próxima área de cada um (ordem das Ações). Percentual = SIM / (SIM + NÃO) no ano.

import { shortPersonName } from "@geas/ui/lib/text";
import { isFunctionActive, type AssociateFunction } from "@/lib/associates/controls";
import { nextBranch, type ScoutBranch } from "@/lib/associates/model";

export const YOUTH_MARKS = ["ok", "f", "fj", "averiguar", "na"] as const;
export type YouthMark = (typeof YOUTH_MARKS)[number];
export const ADULT_MARKS = ["sim", "nao", "na"] as const;
export type AdultMark = (typeof ADULT_MARKS)[number];
export type AnyMark = YouthMark | AdultMark;

export const isYouthMark = (value: unknown): value is YouthMark =>
  typeof value === "string" && (YOUTH_MARKS as readonly string[]).includes(value);
export const isAdultMark = (value: unknown): value is AdultMark =>
  typeof value === "string" && (ADULT_MARKS as readonly string[]).includes(value);

/** Texto da célula (como nas planilhas). */
export const MARK_TEXT: Record<AnyMark, string> = {
  ok: "OK",
  f: "F",
  fj: "FJ",
  averiguar: "?",
  na: "–",
  sim: "SIM",
  nao: "NÃO",
};

/** Nome da marca (legenda, menus, leitores de tela). */
export const MARK_LABELS: Record<AnyMark, string> = {
  ok: "Presente",
  f: "Falta",
  fj: "Falta justificada",
  averiguar: "Averiguar",
  na: "Não estava (não conta falta)",
  sim: "Presente",
  nao: "Ausente",
};

/** Tecla → marca. Letras sem acento, minúsculas ou maiúsculas. */
export const YOUTH_KEYS: Record<string, YouthMark> = { o: "ok", p: "ok", f: "f", j: "fj", "?": "averiguar", "-": "na" };
export const ADULT_KEYS: Record<string, AdultMark> = { s: "sim", n: "nao", "-": "na" };

// Datas -------------------------------------------------------------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Sábados do ano, em `AAAA-MM-DD`. */
/** Chamada do registro rápido (/rapido/frequencia): um sábado, uma seção; também é o que a fila sem sinal guarda. */
export type RollCall = {
  sectionId: string;
  day: string;
  /** Cada jovem: a marca que a chamada grava e a que a tela mostrava (`base`, null = sem marca). */
  cells: { associateId: string; want: RollCallMark; base: YouthMark | null }[];
};

/** Marcas que a chamada grava: OK e F pelas caixas; FJ e – ("não estava") também pelo arrastar ou pelos botões. */
export const ROLL_CALL_MARKS = ["ok", "f", "fj", "na"] as const satisfies readonly YouthMark[];
export type RollCallMark = (typeof ROLL_CALL_MARKS)[number];
export const isRollCallMark = (value: unknown): value is RollCallMark =>
  typeof value === "string" && (ROLL_CALL_MARKS as readonly string[]).includes(value);

/** Período de atividades dos jovens no ano: primeiro e último sábado mostrados na grade. */
export type AttendancePeriod = { startsOn: string; endsOn: string };

/** Sábados do ano dentro do período (sem período, todos). */
export function periodSaturdays(year: number, period: AttendancePeriod | null): string[] {
  const all = saturdaysOf(year);
  return period ? all.filter((day) => day >= period.startsOn && day <= period.endsOn) : all;
}

export function saturdaysOf(year: number): string[] {
  const days: string[] = [];
  const d = new Date(Date.UTC(year, 0, 1));
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  while (d.getUTCFullYear() === year) {
    days.push(isoDate(d));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return days;
}

/** Primeiro ano da frequência no Gestão: anos anteriores ficaram nas planilhas e não aparecem nas telas. */
export const ATTENDANCE_FIRST_YEAR = 2026;

/** Ano da frequência em `?ano=` (de 2026 a 2100), senão o ano de hoje. */
export function attendanceYearOf(value: string | null | undefined, today: string) {
  const year = Number(value);
  return Number.isInteger(year) && year >= ATTENDANCE_FIRST_YEAR && year <= 2100
    ? year
    : Math.max(ATTENDANCE_FIRST_YEAR, Number(today.slice(0, 4)));
}

/** Anos que as telas oferecem: de 2026 até o ano que vem (e o escolhido, se for além), em ordem. */
export function attendanceYears(today: string, extra: number[] = []): number[] {
  const last = Math.max(ATTENDANCE_FIRST_YEAR, Number(today.slice(0, 4)) + 1);
  const years = new Set<number>();
  for (let year = ATTENDANCE_FIRST_YEAR; year <= last; year++) years.add(year);
  for (const year of extra) if (year >= ATTENDANCE_FIRST_YEAR) years.add(year);
  return [...years].sort((a, b) => a - b);
}

export const isSaturday = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay() === 6;

export const MONTH_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const MONTH_LONG = [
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
const WEEKDAY_SHORT = ["dom.", "seg.", "ter.", "qua.", "qui.", "sex.", "sáb."];

export const monthOf = (iso: string) => Number(iso.slice(5, 7)) - 1;
export const dayOf = (iso: string) => Number(iso.slice(8, 10));

/** "sáb. 23 abr. 2026" (barra da célula). */
export function longDay(iso: string) {
  const weekday = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return `${WEEKDAY_SHORT[weekday]} ${dayOf(iso)} ${MONTH_SHORT[monthOf(iso)]}. ${iso.slice(0, 4)}`;
}

// Histórico do associado ------------------------------------------------------------------------------------------

export type PersonHistory = {
  id: string;
  name: string;
  nickname: string | null;
  branch: ScoutBranch;
  active: boolean;
  section_id: string | null;
  joined_on: string | null;
  left_on: string | null;
  transition_started_on: string | null;
  /** Passagens, em qualquer ordem. */
  moves: { move_date: string; from_section_id: string | null; to_section_id: string | null; to_branch: ScoutBranch }[];
  /** Entradas e saídas, em qualquer ordem. */
  movements: { movement_date: string; kind: "entrada" | "saida" }[];
};

/** No grupo na data: a última entrada/saída até a data decide; sem registros, entrada e saída do cadastro. */
export function activeOn(person: PersonHistory, day: string): boolean {
  const past = person.movements
    .filter((m) => m.movement_date <= day)
    .sort((a, b) => a.movement_date.localeCompare(b.movement_date));
  if (person.movements.length) {
    const last = past.at(-1);
    return last ? last.kind === "entrada" : false;
  }
  if (person.joined_on && day < person.joined_on) return false;
  if (person.left_on && day >= person.left_on) return false;
  return person.active || Boolean(person.left_on);
}

const sortedMoves = (person: PersonHistory) => [...person.moves].sort((a, b) => a.move_date.localeCompare(b.move_date));

/** Seção na data, pelas passagens (antes da primeira: a de origem dela; sem passagens: a atual). */
export function sectionOn(person: PersonHistory, day: string): string | null {
  const moves = sortedMoves(person);
  if (!moves.length) return person.section_id;
  let section = moves[0].from_section_id;
  for (const move of moves) if (move.move_date <= day) section = move.to_section_id;
  return section;
}

/** Ramo na data (antes da primeira passagem, o de origem dela). */
export function wasYouthOn(person: PersonHistory, day: string): boolean {
  const moves = sortedMoves(person);
  if (!moves.length) return person.branch !== "adulto";
  const after = moves.filter((m) => m.move_date <= day).at(-1);
  return after ? after.to_branch !== "adulto" : true;
}

// Grade dos jovens --------------------------------------------------------------------------------------------------

export type SectionInfo = { id: string; name: string; branch: ScoutBranch; active: boolean };

export type YouthMarkRow = {
  associate_id: string;
  section_id: string;
  day: string;
  mark: YouthMark;
  review_status: string;
};

/** Célula da grade: a marca que mostra e onde ela é gravada. */
export type GridCell = {
  /** Seção em que a marca é gravada (a da linha, ou a de origem, no histórico trazido pela passagem). */
  sectionId: string;
  mark: YouthMark | null;
  /** Sem marca e fora do período (não estava no grupo ou na seção): mostra "–", como a marca digitada. */
  derived: boolean;
  /** Sábado sem atividade na seção da célula. */
  off: boolean;
  review: boolean;
  /** Histórico de outra seção (passagem): ramo de origem, para a borda colorida. */
  fromBranch: ScoutBranch | null;
};

export type YouthRow = {
  person: PersonHistory;
  /** Na seção só pela transição (ainda é da seção anterior). */
  transition: boolean;
  cells: GridCell[];
};

export type YouthBlock = { section: SectionInfo; rows: YouthRow[]; off: boolean[] };

const markKey = (associate: string, section: string, day: string) => `${associate}|${section}|${day}`;

/** Seções empilhadas na ordem dos ramos e, dentro do ramo, pelo nome. Inativas só com alguém no ano. */
export function youthBlocks(input: {
  year: number;
  days: string[];
  sections: SectionInfo[];
  people: PersonHistory[];
  marks: YouthMarkRow[];
  offDays: { section_id: string; day: string }[];
  branchOrder: readonly ScoutBranch[];
}): YouthBlock[] {
  const { days, sections, people, marks } = input;
  const markMap = new Map(marks.map((m) => [markKey(m.associate_id, m.section_id, m.day), m]));
  const off = new Set(input.offDays.map((o) => `${o.section_id}|${o.day}`));
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const marksBySection = new Map<string, Set<string>>();
  for (const m of marks) {
    if (!marksBySection.has(m.section_id)) marksBySection.set(m.section_id, new Set());
    marksBySection.get(m.section_id)!.add(m.associate_id);
  }

  const youthSections = sections
    .filter((s) => s.branch !== "adulto")
    .sort(
      (a, b) =>
        input.branchOrder.indexOf(a.branch) - input.branchOrder.indexOf(b.branch) || a.name.localeCompare(b.name, "pt"),
    );

  const blocks: YouthBlock[] = [];
  for (const section of youthSections) {
    const rows: YouthRow[] = [];
    for (const person of people) {
      // dias em que estava na seção, no grupo e como jovem
      const inSection = days.map(
        (day) => sectionOn(person, day) === section.id && activeOn(person, day) && wasYouthOn(person, day),
      );
      const transitionFrom =
        person.transition_started_on && person.active && person.branch !== "adulto"
          ? nextBranch(person.branch) === section.branch && person.section_id !== section.id
            ? person.transition_started_on
            : null
          : null;
      const hasMarks = marksBySection.get(section.id)?.has(person.id) ?? false;
      if (!inSection.some(Boolean) && !transitionFrom && !hasMarks) continue;

      const firstIn = inSection.indexOf(true);
      const cells = days.map((day, i): GridCell => {
        const own = markMap.get(markKey(person.id, section.id, day));
        const inTransition = transitionFrom !== null && day >= transitionFrom && activeOn(person, day);
        if (own || inSection[i] || inTransition)
          return cell(section.id, own, !own && !inSection[i] && !inTransition, off.has(`${section.id}|${day}`), null);
        // antes de chegar à seção: o histórico da seção de origem, editável nela
        const origin = sectionOn(person, day);
        const originSection = origin ? sectionById.get(origin) : undefined;
        if ((firstIn < 0 || i < firstIn) && originSection && origin !== section.id && activeOn(person, day)) {
          const mark = markMap.get(markKey(person.id, origin!, day));
          return cell(origin!, mark, false, off.has(`${origin}|${day}`), originSection.branch);
        }
        return cell(section.id, undefined, true, off.has(`${section.id}|${day}`), null);
      });
      rows.push({ person, transition: Boolean(transitionFrom) && person.section_id !== section.id, cells });
    }
    if (!rows.length && !section.active) continue;
    rows.sort((a, b) => a.person.name.localeCompare(b.person.name, "pt"));
    blocks.push({ section, rows, off: days.map((day) => off.has(`${section.id}|${day}`)) });
  }
  return blocks;
}

function cell(
  sectionId: string,
  mark: YouthMarkRow | undefined,
  derived: boolean,
  off: boolean,
  fromBranch: ScoutBranch | null,
): GridCell {
  return {
    sectionId,
    mark: mark?.mark ?? null,
    derived,
    off,
    review: mark?.review_status === "para_revisar",
    fromBranch,
  };
}

// Grade dos adultos -------------------------------------------------------------------------------------------------

export type Session = {
  id: string;
  day: string;
  label: string | null;
  position: number;
  event_id?: string | null;
  provisional_day?: string | null;
};
export type AdultMarkRow = {
  session_id: string;
  associate_id: string;
  mark: AdultMark;
  note?: string | null;
  review_status: string;
};
export type AreaMember = {
  area_id: string;
  name: string;
  short: string;
  position: number;
  color: string | null;
  /** null nas áreas com membros automáticos: membros = quem tem função `members_from` no ano. */
  associate_id: string | null;
  members_from?: string | null;
  /** Área de uma seção: só dá a posição da seção e a ordem dos escotistas (quem é dela vem das funções). */
  section_id?: string | null;
  /** Ordem escolhida no Ações: das áreas de seção e automáticas (lista de pessoas)… */
  member_order?: string[] | null;
  /** …e das áreas com lista própria (posição desta pessoa). */
  member_position?: number | null;
};

export type AdultGroup =
  | { kind: "section"; key: string; title: string; branch: ScoutBranch; rows: PersonHistory[] }
  | { kind: "area"; key: string; title: string; color: string | null; rows: PersonHistory[] }
  | { kind: "others"; key: string; title: string; rows: PersonHistory[] };

/**
 * Função que vale para a faixa do ano: a que vai até a última data com frequência (`before`, exclusivo: a que termina
 * nela ainda vale; a que começa nela já está fora, em `fns`); com duas ao mesmo tempo, a de escotista (com seção), depois
 * a que começou por último. Se nenhuma chega até lá (saiu no meio do ano), a que terminou por último.
 */
export function currentFunction(
  fns: AssociateFunction[],
  before: string,
  hasSection: (fn: AssociateFunction) => boolean,
): AssociateFunction | undefined {
  const atEnd = fns.filter((f) => !f.ended_on || f.ended_on >= before);
  const scouterFirst = (f: AssociateFunction) => (f.kind === "escotista" && hasSection(f) ? 0 : 1);
  if (atEnd.length)
    return [...atEnd].sort(
      (a, b) => scouterFirst(a) - scouterFirst(b) || (b.started_on ?? "").localeCompare(a.started_on ?? ""),
    )[0];
  return [...fns].sort(
    (a, b) =>
      (b.ended_on ?? "").localeCompare(a.ended_on ?? "") ||
      scouterFirst(a) - scouterFirst(b) ||
      (b.started_on ?? "").localeCompare(a.started_on ?? ""),
  )[0];
}

/**
 * Grupos dos adultos no ano: escotista (a função que vale no fim do ano, `currentFunction`) → a seção dela;
 * senão a primeira área das Ações (ordem das áreas) de que é membro; senão "Outros adultos" quando tem função de
 * dirigente no ano ou alguma marca. Um adulto aparece uma vez só. Grupos e pessoas seguem a ordem das áreas do Ações
 * (Configurações › Áreas); quem não tem posição escolhida vem depois, pela próxima área e pelo nome.
 */
export function adultGroups(input: {
  year: number;
  people: PersonHistory[];
  functions: AssociateFunction[];
  sections: SectionInfo[];
  areas: AreaMember[];
  marked: Set<string>;
  branchOrder: readonly ScoutBranch[];
  /**
   * Última data com frequência no ano (o último lançamento). As funções valem até ela, mas não as que começam nela
   * ou depois: a troca de seção em 12/12 aparece só no ano seguinte. Sem lançamentos, o ano inteiro.
   */
  lastDay?: string | null;
}): AdultGroup[] {
  const start = `${input.year}-01-01`;
  const before = input.lastDay ?? `${input.year + 1}-01-01`;
  const inYear = (fn: AssociateFunction) => (!fn.started_on || fn.started_on < before) && isFunctionActive(fn, start);
  const sectionById = new Map(input.sections.map((s) => [s.id, s]));
  const fnsOf = new Map<string, AssociateFunction[]>();
  for (const fn of input.functions) if (inYear(fn)) push(fnsOf, fn.associate_id, fn);
  // áreas com membros automáticos (Diretoria, Escotistas): quem tem função do tipo no ano, não só hoje
  const members = input.areas.flatMap((area) =>
    area.section_id
      ? []
      : area.associate_id
        ? [area]
        : input.people
            .filter((p) => (fnsOf.get(p.id) ?? []).some((f) => f.kind === area.members_from))
            .map((p) => ({ ...area, associate_id: p.id })),
  );
  const areaOf = new Map<string, AreaMember>();
  // ordem das áreas das Ações (posição, depois nome) e as áreas de cada pessoa nessa ordem
  const areaRank = new Map<string, number>();
  const areasOf = new Map<string, string[]>();
  for (const member of [...members].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "pt"))) {
    if (!areaRank.has(member.area_id)) areaRank.set(member.area_id, areaRank.size);
    if (!areaOf.has(member.associate_id!)) areaOf.set(member.associate_id!, member);
    push(areasOf, member.associate_id!, member.area_id);
  }

  const sectionRows = new Map<string, PersonHistory[]>();
  const areaRows = new Map<string, PersonHistory[]>();
  const others: PersonHistory[] = [];
  for (const person of input.people) {
    const activeInYear = person.active || (person.left_on !== null && person.left_on >= start);
    const fns = fnsOf.get(person.id) ?? [];
    const current = currentFunction(fns, before, (f) => !!f.section_id && sectionById.has(f.section_id));
    const scouter =
      current?.kind === "escotista" && current.section_id && sectionById.has(current.section_id) ? current : null;
    const marked = input.marked.has(person.id);
    if (scouter && (activeInYear || marked)) {
      push(sectionRows, scouter.section_id!, person);
      continue;
    }
    if (person.branch !== "adulto" && !marked) continue;
    const area = areaOf.get(person.id);
    if (area && (activeInYear || marked)) push(areaRows, area.area_id, person);
    else if ((activeInYear && fns.some((f) => f.kind === "dirigente")) || marked) others.push(person);
  }

  const byName = (a: PersonHistory, b: PersonHistory) => shortName(a).localeCompare(shortName(b), "pt");
  // posição escolhida de cada pessoa na área: a lista (seção, automática) ou a posição dela (lista própria)
  const place = new Map<string, number>();
  for (const area of input.areas) {
    area.member_order?.forEach((id, i) => place.set(`${area.area_id}|${id}`, i));
    if (area.associate_id && area.member_position != null)
      place.set(`${area.area_id}|${area.associate_id}`, area.member_position);
  }
  // sem posição (ou empate), pela próxima área da pessoa na ordem das Ações (Presidência, DME, DA…); sem outra
  // área, por último; empate pelo nome
  const nextArea = (person: PersonHistory, band: string) =>
    (areasOf.get(person.id) ?? []).filter((id) => id !== band).map((id) => areaRank.get(id)!)[0] ?? Infinity;
  const compare = (a: number, b: number) => (a === b ? 0 : a - b);
  const inArea = (area: string) => (a: PersonHistory, b: PersonHistory) =>
    compare(place.get(`${area}|${a.id}`) ?? Infinity, place.get(`${area}|${b.id}`) ?? Infinity) ||
    compare(nextArea(a, area), nextArea(b, area)) ||
    byName(a, b);

  const areas = [...new Map(input.areas.map((a) => [a.area_id, a])).values()].sort(
    (a, b) => a.position - b.position || a.name.localeCompare(b.name, "pt"),
  );
  const groups: AdultGroup[] = [];
  const addSection = (s: SectionInfo, rows: PersonHistory[]) =>
    groups.push({ kind: "section", key: `s:${s.id}`, title: s.name, branch: s.branch, rows });
  // seção sem área no Ações: antes das outras, pelo ramo e pelo nome
  const withArea = new Set(areas.map((a) => a.section_id));
  const loose = [...sectionRows.keys()]
    .filter((id) => !withArea.has(id))
    .map((id) => sectionById.get(id)!)
    .sort(
      (a, b) =>
        input.branchOrder.indexOf(a.branch) - input.branchOrder.indexOf(b.branch) || a.name.localeCompare(b.name, "pt"),
    );
  for (const s of loose) addSection(s, sectionRows.get(s.id)!.sort(byName));
  for (const a of areas) {
    const rows = (a.section_id ? sectionRows.get(a.section_id) : areaRows.get(a.area_id))?.sort(inArea(a.area_id));
    if (!rows) continue;
    if (a.section_id) addSection(sectionById.get(a.section_id)!, rows);
    else groups.push({ kind: "area", key: `a:${a.area_id}`, title: a.short, color: a.color, rows });
  }
  if (others.length) groups.push({ kind: "others", key: "outros", title: "Outros adultos", rows: others.sort(byName) });
  return groups;
}

const push = <T>(map: Map<string, T[]>, key: string, value: T) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key)!.push(value);
};

/** Apelido, senão o primeiro nome (como nas Ações). */
export const shortName = (person: Pick<PersonHistory, "name" | "nickname">) =>
  shortPersonName(person.name, person.nickname);

/** SIM / (SIM + NÃO), arredondado; null sem nenhum dos dois. */
export function presencePercent(marks: (AnyMark | null | undefined)[]): number | null {
  let yes = 0;
  let no = 0;
  for (const mark of marks) {
    if (mark === "sim" || mark === "ok") yes++;
    else if (mark === "nao" || mark === "f") no++;
  }
  return yes + no ? Math.round((yes / (yes + no)) * 100) : null;
}

/**
 * Totalizadores de uma pessoa (ou de um lançamento): `activities` = atividades com chamada (OK, F, FJ, ? / SIM, NÃO);
 * `present` = OK / SIM; `counted` = presenças + faltas (F / NÃO), a base do percentual (FJ, ? e – não entram, como
 * em `presencePercent`).
 */
export type AttendanceTotals = { activities: number; present: number; counted: number; percent: number | null };

const HELD: ReadonlySet<AnyMark> = new Set(["ok", "f", "fj", "averiguar", "sim", "nao"]);

export function attendanceTotals(marks: (AnyMark | null | undefined)[]): AttendanceTotals {
  let activities = 0;
  let present = 0;
  let counted = 0;
  for (const mark of marks) {
    if (!mark || !HELD.has(mark)) continue;
    activities++;
    if (mark === "ok" || mark === "sim") present++;
    if (mark === "ok" || mark === "sim" || mark === "f" || mark === "nao") counted++;
  }
  return { activities, present, counted, percent: counted ? Math.round((present / counted) * 100) : null };
}

/**
 * Totalizadores de um bloco (seção): `activities` = datas em que alguém do bloco tem chamada (fora os dias "sem
 * atividade", que também ficam fora das somas); presenças e base somadas de todos; percentual sobre a soma.
 */
export function blockTotals(rows: { marks: (AnyMark | null | undefined)[]; off?: boolean[] }[]): AttendanceTotals {
  const held = new Set<number>();
  let present = 0;
  let counted = 0;
  for (const row of rows) {
    row.marks.forEach((mark, c) => {
      if (mark && HELD.has(mark) && !row.off?.[c]) held.add(c);
    });
    const totals = attendanceTotals(row.marks.filter((_, c) => !row.off?.[c]));
    present += totals.present;
    counted += totals.counted;
  }
  return { activities: held.size, present, counted, percent: counted ? Math.round((present / counted) * 100) : null };
}

/** Sessões em ordem: dia, depois a posição no dia. */
export const sortSessions = (sessions: Session[]) =>
  [...sessions].sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position);
