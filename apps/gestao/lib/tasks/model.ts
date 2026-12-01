// Ações (Programa de Grupo, Doc 04): tipos e vocabulário compartilhados pela tela, pelo servidor e pelos PDFs.
// Modelo em apps/gestao/docs/acoes/modelo.md; banco em db/migrations/032_acoes.sql.

/** Tipo da ação: define o bloco da página do mês e a cadência sugerida. */
export const TASK_KINDS = ["evento", "preparacao", "inscricao", "continua", "sem_data", "pontual"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  evento: "Evento",
  preparacao: "Preparação",
  inscricao: "Inscrição",
  continua: "Contínua",
  sem_data: "Sem data fixa",
  pontual: "Pontual",
};

export const TASK_KIND_HELP: Record<TaskKind, string> = {
  evento: "Atividade do grupo com data (CDE, acampamento, festa), acompanhada mês a mês até acontecer.",
  preparacao: "O que precisa ser feito antes de um evento; aparece como barra até a data dele.",
  inscricao: "Acompanhar as inscrições num evento de outro órgão (curso, encontro regional).",
  continua: "Feita o ano todo (sempre, semanalmente); marcada OK ou NÃO nos meses escolhidos.",
  sem_data: "Feita uma vez em cada seção, quando der (a cada ciclo de programa).",
  pontual: 'Uma tarefa com prazo ("até 10.5"), marcada quando feita.',
};

/** Blocos da página do mês, na ordem da planilha. */
export const MONTH_BLOCKS: { label: string; kinds: TaskKind[] }[] = [
  { label: "Datas – eventos e preparações", kinds: ["evento", "preparacao"] },
  { label: "Inscrições", kinds: ["inscricao"] },
  { label: "Ações mensais", kinds: ["pontual"] },
  { label: "Ações contínuas", kinds: ["continua"] },
  { label: "Ações sem data fixa", kinds: ["sem_data"] },
];

/** Quando a ação é acompanhada (as colunas da grade). */
export const TASK_CADENCES = ["mensal", "continua", "semestral", "unica"] as const;
export type TaskCadence = (typeof TASK_CADENCES)[number];

export const TASK_CADENCE_LABELS: Record<TaskCadence, string> = {
  mensal: "Todo mês até a data",
  continua: "Todo mês do ano",
  semestral: "Por semestre (ciclo)",
  unica: "Uma vez",
};

export const TASK_CADENCE_HELP: Record<TaskCadence, string> = {
  mensal: "Uma coluna por mês, do início até o mês da data.",
  continua: "Uma coluna por mês do ano; os meses não marcados ficam como “-----” (não se aplica).",
  semestral:
    "Uma coluna por semestre (1º até julho, 2º a partir de agosto): a cada ciclo de programa ou num semestre só.",
  unica: "Uma coluna só: até um prazo, num mês ou sem data.",
};

/** Por quem a ação é acompanhada (as linhas da grade). */
export const TASK_UNITS = ["grupo", "secao", "pessoa"] as const;
export type TaskUnit = (typeof TASK_UNITS)[number];
export const TASK_UNIT_LABELS: Record<TaskUnit, string> = {
  grupo: "Grupo (uma linha)",
  secao: "Por seção",
  pessoa: "Por pessoa (nominal)",
};
export const TASK_UNIT_HELP: Record<TaskUnit, string> = {
  grupo: "Uma linha só.",
  secao: "Uma linha por seção; pode ter também a linha do grupo/Diretoria.",
  pessoa: "Uma linha por pessoa acompanhada (ex.: quem vai se inscrever no curso), que não precisa ser o responsável.",
};

/** Prazo: na data, até a data ou dentro do mês (ação do mês). */
export const DUE_KINDS = ["dia", "ate", "mes"] as const;
export type DueKind = (typeof DUE_KINDS)[number];
export const DUE_KIND_LABELS: Record<DueKind, string> = { dia: "Na data", ate: "Até a data", mes: "No mês" };

export const SEMESTER_LABELS: Record<1 | 2, string> = { 1: "1º semestre", 2: "2º semestre" };

export const DEFAULT_CADENCE: Record<TaskKind, TaskCadence> = {
  evento: "mensal",
  preparacao: "mensal",
  inscricao: "mensal",
  continua: "continua",
  sem_data: "semestral",
  pontual: "unica",
};
export const DEFAULT_UNIT: Record<TaskKind, TaskUnit> = {
  evento: "grupo",
  preparacao: "grupo",
  inscricao: "pessoa",
  continua: "grupo",
  sem_data: "secao",
  pontual: "grupo",
};

/** Aviso no Início, em dias antes da data, quando a ação não diz outro. */
export const DEFAULT_REMIND_DAYS: Record<TaskKind, number> = {
  evento: 30,
  preparacao: 15,
  inscricao: 15,
  continua: 0,
  sem_data: 0,
  pontual: 7,
};

export const CHECK_VALUES = ["ok", "nao", "na"] as const;
export type CheckValue = (typeof CHECK_VALUES)[number];
export const CHECK_LABELS: Record<CheckValue, string> = { ok: "OK", nao: "NÃO", na: "-----" };
export const CHECK_HELP: Record<CheckValue, string> = { ok: "Feito", nao: "Não feito", na: "Não se aplica" };

export const PLAN_STATUSES = ["rascunho", "em_execucao", "encerrado"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  rascunho: "Rascunho",
  em_execucao: "Em execução",
  encerrado: "Encerrado",
};

export const ORIGIN_KINDS = ["indicador", "calendario", "documento"] as const;
export type OriginKind = (typeof ORIGIN_KINDS)[number];
export type TaskOrigin =
  { kind: "indicador"; code: string } | { kind: "calendario" } | { kind: "documento"; label: string };

/** Cores das áreas (tons das planilhas do grupo; a seção usa a cor do ramo). */
export const AREA_COLORS = ["azul", "lilas", "laranja", "amarelo", "verde", "grena", "vermelho", "cinza"] as const;
export type AreaColor = (typeof AREA_COLORS)[number];
export const AREA_COLOR_LABELS: Record<AreaColor, string> = {
  azul: "Azul",
  lilas: "Lilás",
  laranja: "Laranja",
  amarelo: "Amarelo",
  verde: "Verde",
  grena: "Grená",
  vermelho: "Vermelho",
  cinza: "Cinza",
};
/** Tom de fundo de cada cor (mesmos das planilhas e dos relatórios: `BRANCH_COLORS`, `ROLE_COLORS`). */
export const AREA_COLOR_FILL: Record<AreaColor, string> = {
  azul: "#A4C8F8",
  lilas: "#D9C2F7",
  laranja: "#FFCC99",
  amarelo: "#FFFC9E",
  verde: "#8EE08B",
  grena: "#D9A0B7",
  vermelho: "#F2A09B",
  cinza: "#DCDCDC",
};

export const ATTENDANCE_ANSWERS = ["sim", "nao", "parcial"] as const;
export type AttendanceAnswer = (typeof ATTENDANCE_ANSWERS)[number];
export const ATTENDANCE_LABELS: Record<AttendanceAnswer, string> = { sim: "SIM", nao: "NÃO", parcial: "PARCIAL" };

export const ALERT_SCOPES = ["minhas", "area", "todas"] as const;
export type AlertScope = (typeof ALERT_SCOPES)[number];
export const ALERT_SCOPE_LABELS: Record<AlertScope, string> = {
  minhas: "Minhas",
  area: "Minha área",
  todas: "Todas",
};

// Linhas como o servidor devolve ------------------------------------------------------------------------------------

export type Responsible = {
  associateId: string | null;
  areaId: string | null;
  /** Nome curto: sigla da área ou apelido (ou nome) do adulto. */
  label: string;
  name: string;
  color: AreaColor | null;
  sectionId: string | null;
};

export type TaskRow = {
  id: string;
  planId: string;
  planYear: number;
  kind: TaskKind;
  cadence: TaskCadence;
  title: string;
  short: string | null;
  eventId: string | null;
  eventTitle: string | null;
  eventShort: string | null;
  eventStartsOn: string | null;
  eventEndsOn: string | null;
  eventRegistrationUntil: string | null;
  eventOrganizerId: string | null;
  startsOn: string | null;
  dueOn: string | null;
  dateText: string | null;
  months: number[];
  remindDays: number | null;
  notes: string | null;
  position: number;
  createdBy: string | null;
  responsibles: Responsible[];
  origins: TaskOrigin[];
  sectionIds: string[];
  unit: TaskUnit;
  /** Por seção, com a linha do grupo/Diretoria também. */
  groupLine: boolean;
  semesters: (1 | 2)[];
  dueKind: DueKind;
  /** Pessoas acompanhadas (nominal). */
  people: { associateId: string; name: string; nickname: string | null }[];
  mine: boolean;
};

export type TaskCheck = {
  taskId: string;
  /** 1º dia do mês (mensal, contínua) ou do semestre (AAAA-01-01 / AAAA-08-01); nulo na única. */
  period: string | null;
  sectionId: string | null;
  associateId: string | null;
  value: CheckValue | null;
  doneOn: string | null;
  note: string | null;
};

export type TaskPlan = {
  id: string;
  year: number;
  title: string;
  startsOn: string;
  status: PlanStatus;
  notes: string | null;
};

export type PlanMonth = { month: string; serviceSectionId: string | null; theme: string | null; notes: string | null };

export type Organizer = {
  id: string;
  name: string;
  short: string | null;
  external: boolean;
  position: number;
  /** Antecedência padrão da preparação (meses). */
  leadMonths: number;
  /** Datas comemorativas: nunca tachadas. */
  commemorative: boolean;
};

export type Area = {
  id: string;
  name: string;
  short: string;
  color: AreaColor | null;
  sectionId: string | null;
  position: number;
  memberIds: string[];
};

export type Space = { id: string; name: string; needsRequest: boolean; position: number };

export type EventRow = {
  id: string;
  planId: string;
  planYear: number;
  organizerId: string;
  organizerName: string;
  organizerShort: string | null;
  external: boolean;
  organizerPosition: number;
  title: string;
  short: string | null;
  startsOn: string;
  endsOn: string | null;
  timeText: string | null;
  location: string | null;
  theme: string | null;
  highlight: boolean;
  registrationUntil: string | null;
  link: string | null;
  attendance: boolean;
  notes: string | null;
  createdBy: string | null;
  sectionIds: string[];
};

export type Adult = {
  id: string;
  name: string;
  nickname: string | null;
  active: boolean;
  scouterSectionIds: string[];
  dirigente: boolean;
};

export type SectionInfo = { id: string; name: string; branch: string; active: boolean };

export type Booking = {
  id: string;
  spaceId: string;
  bookedOn: string;
  startsAt: string | null;
  endsAt: string | null;
  eventId: string | null;
  sectionId: string | null;
  areaId: string | null;
  status: "pedido" | "confirmado";
  notes: string | null;
  createdBy: string | null;
};

export type Attendance = {
  eventId: string;
  associateId: string;
  answer: AttendanceAnswer | null;
  code: string | null;
};

export type AlertPrefs = { scope: AlertScope; windowDays: number };
export const DEFAULT_ALERT_PREFS: AlertPrefs = { scope: "minhas", windowDays: 15 };

export const isTaskKind = (value: unknown): value is TaskKind =>
  typeof value === "string" && (TASK_KINDS as readonly string[]).includes(value);
export const isTaskCadence = (value: unknown): value is TaskCadence =>
  typeof value === "string" && (TASK_CADENCES as readonly string[]).includes(value);
export const isCheckValue = (value: unknown): value is CheckValue =>
  typeof value === "string" && (CHECK_VALUES as readonly string[]).includes(value);
export const isAreaColor = (value: unknown): value is AreaColor =>
  typeof value === "string" && (AREA_COLORS as readonly string[]).includes(value);

export const isTaskUnit = (value: unknown): value is TaskUnit =>
  typeof value === "string" && (TASK_UNITS as readonly string[]).includes(value);
export const isDueKind = (value: unknown): value is DueKind =>
  typeof value === "string" && (DUE_KINDS as readonly string[]).includes(value);
