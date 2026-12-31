// Plano de formação de adultos (Doc 19): regras puras, compartilhadas pelas telas, pelo PDF e pelo Início. Situação,
// necessidades e APF são o retrato atual; a previsão do ano sai das necessidades (mês e cursos que as atendem) e das pessoas
// dos cursos, que são eventos das Ações.

import { MONTHS } from "@/lib/finance/export/period";
import { formatCents } from "@/lib/format";
import { addDays, monthOf, monthTitle, optionsLabel } from "@/lib/tasks/dates";
import { ALL_SCOUT_BRANCHES, branchLabels, SCOUT_BRANCHES, type ScoutBranch } from "./model";

// Linhas e níveis -----------------------------------------------------------------------------------------------------

export const TRAINING_LINES = ["escotista", "dirigente", "formador", "programa", "institucional"] as const;
export type TrainingLineKind = (typeof TRAINING_LINES)[number];
export const LINE_LABELS: Record<TrainingLineKind, string> = {
  escotista: "Escotista",
  dirigente: "Dirigente",
  formador: "Gestor de Adultos",
  programa: "Gestor de Programa",
  institucional: "Gestor Institucional",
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

/** Linhas de gestor: o nível já diz a linha ("CNGA-1"), sem Preliminar, Intermediário e Avançado. */
export const isManagerLine = (line: TrainingLineKind | null) =>
  line === "formador" || line === "programa" || line === "institucional";

export const maxLevel = (line: TrainingLineKind) => (line === "programa" || line === "institucional" ? 2 : 3);

/** "PRE", "INT", "AVA"; formador "ECF", "CNGA-1", "CNGA-2"; programa "CNGPE-2"; institucional "CNGI-2". */
export function levelShort(line: TrainingLineKind, level: number): string {
  if (line === "formador") return ["", "ECF", "CNGA-1", "CNGA-2"][level] ?? "";
  if (line === "programa") return ["", "CNGPE-1", "CNGPE-2"][level] ?? "";
  if (line === "institucional") return ["", "CNGI-1", "CNGI-2"][level] ?? "";
  return ["", "PRE", "INT", "AVA"][level] ?? "";
}
const levelName = (line: TrainingLineKind, level: number) =>
  isManagerLine(line) ? levelShort(line, level) : (["", "Preliminar", "Intermediário", "Avançado"][level] ?? "");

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

/** Lugar na ordem das listas: escotista pelos ramos, dirigente, formador, programa, institucional. */
const refOrder = ({ line, branch }: LineRef) =>
  TRAINING_LINES.indexOf(line) * 10 + (branch ? ALL_SCOUT_BRANCHES.indexOf(branch) : 0);
export const sortLines = <T extends LineRef>(lines: T[]): T[] => [...lines].sort((a, b) => refOrder(a) - refOrder(b));

/** Linhas/ramos possíveis na situação de um adulto (escotista sempre com ramo). */
export const LINE_CHOICES: LineRef[] = [
  ...SCOUT_BRANCHES.filter((b) => b !== "adulto").map((branch): LineRef => ({ line: "escotista", branch })),
  { line: "dirigente", branch: null },
  { line: "formador", branch: null },
  { line: "programa", branch: null },
  { line: "institucional", branch: null },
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

/** Sigla do ramo ou da linha: "LOB", "DIR"; "" nas de gestor, em que o nível já a diz. */
export const refShort = (ref: LineRef) =>
  ref.branch ? BRANCH_SHORT[ref.branch] : ref.line === "dirigente" ? "DIR" : "";
/** Sigla de qualquer linha/ramo, sem o nível ao lado: "LOB", "DIR", "GA", "GP", "GI". */
export const refTag = (ref: LineRef) =>
  (({ formador: "GA", programa: "GP", institucional: "GI" }) as Partial<Record<TrainingLineKind, string>>)[ref.line] ??
  refShort(ref);
/** Só o ponto mais alto da situação: "AVA", "curso INT" (mesmo com o nível PRE concluído), "ECF" ou "-----". */
export function levelTag({ line, completed, course }: Pick<TrainingLine, "line" | "completed" | "course">): string {
  // o ECF é um encontro, sem curso e nível separados
  if (course > completed && !(line === "formador" && course === 1)) return `curso ${levelShort(line, course)}`;
  return levelShort(line, Math.max(completed, course)) || "-----";
}
/** No topo da linha, ou com qualquer nível de gestor: em negrito na lista, como na planilha. */
export const isSenior = (line: TrainingLine) =>
  line.completed > 0 && (line.completed === 3 || isManagerLine(line.line));

export type TrainingStep = {
  /** "completed.course" da situação em que a pessoa fica ao parar aqui. */
  value: string;
  name: string;
  label: string;
  detail?: string;
  /** Conclusão de um nível (o ECF também); o início e os cursos são paradas intermediárias. */
  major?: boolean;
  done: boolean;
};
/**
 * A trilha de uma linha/ramo: início, curso e nível de cada etapa, na ordem (o ECF é uma parada só). Curso feito com o
 * nível anterior por concluir deixa esse nível em aberto no meio do caminho.
 */
export function trackSteps(line: TrainingLine): TrainingStep[] {
  const steps: TrainingStep[] = [{ value: "0.0", name: "Início, nenhum curso feito", label: "início", done: true }];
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
  /** Mês escolhido (1º dia): sem curso, o de fazer; com curso, desde quando acompanhar (`followFrom`). null = sem mês. */
  month: string | null;
  /** Eventos das Ações que a atendem, em ordem de preferência; `reviewed` = o aviso de inscrição já foi visto. */
  courses: { eventId: string; reviewed: boolean }[];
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
/** O curso ou nível por extenso: "Intermediário Pioneiro", "Avançado Dirigente", "Preliminar", "CNGA-1" ou o texto. */
export function needName(need: Pick<TrainingNeed, "line" | "branch" | "level" | "title">): string {
  if (need.title || !need.level) return need.title ?? "";
  const of = need.branch ? branchLabels[need.branch] : need.line === "dirigente" ? LINE_LABELS.dirigente : "";
  return [levelName(need.line ?? "escotista", need.level), of].filter(Boolean).join(" ");
}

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
  { value: "institucional:1", label: "CNGI-1", detail: LINE_LABELS.institucional, line: "institucional", level: 1 },
  { value: "institucional:2", label: "CNGI-2", detail: LINE_LABELS.institucional, line: "institucional", level: 2 },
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
  /** Quando o plano da pessoa mudou por último ('' = sem registro): gravar por cima de outra mudança é recusado. */
  version: string;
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
  apf_nivel: "APF sem nível acima do assessorando",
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

// Cursos e previsão ---------------------------------------------------------------------------------------------------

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
/** Evento de um órgão de cursos das Ações. */
export type TrainingCourse = {
  id: string;
  title: string;
  /** Nome curto do evento, para campos estreitos. */
  short: string | null;
  startsOn: string;
  endsOn: string | null;
  location: string | null;
  registrationUntil: string | null;
  datePending: boolean;
  alternatives: { startsOn: string; endsOn: string | null }[];
  canceled: boolean;
  /** O evento tem acompanhamento (das inscrições) nas Ações. */
  tracked: boolean;
  priceCents: number | null;
  people: CoursePerson[];
};

const isOpen = (status: ParticipationStatus) => status === "previsto" || status === "inscrito";
const lastDay = (course: TrainingCourse) => course.endsOn ?? course.startsOn;

/** Sem mês escolhido, o curso começa a ser acompanhado tantos dias antes do prazo das inscrições. */
export const REGISTRATION_NOTICE_DAYS = 30;
/**
 * Desde que mês acompanhar cursos ainda por fazer: o escolhido (`month`), nunca depois do mês do prazo; sem ele, 30 dias
 * antes do prazo. `limit` = o primeiro prazo: o fim das inscrições ou, se não foi informado, o início do curso.
 */
export function followFrom(
  courses: Pick<TrainingCourse, "registrationUntil" | "startsOn">[],
  month: string | null,
): { from: string; limit: string } | null {
  const limit = courses.map((c) => c.registrationUntil ?? c.startsOn).sort()[0];
  if (!limit) return null;
  const last = monthOf(limit);
  return { limit, from: month ? (month < last ? month : last) : monthOf(addDays(limit, -REGISTRATION_NOTICE_DAYS)) };
}

/** Cursos em que ninguém foi previsto: não têm linha na previsão, e a tela os lista à parte. */
export const coursesWithoutPeople = (courses: TrainingCourse[]) =>
  courses.filter((c) => !c.canceled && c.people.length === 0);

/** O que a previsão precisa saber de um adulto. */
export type PlanAdult = Pick<TrainingAdult, "id" | "name" | "nickname" | "lines" | "needs">;

/**
 * O passo de uma necessidade sai do que está registrado, sem campo próprio: com dois ou mais cursos possíveis, `escolher`;
 * com um, `curso`; sem nenhum, `concluir` o nível, se o curso já consta na situação, ou `procurar` um curso. As
 * necessidades em texto sem curso são `livre`.
 */
export type PlanKind = "escolher" | "curso" | "concluir" | "procurar" | "livre";
/** Curso escolhido que ninguém está acompanhando nas Ações, ou em que a pessoa não está na lista. */
export type PlanIssue = "sem_acompanhamento" | "fora_da_lista";
export const planIssueLabels: Record<PlanIssue, string> = {
  sem_acompanhamento: "Curso sem acompanhamento das inscrições",
  fora_da_lista: "Fora da lista de quem vai se inscrever",
};
export type PlanRow = {
  key: string;
  associateId: string;
  name: string;
  nickname: string | null;
  kind: PlanKind;
  text: string;
  /** 1º dia do mês a que pertence (num curso, o do início dele); null = sem mês. */
  month: string | null;
  /** 1º dia do mês em que começa a aparecer no acompanhamento: num curso, antes do prazo das inscrições. */
  from: string | null;
  sort: string;
  /** A necessidade do passo; num curso, todas as que ele atende (nenhuma = só está na lista do evento). */
  needs: TrainingNeed[];
  course: TrainingCourse | null;
  /** Os cursos entre os quais escolher. */
  options: TrainingCourse[];
  /**
   * Escolher até: o fim das inscrições (ou, sem ele, o início) do primeiro dos cursos. Num curso sem inscrição marcada,
   * o fim das inscrições (null = não informado).
   */
  deadline: string | null;
  status: ParticipationStatus;
  reason: string | null;
  funded: boolean;
  /** Mês em que ficou resolvido (realizado ou não). */
  closedMonth: string | null;
  /** O mês (ou o curso, ou o prazo de escolha) passou e nada foi marcado. */
  late: boolean;
  issue: PlanIssue | null;
};

/** O curso da necessidade já consta na situação da pessoa (`concluded`: o próprio nível). */
export function hasCourseOf(
  lines: TrainingLine[],
  { line, branch, level }: Pick<TrainingNeed, "line" | "branch" | "level">,
  concluded = false,
): boolean {
  if (!level) return false;
  return lines.some(
    (l) =>
      (line ? l.line === line && l.branch === branch : l.line === "escotista" || l.line === "dirigente") &&
      (concluded ? l.completed : Math.max(l.completed, l.course)) >= level,
  );
}

const compareRows = (a: PlanRow, b: PlanRow) =>
  (a.month ?? "9999").localeCompare(b.month ?? "9999") ||
  a.sort.localeCompare(b.sort) ||
  a.name.localeCompare(b.name, "pt-BR");

/** Todos os passos, de todos os anos: um por necessidade e um por pessoa em cada curso. */
export function planRows(adults: PlanAdult[], courses: TrainingCourse[], today: string): PlanRow[] {
  const current = monthOf(today);
  const byId = new Map(courses.map((c) => [c.id, c]));
  const rows: PlanRow[] = [];
  /** Curso + pessoa → necessidades que ele atende; `chosen` = é o único que resta. */
  const linked = new Map<string, { adult: PlanAdult; needs: TrainingNeed[]; chosen: boolean }>();

  for (const adult of adults) {
    for (const need of adult.needs) {
      const mine = need.courses.flatMap(({ eventId }) => byId.get(eventId) ?? []);
      const statusIn = (c: TrainingCourse) => c.people.find((p) => p.associateId === adult.id)?.status ?? "previsto";
      const done = mine.filter((c) => statusIn(c) === "realizado");
      const options = mine.filter((c) => !c.canceled && isOpen(statusIn(c)));
      const base = {
        key: need.id,
        associateId: adult.id,
        name: adult.name,
        nickname: adult.nickname,
        sort: "",
        needs: [need],
        course: null,
        options: [] as TrainingCourse[],
        deadline: null,
        status: "previsto" as const,
        reason: null,
        funded: false,
        closedMonth: null,
        issue: null,
      };
      for (const course of mine) {
        const key = `${course.id}:${adult.id}`;
        const link = linked.get(key) ?? { adult, needs: [], chosen: false };
        link.needs.push(need);
        link.chosen ||= !need.done && options.length === 1 && options[0] === course;
        linked.set(key, link);
      }
      if (need.done) {
        // resolvida por um curso: a linha é a do curso
        const closed = need.doneOn ? monthOf(need.doneOn) : need.month;
        if (closed && !done.length)
          rows.push({
            ...base,
            kind: need.title ? "livre" : "concluir",
            text: need.title ?? `Concluir o nível ${needName(need)}`,
            month: need.month ?? closed,
            from: need.month ?? closed,
            status: "realizado",
            closedMonth: closed,
            late: false,
          });
        continue;
      }
      if (options.length === 1) continue;
      if (options.length > 1) {
        const { limit: deadline, from } = followFrom(options, need.month)!;
        rows.push({
          ...base,
          kind: "escolher",
          text: `Escolher o curso ${needName(need)}: ${options.map((c) => courseDates(c)).join(" ou ")}`,
          month: need.month ? from : monthOf(deadline),
          from,
          options,
          deadline,
          late: deadline < today,
        });
        continue;
      }
      // o mês de antes do curso feito era o de escolher ou de fazer, não o de concluir
      const lastDone = done
        .map((c) => monthOf(lastDay(c)))
        .sort()
        .at(-1);
      const month = need.month && lastDone && need.month <= lastDone ? null : need.month;
      // o nível já consta, ou o curso foi feito e não há nível a concluir (ECF, escritas à mão): falta dar por resolvida
      const settle =
        hasCourseOf(adult.lines, need, true) ||
        (done.length > 0 && (Boolean(need.title) || (need.line === "formador" && need.level === 1)));
      const kind: PlanKind =
        settle || need.title ? "livre" : done.length || hasCourseOf(adult.lines, need) ? "concluir" : "procurar";
      rows.push({
        ...base,
        kind,
        text: settle
          ? `Confirmar que está resolvida: ${needName(need)}`
          : kind === "livre"
            ? needName(need)
            : kind === "concluir"
              ? `Concluir o nível ${needName(need)}`
              : `Escolher o curso ${needName(need)}`,
        month,
        from: month,
        late: month !== null && month < current,
      });
    }
  }

  for (const course of courses) {
    const people = new Map(course.people.map((p) => [p.associateId, p]));
    for (const [key, { adult, chosen }] of linked)
      if (chosen && key.startsWith(`${course.id}:`) && !people.has(adult.id))
        people.set(adult.id, {
          associateId: adult.id,
          name: adult.name,
          nickname: adult.nickname,
          status: "previsto",
          reason: null,
          funded: false,
          listed: false,
        });
    for (const person of people.values()) {
      const key = `${course.id}:${person.associateId}`;
      const link = linked.get(key);
      // registro antigo num curso que ainda é só uma das opções: a linha é a de escolher
      if (!person.listed && person.status === "previsto" && !link?.chosen) continue;
      const open = isOpen(person.status);
      const past = lastDay(course) < today;
      const previsto = person.status === "previsto";
      const chosenMonth = link?.needs
        .flatMap((n) => (n.month && !n.done ? [n.month] : []))
        .sort()
        .at(0);
      const watched = link?.needs.some((n) => !n.done && n.courses.some((c) => c.eventId === course.id && !c.reviewed));
      rows.push({
        key,
        associateId: person.associateId,
        name: person.name,
        nickname: person.nickname,
        kind: "curso",
        text: course.title,
        month: monthOf(course.startsOn),
        from: followFrom([course], chosenMonth ?? null)!.from,
        sort: course.startsOn,
        needs: link?.needs ?? [],
        course,
        options: [],
        deadline: previsto ? course.registrationUntil : null,
        status: person.status,
        reason: person.reason,
        funded: person.funded,
        closedMonth: open ? null : monthOf(lastDay(course)),
        late:
          !course.canceled &&
          ((open && past) || (previsto && course.registrationUntil !== null && course.registrationUntil < today)),
        issue:
          !watched || past || course.canceled || !previsto
            ? null
            : !course.tracked
              ? "sem_acompanhamento"
              : person.listed
                ? null
                : "fora_da_lista",
      });
    }
  }
  return rows.sort(compareRows);
}

const isPending = (row: PlanRow) => isOpen(row.status) && !row.course?.canceled;

/**
 * As linhas de um ano: as dos meses dele; do ano atual em diante, também o que ficou em aberto de anos anteriores e o
 * que ainda não tem mês.
 */
export const yearRows = (rows: PlanRow[], year: number, today: string) =>
  rows.filter((row) => {
    const rowYear = row.month && Number(row.month.slice(0, 4));
    if (rowYear === year) return true;
    return year >= Number(today.slice(0, 4)) && isPending(row) && (!rowYear || rowYear < year);
  });

export type MonthRows = { carried: PlanRow[]; current: PlanRow[]; history: PlanRow[] };
/**
 * O cartão da página de um mês das Ações, com a regra das ações feitas uma vez: o que é do mês (um curso, desde o
 * acompanhamento das inscrições até o fim dele; uma escolha, até o prazo); o que ficou em aberto de
 * meses anteriores, até ser resolvido (e no mês em que foi); e, à parte, o resolvido antes no ano.
 */
export function monthRows(rows: PlanRow[], month: string): MonthRows {
  const result: MonthRows = { carried: [], current: [], history: [] };
  for (const row of rows) {
    if (!row.from || row.from > month || row.course?.canceled) continue;
    const until = row.course
      ? monthOf(lastDay(row.course))
      : row.kind === "escolher" && row.deadline
        ? monthOf(row.deadline)
        : row.from;
    if (month <= until) result.current.push(row);
    else if (isPending(row) || row.closedMonth === month) result.carried.push(row);
    else if (row.closedMonth && row.closedMonth.slice(0, 4) === month.slice(0, 4) && row.closedMonth < month)
      result.history.push(row);
  }
  return result;
}

/** Texto em que a busca procura: nome e apelido da pessoa, o passo e a necessidade. */
export const rowSearchText = (row: PlanRow) =>
  [row.name, row.nickname, row.text, ...row.needs.map((n) => `${needLabel(n)} ${needName(n)}`)]
    .filter(Boolean)
    .join(" ");

/** Totais por situação; os cursos cancelados ficam de fora. */
export function statusTotals(rows: PlanRow[]): Record<ParticipationStatus, number> {
  const totals: Record<ParticipationStatus, number> = { previsto: 0, inscrito: 0, realizado: 0, nao_realizado: 0 };
  for (const row of rows) if (!row.course?.canceled) totals[row.status]++;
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

export type ForecastGroup = { key: string; title: string; course: TrainingCourse | null; rows: PlanRow[] };
/**
 * Linhas em grupos, na ordem da tela: por mês, com os anos anteriores antes e o que não tem mês depois; por pessoa, de A
 * a Z; ou por curso, em ordem de data, e no fim o que não é um curso escolhido.
 */
export function groupForecast(rows: PlanRow[], by: ForecastGrouping, year: number): ForecastGroup[] {
  const groups = new Map<string, ForecastGroup>();
  for (const row of rows) {
    const course = by === "curso" ? row.course : null;
    const [key, title] =
      by === "mes"
        ? !row.month
          ? ["sem", "Sem mês definido"]
          : Number(row.month.slice(0, 4)) < year
            ? ["antes", "Em aberto de anos anteriores"]
            : [
                row.month,
                Number(row.month.slice(0, 4)) === year
                  ? MONTHS[Number(row.month.slice(5, 7)) - 1]!
                  : monthTitle(row.month),
              ]
        : by === "pessoa"
          ? [row.associateId, row.name]
          : course
            ? [course.id, course.title]
            : ["outros", "Cursos a escolher e níveis a concluir"];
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

// Marcas (Inscrito, Realizado, escolha) -------------------------------------------------------------------------------

/**
 * Uma marca da previsão, como a tela e a fila sem sinal a mandam. `curso`: a situação da pessoa no evento; `necessidade`:
 * "1" = realizada; `escolha`: os cursos que ficam na necessidade (ids separados por vírgula). `base` = o que a pessoa via.
 */
export const MARK_KINDS = ["curso", "necessidade", "escolha"] as const;
export type MarkKind = (typeof MARK_KINDS)[number];
export type TrainingMark = {
  kind: MarkKind;
  associateId: string;
  eventId: string;
  needId: string;
  value: string;
  base: string;
};
export const markKey = (m: Pick<TrainingMark, "kind" | "associateId" | "eventId" | "needId">) =>
  m.kind === "curso" ? `${m.eventId}:${m.associateId}` : m.needId;
/** O estado atual da linha, no formato de `value` e `base`. */
export function rowMark(row: PlanRow): Omit<TrainingMark, "value"> {
  const need = row.needs[0];
  const target = { associateId: row.associateId, eventId: row.course?.id ?? "", needId: need?.id ?? "" };
  if (row.kind === "curso") return { ...target, kind: "curso", base: row.status };
  if (row.kind === "escolher" || row.kind === "procurar")
    return { ...target, kind: "escolha", base: (need?.courses ?? []).map((c) => c.eventId).join(",") };
  return { ...target, kind: "necessidade", base: need?.done ? "1" : "" };
}
/** Envio de uma marca: já está assim (reenvio), ninguém mexeu desde então, ou outra pessoa mudou. */
export const markDecision = ({ base, value }: Pick<TrainingMark, "base" | "value">, current: string) =>
  current === value ? ("igual" as const) : current === base ? ("gravar" as const) : ("conflito" as const);
/** Escolher um curso: ficam ele e os que já não são opção (feitos, não realizados, cancelados). */
export const chooseValue = (row: PlanRow, eventId: string) =>
  (row.needs[0]?.courses ?? [])
    .map((c) => c.eventId)
    .filter((id) => id === eventId || !row.options.some((o) => o.id === id))
    .join(",");

// Investimento --------------------------------------------------------------------------------------------------------

export type InvestmentCourse = {
  course: TrainingCourse;
  people: CoursePerson[];
  funded: number;
  /** null = há custeados, mas o curso está sem valor. */
  totalCents: number | null;
};
export type Investment = {
  courses: InvestmentCourse[];
  totalCents: number;
  funded: number;
  /** Cursos com custeados e sem valor: o total está incompleto. */
  missingPrice: number;
};

/** Custeio por curso, em ordem de data: valor × custeados. Curso cancelado e quem não realizou ficam de fora. */
export function investment(courses: TrainingCourse[]): Investment {
  const items = courses
    .filter((c) => !c.canceled)
    .map((course): InvestmentCourse => {
      const people = course.people.filter((p) => p.status !== "nao_realizado");
      const funded = people.filter((p) => p.funded).length;
      const totalCents = funded === 0 ? 0 : course.priceCents === null ? null : funded * course.priceCents;
      return { course, people, funded, totalCents };
    });
  return {
    courses: items,
    funded: items.reduce((sum, i) => sum + i.funded, 0),
    totalCents: items.reduce((sum, i) => sum + (i.totalCents ?? 0), 0),
    missingPrice: items.filter((i) => i.totalCents === null).length,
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

export type TrainingAlerts = {
  withoutAdvisor: number;
  /** Passos cujo mês passou sem marca, de qualquer ano. */
  late: number;
  /** Cursos escolhidos sem acompanhamento das inscrições ou com a pessoa fora da lista. */
  toReview: number;
};
export function trainingAlerts(adults: TrainingAdult[], courses: TrainingCourse[], today: string): TrainingAlerts {
  const byId = new Map(adults.map((a) => [a.id, a]));
  const rows = planRows(adults, courses, today);
  return {
    withoutAdvisor: adults.filter((a) => inPlan(a) && lacksAdvisor(advisorIssues(a, byId))).length,
    late: rows.filter((row) => row.late).length,
    toReview: rows.filter((row) => row.issue).length,
  };
}
