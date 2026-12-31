import type { HomeAlertModule } from "./home-alert-modules";
import type { Directorate } from "@/lib/associates/controls";
import { shortPersonName } from "@geas/ui/lib/text";
// Ações (Programa de Grupo, Doc 04): tipos e vocabulário compartilhados pela tela, pelo servidor e pelos PDFs.
// Modelo em apps/gestao/docs/acoes/modelo.md; banco em db/init/schema.sql.

/** Descrição da ação: cabe uma frase inteira do Doc 02 (check `tasks_title`). */
export const TASK_TITLE_MAX = 300;

/**
 * Tipo da ação: define o bloco da página do mês e as combinações de acompanhamento e prazo que valem (`KIND_RULES`;
 * o banco recusa as outras, 041). Ordem do "Tipo de cadastro".
 */
export const TASK_KINDS = ["evento", "mes", "sem_data", "continua"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  evento: "Evento",
  mes: "Ação do mês",
  sem_data: "Sem data fixa",
  continua: "Contínua",
};

export const TASK_KIND_HELP: Record<TaskKind, string> = {
  evento: "Tem data marcada. Vai para Eventos e para o Calendário; a preparação é acompanhada mês a mês até ele.",
  mes: "Feita dentro de um mês, sem dia marcado (ex.: revisão do plano). Aparece no Calendário, em Ações do mês.",
  sem_data: "Feita ao longo do ano: uma vez (nos meses marcados), ou por etapas, ou registrando cada ocorrência.",
  continua: "Obrigação dos meses escolhidos, marcada OK ou NÃO em cada um.",
};

/** Blocos da página do mês, na ordem da planilha. */
export const MONTH_BLOCKS: { label: string; kinds: TaskKind[] }[] = [
  { label: "Datas – eventos e ações do mês", kinds: ["evento", "mes"] },
  { label: "Ações contínuas", kinds: ["continua"] },
  { label: "Ações sem data fixa", kinds: ["sem_data"] },
];

/** Quando a ação é acompanhada (as colunas da grade). */
export const TASK_CADENCES = ["mensal", "continua", "etapas", "unica"] as const;
export type TaskCadence = (typeof TASK_CADENCES)[number];

export const TASK_CADENCE_LABELS: Record<TaskCadence, string> = {
  mensal: "Todo mês até a data",
  continua: "Meses escolhidos do ano",
  etapas: "Por etapas (semestres, bimestres…)",
  unica: "Uma vez",
};

export const TASK_CADENCE_HELP: Record<TaskCadence, string> = {
  mensal: "Uma coluna por mês, do início do acompanhamento até o mês do prazo.",
  continua: "A grade mostra apenas os meses selecionados.",
  etapas: "Cada etapa ganha uma coluna a partir do mês em que começa.",
  unica: "Um único registro, nos meses marcados.",
};

/** Por quem a ação é acompanhada (as linhas da grade). */
export const TASK_UNITS = ["grupo", "secao", "pessoa"] as const;
export type TaskUnit = (typeof TASK_UNITS)[number];
export const TASK_UNIT_LABELS: Record<TaskUnit, string> = {
  grupo: "Grupo (uma linha)",
  secao: "Por seção",
  pessoa: "Por pessoa",
};
export const TASK_UNIT_HELP: Record<TaskUnit, string> = {
  grupo: "Uma linha para o grupo inteiro.",
  secao: "Uma linha por seção. Você também pode incluir uma linha para o grupo.",
  pessoa: "Uma linha por pessoa acompanhada, como quem vai se inscrever em um curso.",
};

/** Prazo: na data, até a data ou dentro do mês (ação do mês). */
export const DUE_KINDS = ["dia", "ate", "mes"] as const;
export type DueKind = (typeof DUE_KINDS)[number];
export const DUE_KIND_LABELS: Record<DueKind, string> = { dia: "Na data", ate: "Até a data", mes: "No mês" };

/** Etapa de uma ação por etapas: nome curto e meses (1º dia do mês, inclusive). */
export type TaskStage = { id: string | null; label: string; startsOn: string; endsOn: string };

/** Atalhos de etapas no formulário: semestres (1º até julho, 2º a partir de agosto) e bimestres. */
export function stagePreset(kind: "semestres" | "bimestres", year: number): TaskStage[] {
  const m = (n: number) => `${year}-${String(n).padStart(2, "0")}-01`;
  if (kind === "semestres")
    return [
      { id: null, label: "1º semestre", startsOn: m(1), endsOn: m(7) },
      { id: null, label: "2º semestre", startsOn: m(8), endsOn: m(12) },
    ];
  return [1, 2, 3, 4, 5, 6].map((b) => ({
    id: null,
    label: `${b}º bimestre`,
    startsOn: m(2 * b - 1),
    endsOn: m(2 * b),
  }));
}

/**
 * O que cada tipo aceita (espelha o gatilho `tasks_shape_guard`, 041): acompanhamentos possíveis (o primeiro é o
 * padrão) e o prazo. Evento: mês a mês até o evento. Ação do mês: uma vez, no mês. Sem data fixa: uma vez (nos meses
 * marcados, que fazem o papel do prazo), por etapas ou mês a mês (cada ocorrência registrada). Contínua: meses
 * escolhidos, sem prazo.
 */
export const KIND_RULES: Record<
  TaskKind,
  { cadences: readonly TaskCadence[]; due: "evento" | "mes" | "ate" | "nenhum" }
> = {
  evento: { cadences: ["mensal"], due: "evento" },
  mes: { cadences: ["unica"], due: "mes" },
  sem_data: { cadences: ["unica", "etapas", "continua"], due: "nenhum" },
  continua: { cadences: ["continua"], due: "nenhum" },
};

/** Rótulos do acompanhamento da ação sem data fixa (as mesmas cadências, ditas pelo que a pessoa faz). */
export const SEM_DATA_CADENCE_LABELS: Partial<Record<TaskCadence, string>> = {
  unica: "Uma vez",
  etapas: "Por etapas (semestres, bimestres…)",
  continua: "Mês a mês, registrando cada ocorrência",
};

export const DEFAULT_CADENCE: Record<TaskKind, TaskCadence> = {
  evento: "mensal",
  mes: "unica",
  sem_data: "unica",
  continua: "continua",
};
export const DEFAULT_UNIT: Record<TaskKind, TaskUnit> = {
  evento: "grupo",
  mes: "grupo",
  sem_data: "secao",
  continua: "grupo",
};

/** Início do acompanhamento sugerido para a ação de um evento: meses antes do mês do evento (editável no evento). */
export const DEFAULT_LEAD_MONTHS = 4;

/** Aviso no Início, em dias antes da data, quando a ação não diz outro. */
export const DEFAULT_REMIND_DAYS: Record<TaskKind, number> = {
  evento: 30,
  continua: 0,
  sem_data: 0,
  mes: 7,
};

export const CHECK_VALUES = ["ok", "nao", "na"] as const;
export type CheckValue = (typeof CHECK_VALUES)[number];
export const CHECK_LABELS: Record<CheckValue, string> = { ok: "OK", nao: "NÃO", na: "-----" };
export const CHECK_HELP: Record<CheckValue, string> = { ok: "Feito", nao: "Não feito", na: "Não se aplica" };

/** O ano das Ações e do Plano de Grupo: aprovado, só a coordenação cria e muda; encerrado, nada muda. */
export const PLAN_STATUSES = ["rascunho", "aprovado", "encerrado"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export const PLAN_STATUS_LABELS: Record<PlanStatus, string> = {
  rascunho: "Rascunho",
  aprovado: "Aprovado",
  encerrado: "Encerrado",
};
export const isPlanStatus = (value: string): value is PlanStatus => Object.hasOwn(PLAN_STATUS_LABELS, value);

/** De onde a ação surgiu: um indicador do Plano de Grupo ou um nome qualquer (Calendário, Doc01…). */
export type TaskOrigin =
  | {
      kind: "indicador";
      code: string;
      /** Códigos antigos unidos a este (128 e 129 no 127): um indicador só. */
      merged?: string[];
    }
  | { kind: "outra"; name: string };

/** Origem → valor do campo: `i:<código>` ou `n:<nome>`. */
export const originRef = (o: TaskOrigin) => (o.kind === "indicador" ? `i:${o.code}` : `n:${o.name}`);

/** Valor do campo → origem para gravar; `null` se não for um valor válido. */
export function parseOriginRef(value: string): TaskOrigin | null {
  const ref = value.slice(2).trim();
  if (value.startsWith("i:") && /^(\d{3}|G\d{2})$/.test(ref)) return { kind: "indicador", code: ref };
  return value.startsWith("n:") && ref ? { kind: "outra", name: ref } : null;
}

export const ORIGIN_NAME_MAX = 40;

/** Fora do acompanhamento (`task_outcome_set`). Mudar de mês é só editar o prazo. */
export const TASK_OUTCOMES = ["cancelada"] as const;
export type TaskOutcome = (typeof TASK_OUTCOMES)[number];
export const isTaskOutcome = (value: unknown): value is TaskOutcome =>
  (TASK_OUTCOMES as readonly unknown[]).includes(value);
export const OUTCOME_NOTE_MAX = 300;

/** Nome curto de um adulto nas Ações: o apelido, senão o primeiro nome (como `task_responsibles_json`, 057). */
export const personShortName = shortPersonName;

/**
 * Cores das áreas (tons das planilhas do grupo; a seção usa a cor do ramo), na ordem do seletor: as dos ramos (lobinho,
 * escoteiro, sênior, pioneiro), depois azul, lilás, laranja e cinza.
 */
// A paleta é compartilhada (@geas/ui/lib/fill-colors); os nomes daqui ficam para o código das Ações.
export {
  FILL_COLORS as AREA_COLORS,
  FILL_COLOR_LABELS as AREA_COLOR_LABELS,
  FILL_COLOR_HEX as AREA_COLOR_FILL,
  isFillColor as isAreaColor,
  type FillColor as AreaColor,
} from "@geas/ui/lib/fill-colors";
import { FILL_COLORS, type FillColor as AreaColor } from "@geas/ui/lib/fill-colors";

/** Cores de um evento no Calendário: cinza não se escolhe, é o cancelado. */
export const EVENT_COLORS: readonly AreaColor[] = FILL_COLORS.filter((color) => color !== "cinza");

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
  /** "Seção de serviço": em cada mês, a seção de serviço do plano (`resolveService` em labels.ts). */
  service: boolean;
  /** Nome curto: sigla da área ou apelido (ou nome) do adulto. */
  label: string;
  name: string;
  color: AreaColor | null;
  sectionId: string | null;
};

/** Valor do responsável "Seção de serviço" nos campos e na importação (`r:<área>`, `a:<adulto>`, `s:servico`). */
export const SERVICE_REF = "s:servico";
export const SERVICE_LABEL = "Seção de serviço";

/** Responsável → valor do campo (`r:<área>`, `a:<adulto>` ou `s:servico`). */
export const responsibleRef = (r: Pick<Responsible, "areaId" | "associateId" | "service">) =>
  r.service ? SERVICE_REF : r.areaId ? `r:${r.areaId}` : `a:${r.associateId}`;

/** Valor do campo → responsável para gravar; `null` se não for um valor válido. */
export function parseResponsibleRef(
  value: string,
): { areaId: string } | { associateId: string } | { service: true } | null {
  if (value === SERVICE_REF) return { service: true };
  const [type, ref] = value.split(":");
  if (!ref || !/^[0-9a-f-]{36}$/i.test(ref)) return null;
  if (type === "r") return { areaId: ref };
  if (type === "a") return { associateId: ref };
  return null;
}

export type TaskRow = {
  id: string;
  planId: string;
  planYear: number;
  /** Situação do ano: decide quem cria, muda e marca (`lib/tasks/access.ts`). */
  planStatus: PlanStatus;
  kind: TaskKind;
  cadence: TaskCadence;
  title: string;
  short: string | null;
  eventId: string | null;
  eventTitle: string | null;
  eventShort: string | null;
  eventTheme: string | null;
  eventStartsOn: string | null;
  eventEndsOn: string | null;
  eventRegistrationUntil: string | null;
  eventOrganizerId: string | null;
  startsOn: string | null;
  dueOn: string | null;
  dateText: string | null;
  eventDateLabel?: string | null;
  /** Cor escolhida para o evento no Calendário: pinta também a grade de acompanhamento da ação dele. */
  eventColor?: AreaColor | null;
  /** Cor escolhida na ação do mês para o Calendário; null = a do primeiro responsável. */
  color?: AreaColor | null;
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
  /** Etapas (as colunas), na ordem; vazio fora da cadência por etapas. */
  stages: TaskStage[];
  dueKind: DueKind;
  /** Pessoas acompanhadas (nominal). */
  people: { associateId: string; name: string; nickname: string | null }[];
  mine: boolean;
  /** Campos a definir desta ação (só eles ficam em vermelho). */
  pendingFields: TaskPendingField[];
  /** Campos a definir do evento dela (a ação do evento herda). */
  eventPendingFields: EventPendingField[];
  /** Datas alternativas do evento dela. */
  eventAlternatives: DateOption[];
  /** Partes EAD / Presencial do evento dela. */
  eventParts: EventPart[];
  /** Gravada ou alterada por quem não revisa, esperando revisão (050). */
  toReview: boolean;
  /** Cancelada; a ação de um evento segue `eventOutcome`. */
  outcome?: TaskOutcome | null;
  outcomeNote?: string | null;
  /** Dia em que foi cancelada. */
  outcomeOn?: string | null;
  eventOutcome?: EventOutcome | null;
  /** Comentários da conversa (a do evento, na ação que o acompanha). */
  comments?: number;
};

export type TaskCheck = {
  /** Id da marca (para revisar); vazio nas marcas montadas na tela (fila sem sinal). */
  id?: string;
  taskId: string;
  /** 1º dia do mês (mensal, contínua); nulo na única e nas etapas. */
  period: string | null;
  /** Etapa marcada (por etapas). */
  stageId: string | null;
  sectionId: string | null;
  associateId: string | null;
  value: CheckValue | null;
  doneOn: string | null;
  note: string | null;
  /** Dia em que a marca foi gravada (São Paulo); não aparece, só diz até que mês uma ação feita sem data aparece. */
  markedOn: string;
  /** Data futura quando gravada: prevista, a confirmar depois do dia (050). */
  planned?: boolean;
  /** Gravada por quem não revisa ou pela fila sem sinal, esperando revisão (050). */
  toReview?: boolean;
};

export type TaskPlan = {
  id: string;
  year: number;
  title: string;
  startsOn: string;
  status: PlanStatus;
  notes: string | null;
};

/** Onde é a atividade de um sábado do plano (linha "Local" do Calendário). */
export const SATURDAY_PLACES = ["sede", "extrassede", "adultos"] as const;
export type SaturdayPlace = (typeof SATURDAY_PLACES)[number];
export const SATURDAY_PLACE_LABELS: Record<SaturdayPlace, string> = {
  sede: "Sede",
  extrassede: "Extrassede",
  adultos: "Adultos",
};
export const isSaturdayPlace = (value: unknown): value is SaturdayPlace =>
  (SATURDAY_PLACES as readonly unknown[]).includes(value);

export type PlanMonth = {
  month: string;
  serviceSectionId: string | null;
  notes: string | null;
  /** Supersábado do mês (um sábado do próprio mês), opcional: destaque na linha dos sábados do Calendário. */
  superSaturday?: string | null;
};

export type Organizer = {
  id: string;
  name: string;
  short: string | null;
  external: boolean;
  position: number;
  /** Datas comemorativas: nunca tachadas. */
  commemorative: boolean;
  /** Os eventos são cursos de formação de adultos: aparecem em Associados › Formação. */
  courses: boolean;
};

export type Area = {
  id: string;
  name: string;
  short: string;
  color: AreaColor | null;
  sectionId: string | null;
  position: number;
  /** Membros de hoje (a lista escolhida, os escotistas da seção ou os automáticos). */
  memberIds: string[];
  /** Diretoria (`dirigente`) e Escotistas (`escotista`): membros pelas funções ativas, sem lista; null = lista. */
  membersFrom: AreaMembersFrom | null;
  controlDirectorates: Directorate[];
  homeAlertModules: HomeAlertModule[];
};

export const AREA_MEMBERS_FROM = ["dirigente", "escotista"] as const;
export type AreaMembersFrom = (typeof AREA_MEMBERS_FROM)[number];
export const AREA_MEMBERS_FROM_LABELS: Record<AreaMembersFrom, string> = {
  dirigente: "Dirigentes ativos",
  escotista: "Escotistas ativos",
};
export const isAreaMembersFrom = (value: unknown): value is AreaMembersFrom =>
  (AREA_MEMBERS_FROM as readonly unknown[]).includes(value);

/** `needsRequest`: espaço da Comunidade; a reserva aguarda confirmação e `requestUrl` é o formulário do pedido. */
export type Space = { id: string; name: string; needsRequest: boolean; requestUrl: string | null; position: number };

export type EventRow = {
  id: string;
  planId: string;
  planYear: number;
  /** Situação do ano: decide quem cria, muda e marca (`lib/tasks/access.ts`). */
  planStatus: PlanStatus;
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
  /** Começa (ele ou uma parte) no supersábado do mês (Plano do ano). Só eventos do grupo; calculado, não gravado. */
  superSaturday: boolean;
  registrationUntil: string | null;
  link: string | null;
  notes: string | null;
  createdBy: string | null;
  sectionIds: string[];
  /** Campos a definir (a data que só tem a semana, o local…); só eles ficam em vermelho. */
  pendingFields: EventPendingField[];
  /** Outras datas possíveis (044), em ordem; a do evento é a mais cedo. */
  alternatives: DateOption[];
  /** Partes EAD / Presencial (045), por início; vazio = evento sem partes. */
  parts: EventPart[];
  /** Gravado ou alterado por quem não revisa, esperando revisão (050). */
  toReview: boolean;
  /** Realização confirmada depois da data (050); null = previsto. */
  outcome: EventOutcome | null;
  /** Cor no Calendário escolhida no evento; null = a do responsável pela ação do evento. */
  color: AreaColor | null;
  /** Data especial que é feriado: pinta de cinza o sábado próximo no Calendário. */
  holiday: boolean;
  comments?: number;
};

export type EventOutcome = "realizado" | "cancelado";
export const EVENT_OUTCOME_LABELS: Record<EventOutcome, string> = { realizado: "Realizado", cancelado: "Cancelado" };

export const PART_MODES = ["ead", "presencial"] as const;
export type PartMode = (typeof PART_MODES)[number];
export const PART_MODE_LABELS: Record<PartMode, string> = { ead: "EAD", presencial: "Presencial" };
/** Nome curto no calendário e nas datas: "EAD 24.2-3.4", "Pres. 10-11.4". */
export const PART_MODE_SHORT: Record<PartMode, string> = { ead: "EAD", presencial: "Pres." };
export const isPartMode = (value: string): value is PartMode => (PART_MODES as readonly string[]).includes(value);

/** Uma parte de um evento (curso EAD e presencial, em qualquer ordem). */
export type EventPart = { mode: PartMode; startsOn: string; endsOn: string | null; location: string };

/** Uma data possível de um evento: início e fim (nulo = um dia). */
export type DateOption = { startsOn: string; endsOn: string | null };

// A definir (043) --------------------------------------------------------------------------------------------------
// Como no Doc 04, o que ainda precisa ser decidido fica em vermelho, e só aquilo: a data, o responsável, o local.

export const EVENT_PENDING_FIELDS = ["data", "horario", "local", "tema"] as const;
export type EventPendingField = (typeof EVENT_PENDING_FIELDS)[number];
export const TASK_PENDING_FIELDS = ["data", "responsavel"] as const;
export type TaskPendingField = (typeof TASK_PENDING_FIELDS)[number];
export type PendingField = EventPendingField | TaskPendingField;
export const PENDING_FIELD_LABELS: Record<PendingField, string> = {
  data: "data",
  horario: "horário",
  local: "local",
  tema: "tema",
  responsavel: "responsável",
};
export const isEventPendingField = (v: string): v is EventPendingField =>
  (EVENT_PENDING_FIELDS as readonly string[]).includes(v);
export const isTaskPendingField = (v: string): v is TaskPendingField =>
  (TASK_PENDING_FIELDS as readonly string[]).includes(v);

/** Campos a definir da ação, com os do evento dela (a data do evento é a data da ação). */
export function taskPendingFields(t: Pick<TaskRow, "pendingFields" | "eventPendingFields">): Set<PendingField> {
  return new Set<PendingField>([...(t.eventPendingFields ?? []), ...(t.pendingFields ?? [])]);
}

/** "data e responsável" (vazio sem nada a definir). */
export function pendingLabel(fields: Iterable<PendingField>): string {
  const labels = [...new Set(fields)].map((f) => PENDING_FIELD_LABELS[f]);
  return labels.length <= 1 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} e ${labels.at(-1)}`;
}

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
  /** Nulo = "Fora da sede". */
  spaceId: string | null;
  bookedOn: string;
  startsAt: string | null;
  endsAt: string | null;
  eventId: string | null;
  sectionId: string | null;
  areaId: string | null;
  status: "pedido" | "confirmado";
  notes: string | null;
};

export type AlertPrefs = { scope: AlertScope; windowDays: number };
export const DEFAULT_ALERT_PREFS: AlertPrefs = { scope: "todas", windowDays: 15 };

export const isTaskKind = (value: unknown): value is TaskKind =>
  typeof value === "string" && (TASK_KINDS as readonly string[]).includes(value);
export const isTaskCadence = (value: unknown): value is TaskCadence =>
  typeof value === "string" && (TASK_CADENCES as readonly string[]).includes(value);
export const isCheckValue = (value: unknown): value is CheckValue =>
  typeof value === "string" && (CHECK_VALUES as readonly string[]).includes(value);

export const isTaskUnit = (value: unknown): value is TaskUnit =>
  typeof value === "string" && (TASK_UNITS as readonly string[]).includes(value);
export const isDueKind = (value: unknown): value is DueKind =>
  typeof value === "string" && (DUE_KINDS as readonly string[]).includes(value);

/** Prazo padrão de cada tipo quando a ação não diz outro. */
export function defaultDueKind(kind: TaskKind): DueKind {
  return kind === "mes" ? "mes" : "dia";
}

/**
 * O que não vale na combinação de tipo, acompanhamento e prazo (as mesmas regras e mensagens do gatilho
 * `tasks_shape_guard`, 041). Vazio = vale.
 */
export function kindShapeErrors(
  kind: TaskKind,
  cadence: TaskCadence,
  dueOn: string | null | undefined,
  dueKind: DueKind,
  /** Meses marcados (contínua e sem data fixa feita uma vez). */
  months?: readonly number[],
): string[] {
  const rules = KIND_RULES[kind];
  const errors: string[] = [];
  if (!rules.cadences.includes(cadence)) {
    errors.push(
      kind === "evento"
        ? "A ação de um evento é acompanhada mês a mês até o evento"
        : kind === "mes"
          ? "A ação do mês tem um registro só"
          : kind === "sem_data"
            ? "Na ação sem data fixa, escolha acompanhar uma vez, por etapas ou mês a mês"
            : "A ação contínua é acompanhada nos meses escolhidos",
    );
  }
  if (rules.due === "mes" && (dueKind !== "mes" || !dueOn)) errors.push("Escolha o mês da ação do mês");
  if (rules.due === "nenhum" && dueOn)
    errors.push(
      kind === "sem_data"
        ? "Na ação sem data fixa, os meses marcados fazem o papel do prazo"
        : "A ação contínua não tem prazo",
    );
  if (kind === "sem_data" && cadence === "unica" && months && months.length === 0)
    errors.push("Marque os meses em que a ação deve ser feita");
  return errors;
}
