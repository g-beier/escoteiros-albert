// Plano de formação de adultos (Doc 19): regras puras, compartilhadas pelas telas, pelo PDF e pelo Início. Situação,
// necessidades e APF são o retrato atual; cursos (eventos de Ações) e ações individuais têm ano.

import { MONTHS } from "@/lib/finance/export/period";
import { formatCents } from "@/lib/format";
import { optionsLabel } from "@/lib/tasks/dates";
import { ALL_SCOUT_BRANCHES, branchLabels, SCOUT_BRANCHES, type ScoutBranch } from "./model";

// Linhas e níveis -----------------------------------------------------------------------------------------------------

export const TRAINING_LINES = ["escotista", "dirigente", "formador", "programa"] as const;
export type TrainingLineKind = (typeof TRAINING_LINES)[number];
export const LINE_LABELS: Record<TrainingLineKind, string> = {
  escotista: "Escotista",
  dirigente: "Dirigente",
  formador: "Formador de adultos",
  programa: "Programa educativo",
};
const BRANCH_SHORT: Record<ScoutBranch, string> = {
  filhote: "FIL",
  lobinho: "LOB",
  escoteiro: "ESC",
  senior: "SÊN",
  pioneiro: "PIO",
  adulto: "",
};
export type LineRef = { line: TrainingLineKind; branch: ScoutBranch | null };
/** Situação numa linha/ramo: `completed` = nível concluído, `course` = curso feito acima dele (0 = nenhum). */
export type TrainingLine = LineRef & { completed: number; course: number };

export const isTrainingLine = (value: string): value is TrainingLineKind =>
  (TRAINING_LINES as readonly string[]).includes(value);

export const maxLevel = (line: TrainingLineKind) => (line === "programa" ? 2 : 3);

/** "PRE", "INT", "AVA"; formador "ECF", "CNGA-1", "CNGA-2"; programa "CNGPE-2". */
export function levelShort(line: TrainingLineKind, level: number): string {
  if (line === "formador") return ["", "ECF", "CNGA-1", "CNGA-2"][level] ?? "";
  if (line === "programa") return ["", "CNGPE-1", "CNGPE-2"][level] ?? "";
  return ["", "PRE", "INT", "AVA"][level] ?? "";
}
const levelName = (line: TrainingLineKind, level: number) =>
  line === "formador" || line === "programa"
    ? levelShort(line, level)
    : (["", "Preliminar", "Intermediário", "Avançado"][level] ?? "");

export const lineLabel = (ref: LineRef) =>
  ref.branch ? `${LINE_LABELS[ref.line]} · ${branchLabels[ref.branch]}` : LINE_LABELS[ref.line];

/** Chave para selects e comparação: "escotista:lobinho", "dirigente". */
export const lineKey = (ref: LineRef) => (ref.branch ? `${ref.line}:${ref.branch}` : ref.line);
export function parseLineKey(value: string): LineRef | null {
  const [line = "", branch = ""] = value.split(":");
  if (!isTrainingLine(line)) return null;
  if (!branch) return { line, branch: null };
  if (line !== "escotista" || branch === "adulto" || !(ALL_SCOUT_BRANCHES as readonly string[]).includes(branch))
    return null;
  return { line, branch: branch as ScoutBranch };
}

/** Lugar na ordem das listas: escotista pelos ramos, dirigente, formador, programa; o que não tem linha, no fim. */
const refOrder = ({ line, branch }: { line: TrainingLineKind | null; branch: ScoutBranch | null }) =>
  line ? TRAINING_LINES.indexOf(line) * 10 + (branch ? ALL_SCOUT_BRANCHES.indexOf(branch) : 0) : 100;
const needOrder = (need: Pick<TrainingNeed, "line" | "branch" | "level">) =>
  need.level && !need.line ? -1 : refOrder(need);
export const sortLines = <T extends LineRef>(lines: T[]): T[] => [...lines].sort((a, b) => refOrder(a) - refOrder(b));
/** Preliminar primeiro; depois pela linha/ramo e, nela, pelo nível; os cursos em texto no fim, na ordem em que foram escritos. */
export const sortNeeds = <T extends Pick<TrainingNeed, "line" | "branch" | "level">>(needs: T[]): T[] =>
  [...needs].sort((a, b) => needOrder(a) - needOrder(b) || (a.level ?? 0) - (b.level ?? 0));

/** Linhas/ramos possíveis na situação de um adulto (escotista sempre com ramo). */
export const LINE_CHOICES: LineRef[] = [
  ...SCOUT_BRANCHES.filter((b) => b !== "adulto").map((branch): LineRef => ({ line: "escotista", branch })),
  { line: "dirigente", branch: null },
  { line: "formador", branch: null },
  { line: "programa", branch: null },
];

/** "nível PRE - curso INT", "curso PRE", "nível AVA" ou "-----", como na planilha. */
export function situationLabel({
  line,
  completed,
  course,
}: Pick<TrainingLine, "line" | "completed" | "course">): string {
  const ecf = line === "formador" && (completed === 1 || (completed === 0 && course === 1));
  // o ECF é um encontro, sem curso e nível separados
  if (ecf) return course > 1 ? `ECF - curso ${levelShort(line, course)}` : "ECF";
  const parts = [
    completed > 0 ? `nível ${levelShort(line, completed)}` : "",
    course > 0 ? `curso ${levelShort(line, course)}` : "",
  ].filter(Boolean);
  return parts.join(" - ") || "-----";
}

/** Sigla do ramo ou da linha: "LOB", "DIR"; "" em formador e programa, em que o nível já a diz. */
export const refShort = (ref: LineRef) =>
  ref.branch ? BRANCH_SHORT[ref.branch] : ref.line === "dirigente" ? "DIR" : "";
/** No topo da linha, ou com qualquer nível de formador ou de programa: em negrito na lista, como na planilha. */
export const isSenior = (line: TrainingLine) =>
  line.completed > 0 && (line.completed === 3 || line.line === "formador" || line.line === "programa");

export type TrainingStep = {
  /** "completed.course" da situação em que a pessoa fica ao parar aqui. */
  value: string;
  name: string;
  label: string;
  detail?: string;
  major: boolean;
  done: boolean;
};
/**
 * A trilha de uma linha/ramo: início, curso e nível de cada etapa, na ordem (o ECF é uma parada só). Curso feito com o
 * nível anterior por concluir deixa esse nível em aberto no meio do caminho.
 */
export function trackSteps(line: TrainingLine): TrainingStep[] {
  const steps: TrainingStep[] = [
    { value: "0.0", name: "Início, nenhum curso feito", label: "início", major: false, done: true },
  ];
  for (let level = 1; level <= maxLevel(line.line); level++) {
    const short = levelShort(line.line, level);
    const name = levelName(line.line, level);
    const done = line.completed >= level;
    if (line.line === "formador" && level === 1) {
      steps.push({ value: "1.0", name, label: short, major: true, done: done || line.course === 1 });
      continue;
    }
    steps.push(
      {
        value: `${level - 1}.${level}`,
        name: `curso ${name}`,
        label: "curso",
        detail: short,
        major: false,
        done: done || line.course >= level,
      },
      { value: `${level}.0`, name: `nível ${name}`, label: "nível", detail: short, major: true, done },
    );
  }
  return steps;
}
/** A parada em que a pessoa está: a do curso feito acima do nível concluído, senão a do nível. */
export const trackValue = ({ line, completed, course }: TrainingLine) =>
  line === "formador" && course === 1 ? "1.0" : course > completed ? `${course - 1}.${course}` : `${completed}.0`;

// Necessidades --------------------------------------------------------------------------------------------------------

/** Um nível a concluir: numa linha/ramo, ou o Preliminar, que é um só para todas (`line` null). */
export type LevelTarget = (LineRef | { line: null; branch: null }) & { level: number };
/** Um `LevelTarget` ou um curso em texto ("EAD APF"). */
export type TrainingNeed = {
  id: string;
  line: TrainingLineKind | null;
  branch: ScoutBranch | null;
  level: number | null;
  title: string | null;
  done: boolean;
  doneOn: string | null;
};

/** "PRE", "INT LOB", "AVA DIR", "CNGA-1" ou o texto do curso. */
export function needLabel(need: Pick<TrainingNeed, "line" | "branch" | "level" | "title">): string {
  if (need.title) return need.title;
  if (!need.level) return "";
  if (!need.line) return levelShort("escotista", need.level);
  return [levelShort(need.line, need.level), refShort({ line: need.line, branch: need.branch })]
    .filter(Boolean)
    .join(" ");
}
/** Por extenso: "Intermediário · Escotista · Lobinho", "Preliminar". */
export const levelChoiceLabel = (target: LevelTarget) =>
  target.line ? `${levelName(target.line, target.level)} · ${lineLabel(target)}` : levelName("escotista", target.level);

const levelNeedKey = (ref: LineRef, level: number) => `n:${lineKey(ref)}:${level}`;
const PRELIMINARY = "nivel:1";
const PRELIMINARY_KEY = "n:preliminar";
/**
 * Escolha de um nível em duas partes, para a lista ficar curta: a etapa e, só em Intermediário e Avançado, a
 * linha/ramo (`needsLine`; o Preliminar é um só, e as outras já são de uma linha).
 */
export const LEVEL_STEPS: {
  value: string;
  label: string;
  detail?: string;
  line: TrainingLineKind | null;
  level: number;
  needsLine?: boolean;
}[] = [
  ...[1, 2, 3].map((level) => ({
    value: `nivel:${level}`,
    label: levelName("escotista", level),
    line: null,
    level,
    needsLine: level > 1,
  })),
  { value: "formador:1", label: "ECF", detail: "Encontro de Capacitação de Formadores", line: "formador", level: 1 },
  { value: "formador:2", label: "CNGA-1", detail: LINE_LABELS.formador, line: "formador", level: 2 },
  { value: "formador:3", label: "CNGA-2", detail: LINE_LABELS.formador, line: "formador", level: 3 },
  { value: "programa:1", label: "CNGPE-1", detail: LINE_LABELS.programa, line: "programa", level: 1 },
  { value: "programa:2", label: "CNGPE-2", detail: LINE_LABELS.programa, line: "programa", level: 2 },
];
export const stepOf = (value: string) => LEVEL_STEPS.find((s) => s.value === value) ?? null;
export const stepValue = (line: TrainingLineKind | null, level: number) =>
  `${!line || line === "escotista" || line === "dirigente" ? "nivel" : line}:${level}`;
/** Linhas/ramos que têm Preliminar, Intermediário e Avançado. */
export const LEVEL_LINE_CHOICES = LINE_CHOICES.filter((ref) => ref.line === "escotista" || ref.line === "dirigente");
/** Chave do nível escolhido; "" enquanto falta a etapa ou a linha/ramo. */
export function stepNeedKey(step: string, line: string): string {
  const found = stepOf(step);
  if (!found) return "";
  if (step === PRELIMINARY) return PRELIMINARY_KEY;
  const ref = found.line ? { line: found.line, branch: null } : parseLineKey(line);
  return ref ? levelNeedKey(ref, found.level) : "";
}
/** Linha/ramo sugerida para um nível: a única da pessoa que ainda não o concluiu; "" quando há dúvida. */
export function suggestLine(lines: Pick<TrainingLine, "line" | "branch" | "completed">[], step: string): string {
  const found = stepOf(step);
  if (!found?.needsLine) return "";
  const open = lines.filter((l) => (l.line === "escotista" || l.line === "dirigente") && l.completed < found.level);
  return open.length === 1 ? lineKey(open[0]!) : "";
}
export function parseLevelNeed(key: string): LevelTarget | null {
  if (key === PRELIMINARY_KEY) return { line: null, branch: null, level: 1 };
  const match = /^n:(.+):(\d)$/.exec(key);
  const ref = match && parseLineKey(match[1]!);
  const level = Number(match?.[2]);
  if (!ref || level < 1 || level > maxLevel(ref.line)) return null;
  // Preliminar de uma linha/ramo não existe
  return level === 1 && (ref.line === "escotista" || ref.line === "dirigente") ? null : { ...ref, level };
}

/** Coluna da necessidade no Doc 19: Preliminar, Intermediário, Avançado ou Outros. */
export const needColumn = (need: Pick<TrainingNeed, "line" | "level">): 1 | 2 | 3 | 0 =>
  need.level && (!need.line || need.line === "escotista" || need.line === "dirigente") ? (need.level as 1 | 2 | 3) : 0;

// Adultos e APF -------------------------------------------------------------------------------------------------------

export type TrainingAdult = {
  id: string;
  name: string;
  nickname: string | null;
  active: boolean;
  /** Tem função vigente de escotista ou dirigente (os demais só entram incluídos à mão). */
  acting: boolean;
  /** Já tem registro no plano. */
  registered: boolean;
  advisorId: string | null;
  notes: string | null;
  lines: TrainingLine[];
  needs: TrainingNeed[];
};

/** Referência de planejamento do GEAS (não é limite): acima dela, a distribuição deve ser revista. */
export const ADVISEES_REFERENCE = 4;

/** Quem aparece no plano: ativos com função de escotista ou dirigente, e os incluídos à mão. */
export const inPlan = (adult: TrainingAdult) => adult.active && (adult.acting || adult.registered);

export type AdvisorIssue = "sem_apf" | "apf_desligado" | "apf_sem_preliminar" | "apf_nivel" | "apf_sobrecarga";

/** Maior nível concluído na linha; em escotista, em qualquer ramo. */
const highestIn = (adult: TrainingAdult, line: TrainingLineKind) =>
  Math.max(0, ...adult.lines.filter((l) => l.line === line).map((l) => l.completed));

/**
 * O APF tem nível superior ao do assessorando em alguma linha dele; no topo da linha, atende sempre. O mesmo ramo é o
 * ideal, mas não se exige: um Avançado de escotista assessora escotistas de qualquer ramo; um de dirigente, não.
 */
export function advisorOutranks(advisor: TrainingAdult, adult: TrainingAdult): boolean {
  if (!adult.lines.length) return true;
  return adult.lines.some(({ line, completed }) => {
    const level = highestIn(advisor, line);
    return level > completed || level === maxLevel(line);
  });
}

/** Avisos sobre o APF de um adulto (nunca impedem). `all` = todos os adultos do grupo. */
export function advisorIssues(adult: TrainingAdult, all: ReadonlyMap<string, TrainingAdult>): AdvisorIssue[] {
  if (!adult.advisorId) return ["sem_apf"];
  const advisor = all.get(adult.advisorId);
  if (!advisor?.active) return ["apf_desligado"];
  if (!advisor.lines.some((l) => l.completed >= 1)) return ["apf_sem_preliminar"];
  return advisorOutranks(advisor, adult) ? [] : ["apf_nivel"];
}
export const issueLabels: Record<AdvisorIssue, string> = {
  sem_apf: "Sem APF",
  apf_desligado: "APF desligado",
  apf_sem_preliminar: "APF sem o Preliminar",
  apf_nivel: "APF sem nível superior na linha",
  apf_sobrecarga: `Mais de ${ADVISEES_REFERENCE} assessorandos`,
};

/** Sem APF que valha: nunca teve, ou o dele se desligou. */
export const lacksAdvisor = (issues: AdvisorIssue[]) => issues.includes("sem_apf") || issues.includes("apf_desligado");

export type AdvisorGroup = {
  advisor: TrainingAdult | null;
  overloaded: boolean;
  adults: { adult: TrainingAdult; issues: AdvisorIssue[] }[];
};

/** Adultos do plano agrupados por APF (em ordem alfabética); os sem APF primeiro, por serem pendência. */
export function groupByAdvisor(all: TrainingAdult[]): AdvisorGroup[] {
  const byId = new Map(all.map((a) => [a.id, a]));
  const groups = new Map<string, AdvisorGroup>();
  for (const adult of [...all].filter(inPlan).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))) {
    const advisor = (adult.advisorId && byId.get(adult.advisorId)) || null;
    const key = advisor?.id ?? "";
    if (!groups.has(key)) groups.set(key, { advisor, overloaded: false, adults: [] });
    groups.get(key)!.adults.push({ adult, issues: advisorIssues(adult, byId) });
  }
  return [...groups.values()]
    .map((g) => ({ ...g, overloaded: g.advisor !== null && g.adults.length > ADVISEES_REFERENCE }))
    .sort((a, b) => (!a.advisor ? -1 : !b.advisor ? 1 : a.advisor.name.localeCompare(b.advisor.name, "pt-BR")));
}

// Cursos e ações do ano -----------------------------------------------------------------------------------------------

export const COURSE_CATEGORIES = [
  "preliminar",
  "intermediario",
  "avancado",
  "ecf",
  "cnga1",
  "cnga2",
  "cngpe1",
  "cngpe2",
  "encontro",
  "tecnico",
  "ead",
] as const;
export type CourseCategory = (typeof COURSE_CATEGORIES)[number];
export const isCourseCategory = (value: string): value is CourseCategory =>
  (COURSE_CATEGORIES as readonly string[]).includes(value);
export const categoryLabels: Record<CourseCategory, string> = {
  preliminar: "Preliminar",
  intermediario: "Intermediário",
  avancado: "Avançado",
  ecf: "ECF",
  cnga1: "CNGA-1",
  cnga2: "CNGA-2",
  cngpe1: "CNGPE-1",
  cngpe2: "CNGPE-2",
  encontro: "Encontro de Capacitação",
  tecnico: "Técnico",
  ead: "EaD",
};
/** Só estes têm linha/ramo; o Preliminar é um só para todas. */
export const categoryHasLine = (category: string) => ["intermediario", "avancado"].includes(category);
/** O tipo de curso de um evento, como o diálogo de Ações grava. */
export type CourseRef = {
  category: CourseCategory;
  line: "escotista" | "dirigente" | null;
  branch: ScoutBranch | null;
};
export const COURSE_LINE_CHOICES: LineRef[] = [
  { line: "escotista", branch: null },
  ...LINE_CHOICES.filter((ref) => ref.line === "escotista" || ref.line === "dirigente"),
];
export const courseLabel = (course: CourseRef) =>
  course.line
    ? `${categoryLabels[course.category]} · ${lineLabel({ line: course.line, branch: course.branch })}`
    : categoryLabels[course.category];

export const PARTICIPATION_STATUSES = ["previsto", "inscrito", "realizado", "nao_realizado"] as const;
export type ParticipationStatus = (typeof PARTICIPATION_STATUSES)[number];
export const isParticipationStatus = (value: string): value is ParticipationStatus =>
  (PARTICIPATION_STATUSES as readonly string[]).includes(value);
export const statusLabels: Record<ParticipationStatus, string> = {
  previsto: "Previsto",
  inscrito: "Inscrito",
  realizado: "Realizado",
  nao_realizado: "Não realizado",
};

export type CoursePerson = {
  associateId: string;
  name: string;
  nickname: string | null;
  status: ParticipationStatus;
  reason: string | null;
  funded: boolean;
  /** Ainda está na lista de pessoas do evento. */
  listed: boolean;
};
export type TrainingCourse = CourseRef & {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string | null;
  location: string | null;
  registrationUntil: string | null;
  datePending: boolean;
  alternatives: { startsOn: string; endsOn: string | null }[];
  canceled: boolean;
  priceCents: number | null;
  people: CoursePerson[];
};

export const ACTION_KINDS = ["concluir", "curso", "averiguar", "outra"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];
export const isActionKind = (value: string): value is ActionKind => (ACTION_KINDS as readonly string[]).includes(value);
export const actionKindLabels: Record<ActionKind, string> = {
  concluir: "Concluir nível",
  curso: "Fazer curso ainda sem data",
  averiguar: "Averiguar ou decidir",
  outra: "Outra",
};
export type TrainingAction = {
  id: string;
  associateId: string;
  name: string;
  nickname: string | null;
  kind: ActionKind;
  title: string;
  line: TrainingLineKind | null;
  branch: ScoutBranch | null;
  level: number | null;
  year: number;
  month: number | null;
  status: ParticipationStatus;
  reason: string | null;
};

/** Uma linha da previsão: uma pessoa num curso, ou uma ação individual. */
export type ForecastRow = {
  key: string;
  associateId: string;
  name: string;
  /** Mês 1–12; null = sem mês definido no ano. */
  month: number | null;
  /** Para ordenar no mês: a data do curso; as ações sem data vêm antes. */
  sort: string;
  status: ParticipationStatus;
  reason: string | null;
  late: boolean;
} & ({ type: "curso"; course: TrainingCourse; person: CoursePerson } | { type: "acao"; action: TrainingAction });

const isOpen = (status: ParticipationStatus) => status === "previsto" || status === "inscrito";
const lastDay = (course: TrainingCourse) => course.endsOn ?? course.startsOn;

/** Curso terminado com alguém ainda previsto ou inscrito: falta dizer se aconteceu. */
export const toConfirm = (course: TrainingCourse, person: CoursePerson, today: string) =>
  !course.canceled && isOpen(person.status) && lastDay(course) < today;
/** Ação prevista cujo mês (ou ano, sem mês) já passou. */
export function actionLate(action: TrainingAction, today: string): boolean {
  const end = action.month ? `${action.year}-${String(action.month).padStart(2, "0")}` : String(action.year);
  return action.status === "previsto" && end < today.slice(0, end.length);
}

export function forecastRows(courses: TrainingCourse[], actions: TrainingAction[], today: string): ForecastRow[] {
  const rows: ForecastRow[] = [
    ...actions.map((action): ForecastRow => ({
      type: "acao",
      key: action.id,
      action,
      associateId: action.associateId,
      name: action.name,
      month: action.month,
      sort: "",
      status: action.status,
      reason: action.reason,
      late: actionLate(action, today),
    })),
    ...courses.flatMap((course) =>
      course.people.map((person): ForecastRow => ({
        type: "curso",
        key: `${course.id}:${person.associateId}`,
        course,
        person,
        associateId: person.associateId,
        name: person.name,
        month: Number(course.startsOn.slice(5, 7)),
        sort: course.startsOn,
        status: person.status,
        reason: person.reason,
        late: toConfirm(course, person, today),
      })),
    ),
  ];
  return rows.sort(
    (a, b) =>
      (a.month ?? 13) - (b.month ?? 13) || a.sort.localeCompare(b.sort) || a.name.localeCompare(b.name, "pt-BR"),
  );
}

/** Texto em que a busca procura: nome e apelido da pessoa e o curso ou a ação. */
export const rowSearchText = (row: ForecastRow) =>
  row.type === "curso"
    ? `${row.name} ${row.person.nickname ?? ""} ${row.course.title}`
    : `${row.name} ${row.action.nickname ?? ""} ${row.action.title}`;

/** Totais por situação; os cursos cancelados ficam de fora. */
export function statusTotals(rows: ForecastRow[]): Record<ParticipationStatus, number> {
  const totals: Record<ParticipationStatus, number> = { previsto: 0, inscrito: 0, realizado: 0, nao_realizado: 0 };
  for (const row of rows) if (row.type === "acao" || !row.course.canceled) totals[row.status]++;
  return totals;
}

/** Ano das telas: `?ano=`; sem ele, o de hoje, e a partir de novembro o seguinte (quando se planeja o próximo). */
export function trainingYearOf(value: string | null | undefined, today: string): number {
  const asked = Number(value);
  if (Number.isInteger(asked) && asked >= 2000 && asked <= 2100) return asked;
  return Number(today.slice(0, 4)) + (today.slice(5, 7) >= "11" ? 1 : 0);
}
export function trainingYears(today: string, selected: number): number[] {
  const now = Number(today.slice(0, 4));
  return [...new Set([now - 1, now, now + 1, now + 2, selected])].sort((a, b) => a - b);
}

export const FORECAST_GROUPINGS = ["mes", "pessoa", "curso"] as const;
export type ForecastGrouping = (typeof FORECAST_GROUPINGS)[number];
export const forecastGrouping = (value: string | undefined): ForecastGrouping =>
  (FORECAST_GROUPINGS as readonly string[]).includes(value ?? "") ? (value as ForecastGrouping) : "mes";

export type ForecastGroup = { key: string; title: string; course: TrainingCourse | null; rows: ForecastRow[] };
/** Linhas em grupos, na ordem da tela: meses (sem mês por último), pessoas de A a Z, ou cursos por data e as ações. */
export function groupForecast(rows: ForecastRow[], by: ForecastGrouping): ForecastGroup[] {
  const groups = new Map<string, ForecastGroup>();
  for (const row of rows) {
    const course = by === "curso" && row.type === "curso" ? row.course : null;
    const [key, title] =
      by === "mes"
        ? [String(row.month ?? 13), row.month ? MONTHS[row.month - 1]! : "Sem mês definido"]
        : by === "pessoa"
          ? [row.associateId, row.name]
          : course
            ? [course.id, course.title]
            : ["acoes", "Ações individuais"];
    if (!groups.has(key)) groups.set(key, { key, title, course, rows: [] });
    groups.get(key)!.rows.push(row);
  }
  const list = [...groups.values()];
  if (by === "pessoa") return list.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  if (by === "curso")
    return list.sort((a, b) =>
      !a.course
        ? 1
        : !b.course
          ? -1
          : a.course.startsOn.localeCompare(b.course.startsOn) || (a.title < b.title ? -1 : 1),
    );
  return list;
}

/** Data do curso como nas Ações: "10.4-13.5", "10.4 ou 6.10". */
export const courseDates = (course: TrainingCourse, year?: number) =>
  optionsLabel([{ startsOn: course.startsOn, endsOn: course.endsOn }, ...course.alternatives], year);

// Proposta ao marcar realizado ----------------------------------------------------------------------------------------

/** O que foi realizado: um curso, a conclusão de um nível (`ref` null = o Preliminar, de todas as linhas), ou algo que não muda a situação. */
export type Achievement =
  { type: "curso"; course: CourseRef } | { type: "nivel"; ref: LineRef | null; level: number } | { type: "nada" };

export function actionAchievement(action: Pick<TrainingAction, "kind" | "line" | "branch" | "level">): Achievement {
  return action.kind === "concluir" && action.level
    ? { type: "nivel", ref: action.line && { line: action.line, branch: action.branch }, level: action.level }
    : { type: "nada" };
}

const COURSE_TARGETS: Partial<Record<CourseCategory, { lines: TrainingLineKind[]; level: number }>> = {
  preliminar: { lines: ["escotista", "dirigente"], level: 1 },
  intermediario: { lines: ["escotista", "dirigente"], level: 2 },
  avancado: { lines: ["escotista", "dirigente"], level: 3 },
  cnga1: { lines: ["formador"], level: 2 },
  cnga2: { lines: ["formador"], level: 3 },
  cngpe1: { lines: ["programa"], level: 1 },
  cngpe2: { lines: ["programa"], level: 2 },
};

/** O ECF não tem nível a concluir depois: participar já é a conclusão. */
const settled = (done: Achievement): Achievement =>
  done.type === "curso" && done.course.category === "ecf"
    ? { type: "nivel", ref: { line: "formador", branch: null }, level: 1 }
    : done;

/**
 * Nova situação sugerida depois do que foi realizado (a DME confirma ou ajusta). Curso: vira "curso X" nas linhas que
 * ele atende e ainda não o têm; conclusão: vira "nível X". Uma linha/ramo definida que a pessoa não tem é incluída.
 */
export function proposeLines(lines: TrainingLine[], achieved: Achievement): TrainingLine[] {
  const done = settled(achieved);
  if (done.type === "nada") return lines;
  const target =
    done.type === "nivel"
      ? {
          lines: done.ref ? [done.ref.line] : (["escotista", "dirigente"] as TrainingLineKind[]),
          level: done.level,
          branch: done.ref?.branch ?? null,
          exact: done.ref,
        }
      : (() => {
          const base = COURSE_TARGETS[done.course.category];
          if (!base) return null;
          const { line, branch } = done.course;
          const kinds = line ? [line as TrainingLineKind] : base.lines;
          const exact: LineRef | null =
            line === "escotista"
              ? branch
                ? { line, branch }
                : null
              : kinds.length === 1
                ? { line: kinds[0]!, branch: null }
                : null;
          return { lines: kinds, level: base.level, branch, exact };
        })();
  if (!target) return lines;
  const raise = (l: TrainingLine): TrainingLine => {
    if (l.completed >= target.level) return l;
    if (done.type === "nivel") return { ...l, completed: target.level, course: l.course > target.level ? l.course : 0 };
    return l.course >= target.level ? l : { ...l, course: target.level };
  };
  const matches = (l: LineRef) => target.lines.includes(l.line) && (!target.branch || l.branch === target.branch);
  const next = lines.map((l) => (matches(l) ? raise(l) : l));
  if (!lines.some(matches) && target.exact && (target.exact.line !== "escotista" || target.exact.branch))
    next.push(raise({ ...target.exact, completed: 0, course: 0 }));
  return next;
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Necessidades em aberto que a realização resolve: na conclusão, a daquele nível e linha; no curso, a escrita com o
 * nome dele. Fazer o curso de um nível não resolve a necessidade do nível, que só termina com a conclusão.
 */
export function proposeNeeds(needs: TrainingNeed[], achieved: Achievement, title: string): string[] {
  const done = settled(achieved);
  return needs
    .filter((need) => {
      if (need.done) return false;
      // palavra inteira: "Mística I" não casa com "Mística II"
      if (need.title) return ` ${plain(title)} `.includes(` ${plain(need.title)} `);
      return (
        done.type === "nivel" &&
        need.line === (done.ref?.line ?? null) &&
        need.level === done.level &&
        (!need.branch || !done.ref?.branch || need.branch === done.ref.branch)
      );
    })
    .map((need) => need.id);
}

// Investimento --------------------------------------------------------------------------------------------------------

export const INVESTMENT_GROUPS = [
  { key: "preliminar", label: "Preliminares", categories: ["preliminar"] },
  { key: "intermediario", label: "Intermediários", categories: ["intermediario"] },
  { key: "avancado", label: "Avançados", categories: ["avancado"] },
  { key: "encontro", label: "Encontros de Capacitação", categories: ["encontro", "ecf"] },
  { key: "nacional", label: "CNGAs/CNGPEs", categories: ["cnga1", "cnga2", "cngpe1", "cngpe2"] },
  { key: "tecnico", label: "Técnicos", categories: ["tecnico"] },
  { key: "ead", label: "EaDs", categories: ["ead"] },
] as const satisfies readonly { key: string; label: string; categories: readonly CourseCategory[] }[];

export type InvestmentCourse = {
  course: TrainingCourse;
  people: CoursePerson[];
  funded: number;
  /** null = há custeados, mas o curso está sem valor. */
  totalCents: number | null;
};
export type Investment = {
  groups: { key: string; label: string; courses: InvestmentCourse[]; funded: number; totalCents: number }[];
  totalCents: number;
  funded: number;
  /** Cursos com custeados e sem valor: o total está incompleto. */
  missingPrice: number;
};

/** Custeio por categoria: valor × custeados. Curso cancelado e quem não realizou ficam de fora. */
export function investment(courses: TrainingCourse[]): Investment {
  let missingPrice = 0;
  const groups = INVESTMENT_GROUPS.map(({ key, label, categories }) => {
    const items = courses
      .filter((c) => !c.canceled && (categories as readonly string[]).includes(c.category))
      .map((course): InvestmentCourse => {
        const people = course.people.filter((p) => p.status !== "nao_realizado");
        const funded = people.filter((p) => p.funded).length;
        if (funded && course.priceCents === null) missingPrice++;
        const totalCents = funded === 0 ? 0 : course.priceCents === null ? null : funded * course.priceCents;
        return { course, people, funded, totalCents };
      });
    return {
      key,
      label,
      courses: items,
      funded: items.reduce((sum, i) => sum + i.funded, 0),
      totalCents: items.reduce((sum, i) => sum + (i.totalCents ?? 0), 0),
    };
  }).filter((g) => g.courses.length > 0);
  return {
    groups,
    funded: groups.reduce((sum, g) => sum + g.funded, 0),
    totalCents: groups.reduce((sum, g) => sum + g.totalCents, 0),
    missingPrice,
  };
}

/** Frequência no ano anterior frente ao percentual das Configurações (null = sem percentual ou sem chamadas). */
export type FundingCheck = { percent: number | null; reaches: boolean | null };
export const fundingCheck = (percent: number | null, threshold: number | null): FundingCheck => ({
  percent,
  reaches: percent === null || threshold === null ? null : percent >= threshold,
});

export const priceLabel = (cents: number | null) => (cents === null ? "sem valor" : formatCents(cents));

// Pendências do Início ------------------------------------------------------------------------------------------------

/** `toConfirm`: cursos terminados e ações vencidas ainda sem dizer se aconteceram, por ano (o ano abre a tela certa). */
export type TrainingAlerts = { withoutAdvisor: number; toConfirm: { year: number; count: number }[] };
export function trainingAlerts(
  adults: TrainingAdult[],
  courses: TrainingCourse[],
  actions: TrainingAction[],
  today: string,
): TrainingAlerts {
  const byId = new Map(adults.map((a) => [a.id, a]));
  const years = new Map<number, number>();
  for (const row of forecastRows(courses, actions, today)) {
    if (!row.late) continue;
    const year = row.type === "curso" ? Number(row.course.startsOn.slice(0, 4)) : row.action.year;
    years.set(year, (years.get(year) ?? 0) + 1);
  }
  return {
    withoutAdvisor: adults.filter((a) => inPlan(a) && lacksAdvisor(advisorIssues(a, byId))).length,
    toConfirm: [...years].sort(([a], [b]) => a - b).map(([year, count]) => ({ year, count })),
  };
}
