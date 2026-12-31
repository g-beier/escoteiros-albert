import type { PlanSnapshot } from "@/lib/tasks/group-plan-diff";
import type { TaskStage } from "@/lib/tasks/model";
/**
 * O que já está no app, lido pelo servidor (`lib/server/import.ts`) para a pré-visualização da importação.
 * Só o necessário para identificar e comparar; nada de dado pessoal além de nome e datas.
 */

export type StateSection = { id: string; branch: string; name: string; active: boolean };
export type StatePatrol = { id: string; sectionId: string; name: string; active: boolean };

/** Entrada ou saída do grupo (`associate_movements`), na ordem em que aconteceram. */
export type StateMovement = { associateId: string; date: string; kind: string; reason: string | null };

export type StatePerson = {
  id: string;
  name: string;
  nickname: string | null;
  birth: string | null;
  branch: string;
  sectionId: string | null;
  patrolId: string | null;
  registration: string;
  joined: string | null;
  promise: string | null;
  active: boolean;
  /** Data do último desligamento (só de quem está desligado). */
  left: string | null;
  notes: string | null;
  /** Início da transição de ramo (050). */
  transitionStarted?: string | null;
  /** Dia em que o registro passou a definitivo (mensalidades contam a partir do mês). */
  definitiveOn?: string | null;
};

export type StateFunction = {
  id: string;
  associateId: string;
  kind: string;
  title: string | null;
  sectionId: string | null;
  started: string | null;
  ended: string | null;
  elected: boolean;
};

export type StateRelative = { id: string; name: string; associateId: string | null; notes: string | null };

export type StateLink = {
  id: string;
  associateId: string;
  relativeId: string;
  kinship: string;
  kinshipNote: string | null;
  legal: boolean;
  financial: boolean;
};

export type StateItem = {
  id: string;
  name: string;
  kind: string;
  directorate: string;
  valueKind: string;
  validityMonths: number | null;
  removeOnLeave: boolean;
  removalHint: string | null;
  removalUrl: string | null;
  active: boolean;
  /** Posição na diretoria (1 = primeiro). */
  position?: number;
  /** Público → valor inicial (null = aplica sem valor inicial); público ausente = não se aplica. */
  audiences: Record<string, string | null>;
};

/** Situação gravada de um associado ou de um responsável. */
export type StateStatus = {
  associateId: string | null;
  relativeId: string | null;
  itemId: string;
  status: string;
  statusDate: string | null;
  validUntil: string | null;
  year: number | null;
  note: string | null;
};

/** Vida escoteira de cada pessoa (004, 005). */
export type StateLifePeriod = {
  associateId: string;
  branch: string;
  started: string;
  ended: string | null;
  place: string | null;
  /** `associate_life_periods.source`: planilha, cadastro, automatico ou manual. */
  source?: string;
};
export type StateLifeExclusion = {
  associateId: string;
  started: string;
  ended: string;
  reason: string;
  note: string | null;
};
export type StateLifeEvent = { associateId: string; date: string; title: string; description: string | null };
export type StateStar = { associateId: string; star: number; branch: string | null; delivered: string | null };
export type StateLife = {
  periods: StateLifePeriod[];
  exclusions: StateLifeExclusion[];
  events: StateLifeEvent[];
  stars: StateStar[];
  /** Anotações de histórico por pessoa (só quem tem). */
  notes: Record<string, string>;
};

/** Inventário atual: só o tamanho (a carga por CSV substitui tudo) e se já houve uso pelo app. */
export type StateInventory = {
  locations: number;
  materials: number;
  lots: number;
  units: number;
  appMovements: number;
};

/** Financeiro: catálogos (para achar rubrica, conta e forma pelo nome) e a assinatura dos lançamentos que já existem. */
export type StateCategory = {
  id: string;
  code: string | null;
  name: string;
  kind: "receita" | "despesa" | null;
  active: boolean;
  parentId?: string | null;
  position?: number;
  ledgerCode?: string | null;
  sellsItems?: boolean;
  donation?: boolean;
  transfer?: boolean;
};
export type StateNamed = { id: string; name: string; active: boolean };
export type StateAccount = StateNamed & {
  kind?: string;
  bank?: string | null;
  branch?: string | null;
  number?: string | null;
  openingBalance?: number;
  openingDate?: string | null;
  ledgerCode?: string | null;
};
export type StatePaymentMethod = StateNamed & { defaultAccount?: string | null };
/** Mensalidades (Financeiro › Mensalidades). */
export type StateFees = {
  settings: { dueRule: string; dueDay: number; categoryId: string | null } | null;
  /** Registro anual na UEB (`registration_settings`). */
  registration?: { amount: number | null; expenseCategoryId: string | null; incomeCategoryId: string | null } | null;
  years: {
    year: number;
    monthly: number;
    annualDiscount: number;
    annualDeadline: string | null;
    siblingDiscount: number;
    siblingFrom: number;
  }[];
  prices: { associateId: string; year: number; monthly: number; reason: string }[];
  exemptions: { associateId: string; year: number; reason: string }[];
  adultPayers: { associateId: string; year: number }[];
  records: {
    associateId: string;
    year: number;
    month: number;
    status: string;
    note: string | null;
    debtId: string | null;
  }[];
};
/** Linha de dívida (Devedores). */
export type StateDebt = {
  id: string;
  associateId: string;
  date: string;
  amount: number;
  description: string;
  categoryId: string;
  origin: string;
  originEntryId: string | null;
  /** Mês de mensalidade (AAAA-MM-01) da dívida de mês não pago. */
  feeMonth: string | null;
};
/** Lançamento existente: data, conta, histórico e total identificam um lançamento sem `id` no CSV. */
export type StateEntry = { id: string; date: string; account: string; name: string; total: number };
/** Item vendido (`entry_sale_items`) de um lançamento ou de uma dívida. */
export type StateSaleItem = {
  entryId: string | null;
  debtId: string | null;
  /** Rateio do lançamento, na ordem de lancamentos.csv. */
  split: number | null;
  material: string;
  location: string;
  variant: string | null;
  condition: string | null;
  expires: string | null;
  unitValue: number | null;
  quantity: number;
  price: number;
};
export type StateFinance = {
  categories: StateCategory[];
  accounts: StateAccount[];
  paymentMethods: StatePaymentMethod[];
  entries: StateEntry[];
  fees?: StateFees;
  debts?: StateDebt[];
  /** Acordo de pagamento por associado. */
  agreements?: Record<string, string>;
  sales?: StateSaleItem[];
};

/** Ações (032): planos, órgãos, áreas, adultos, eventos e ações, para casar e comparar acoes-eventos.csv e acoes.csv. */
export type StateTaskEvent = {
  id: string;
  year: number;
  organizer: string;
  title: string;
  short: string | null;
  startsOn: string;
  endsOn: string | null;
  timeText: string | null;
  location: string | null;
  theme: string | null;
  sectionIds: string[];
  /** Começa no supersábado do mês (calculado). */
  superSaturday: boolean;
  registrationUntil: string | null;
  link: string | null;
  notes: string | null;
  /** Código da planilha de origem (chave da reimportação). */
  importCode: string | null;
  /** Partes (EAD/presencial), datas alternativas, campos a definir e resultado. */
  parts?: { mode: string; startsOn: string; endsOn: string | null; location: string | null }[];
  alternatives?: { startsOn: string; endsOn: string | null }[];
  pendingFields?: string[];
  outcome?: string | null;
  /** Cor no Calendário escolhida no evento (null = a do responsável). */
  color?: string | null;
  /** Data especial marcada como feriado. */
  holiday?: boolean;
  /** O mesmo evento no ano anterior. */
  continues?: string | null;
};
export type StateTask = {
  id: string;
  year: number;
  kind: string;
  cadence: string;
  title: string;
  short: string | null;
  eventId: string | null;
  startsOn: string | null;
  dueOn: string | null;
  dateText: string | null;
  /** Ação de evento: texto no lugar da data do evento ("Primeira semana de janeiro"). */
  eventDateLabel?: string | null;
  months: number[];
  sectionIds: string[];
  remindDays: number | null;
  notes: string | null;
  /** `r:<área>`, `a:<adulto>` ou `s:servico` (seção de serviço), na ordem. */
  responsibles: string[];
  /** Responsável marcado "a definir". */
  responsiblePending: boolean;
  /** Código da planilha de origem (chave da reimportação). */
  importCode: string | null;
  unit: string;
  groupLine: boolean;
  /** Etapas (por etapas), com os ids para manter as marcas ao reimportar. */
  stages: TaskStage[];
  /** Ids das pessoas acompanhadas (nominal). */
  people: string[];
  dueKind: string;
  /** Como no CSV: `069; calendário; Doc01`. */
  origins: string;
  /** Data marcada "a definir". */
  datePending?: boolean;
  /** Cor no Calendário escolhida na ação do mês (null = a do responsável). */
  color?: string | null;
  /** `cancelada`, ou nula. */
  outcome?: string | null;
  outcomeNote?: string | null;
  outcomeOn?: string | null;
  /** A mesma ação no ano anterior. */
  continues?: string | null;
};
/** Complementos das Ações para exportar tudo e reimportar (plano, órgãos, áreas, espaços, marcas, presença). */
export type StateTasksExtra = {
  plans: { id: string; year: number; title: string; startsOn: string; status: string; notes: string | null }[];
  months: {
    year: number;
    month: string;
    serviceSectionId: string | null;
    notes: string | null;
    superSaturday?: string | null;
    /** Local de cada sábado do mês que tem um. */
    places?: Record<string, string>;
  }[];
  organizers: {
    id: string;
    name: string;
    short: string | null;
    external: boolean;
    commemorative: boolean;
    courses: boolean;
  }[];
  areas: {
    id: string;
    short: string;
    name: string;
    color: string | null;
    sectionId: string | null;
    members: string[];
    /** Membros automáticos (`dirigente` | `escotista`); null = a lista `members`. */
    membersFrom: string | null;
    /** Ordem dos membros automáticos (seção, Diretoria, Escotistas). */
    memberOrder?: string[];
    directorates: string[];
    alerts: string[];
  }[];
  spaces: { id: string; name: string; needsRequest: boolean; requestUrl: string | null }[];
  comments?: {
    id: string;
    taskId: string | null;
    eventId: string | null;
    parentId: string | null;
    associateId: string | null;
    /** Nulo = apagado, mantido por causa das respostas. */
    body: string | null;
    /** `aaaa-mm-ddThh:mm:ss`, no horário de Brasília. */
    createdAt: string;
    editedAt: string | null;
  }[];
  bookings: {
    id: string;
    /** Nulo = "Fora da sede". */
    spaceId: string | null;
    date: string;
    startsAt: string | null;
    endsAt: string | null;
    eventId: string | null;
    sectionId: string | null;
    areaId: string | null;
    status: string;
    notes: string | null;
  }[];
  checks: {
    taskId: string;
    period: string | null;
    stageId: string | null;
    sectionId: string | null;
    associateId: string | null;
    value: string | null;
    doneOn: string | null;
    note: string | null;
  }[];
};
/** Plano de Grupo (Doc 02): indicadores do grupo e as edições com indicadores e metas. */
export type StateGroupPlan = {
  indicators: {
    code: string;
    area: string;
    text: string;
    priority: number | null;
    edition: string | null;
    active: boolean;
  }[];
  plans: {
    id: string;
    startYear: number;
    status: string;
    indicators: {
      code: string;
      area: string;
      text: string;
      answer: string | null;
      situation: string | null;
    }[];
    goals: {
      id: string;
      statement: string;
      area: string | null;
      outcome: string | null;
      codes: string[];
      dueYear: number;
      verification: string | null;
      continues: string | null;
      results: { date: string; result: string; comment: string | null }[];
    }[];
    /** Versões guardadas, da mais antiga para a mais nova; `content` com as áreas por id. */
    versions?: { number: number; label: string; createdAt: string; content: PlanSnapshot }[];
  }[];
};
export const EMPTY_GROUP_PLAN: StateGroupPlan = { indicators: [], plans: [] };
export type StateTasks = {
  plans: { id: string; year: number }[];
  organizers: { id: string; name: string; short: string | null }[];
  areas: { id: string; short: string; name: string }[];
  adults: { id: string; name: string; nickname: string | null; active: boolean }[];
  indicators: string[];
  /** Código unido → o principal ("070" → "069"): são um indicador só. */
  mergedIndicators?: Record<string, string>;
  groupPlan?: StateGroupPlan;
  events: StateTaskEvent[];
  tasks: StateTask[];
  /** Vínculos guardados: texto da planilha (chave `nameKey`) → responsáveis ou "a definir". */
  aliases: StateResponsibleAlias[];
  extra?: StateTasksExtra;
};
/** Vínculo de um texto de responsável da planilha (`task_responsible_aliases`). */
export type StateResponsibleAlias = { key: string; source: string; refs: string[]; pending: boolean };
export const EMPTY_TASKS: StateTasks = {
  plans: [],
  organizers: [],
  areas: [],
  adults: [],
  indicators: [],
  events: [],
  tasks: [],
  aliases: [],
};

/** Frequência (071): marcas dos jovens, sábados sem atividade, lançamentos e marcas dos adultos. */
export type StateAttendance = {
  youth: { associateId: string; sectionId: string; day: string; mark: string }[];
  off: { sectionId: string; day: string }[];
  sessions: { id: string; day: string; label: string | null; position: number }[];
  adult: { sessionId: string; associateId: string; mark: string; note?: string | null }[];
  /** Período das atividades dos jovens por ano (`attendance_periods`). */
  periods?: { year: number; starts: string; ends: string }[];
  /** Destaque dos adultos (`attendance_settings.adult_highlight_pct`). */
  highlight?: number | null;
};
export const EMPTY_ATTENDANCE: StateAttendance = { youth: [], off: [], sessions: [], adult: [] };

/** Previsão de presença (`attendance_forecast_export`): todo lançamento, também os sem data, e as respostas. */
export type StateForecast = {
  sessions: { id: string; day: string | null; label: string | null; eventId: string | null; event: string | null }[];
  responses: { sessionId: string; associateId: string; mark: string; note: string | null; stale: boolean }[];
};
export const EMPTY_FORECAST: StateForecast = { sessions: [], responses: [] };

/** Plano de formação (só para quem lê a Formação). */
export type StateTraining = {
  profiles: { associateId: string; advisorId: string | null; notes: string | null }[];
  /** Na ordem de cada pessoa. */
  lines: { associateId: string; line: string; branch: string | null; completed: number; course: number }[];
  needs: {
    id: string;
    associateId: string;
    line: string | null;
    branch: string | null;
    level: number | null;
    title: string | null;
    month: string | null;
    done: boolean;
    doneOn: string | null;
    events: { id: string; title: string; reviewed: boolean }[];
  }[];
  courses: { id: string; title: string; startsOn: string; price: number | null }[];
  participations: { eventId: string; associateId: string; status: string; reason: string | null; funded: boolean }[];
};
export const EMPTY_TRAINING: StateTraining = { profiles: [], lines: [], needs: [], courses: [], participations: [] };

export type ImportState = {
  sections: StateSection[];
  patrols: StatePatrol[];
  people: StatePerson[];
  functions: StateFunction[];
  relatives: StateRelative[];
  links: StateLink[];
  items: StateItem[];
  statuses: StateStatus[];
  movements?: StateMovement[];
  life: StateLife;
  inventory: StateInventory;
  finance: StateFinance;
  /** Nomes de associados com exclusão pedida (quarentena, 018): não casam com ninguém, mas avisam quem os cadastraria de novo. */
  quarantined?: string[];
  /** Frequência; ausente = vazia. */
  attendance?: StateAttendance;
  forecast?: StateForecast;
  /** Formação; ausente = quem importa não a lê. */
  training?: StateTraining;
  /** Ações; ausente = quem importa não edita as Ações. */
  tasks?: StateTasks;
};

export const EMPTY_LIFE: StateLife = { periods: [], exclusions: [], events: [], stars: [], notes: {} };
export const EMPTY_INVENTORY: StateInventory = { locations: 0, materials: 0, lots: 0, units: 0, appMovements: 0 };
export const EMPTY_FINANCE: StateFinance = { categories: [], accounts: [], paymentMethods: [], entries: [] };
export const EMPTY_STATE: ImportState = {
  sections: [],
  patrols: [],
  people: [],
  functions: [],
  relatives: [],
  links: [],
  items: [],
  statuses: [],
  life: EMPTY_LIFE,
  inventory: EMPTY_INVENTORY,
  finance: EMPTY_FINANCE,
};
