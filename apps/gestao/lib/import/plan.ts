import { NEW_AREA_PREFIX } from "@/lib/import/task-responsibles";
import { FILL_COLORS, isFillColor } from "@geas/ui/lib/fill-colors";
import {
  planGroupIndicators,
  planGroupPlanGoals,
  planGroupPlanVersions,
  planGroupPlans,
} from "@/lib/import/plan-group-plan";
import {
  planTaskAreas,
  planTaskBookings,
  planTaskComments,
  planTaskChecks,
  planTaskOrganizers,
  planTaskPlan,
  planTaskSpaces,
} from "@/lib/import/plan-tasks-extra";
import {
  categoryPayload,
  planAccounts,
  planCategories,
  planDebts,
  planFeeConfig,
  planFeePeople,
  planFeeRecords,
  planPaymentMethods,
  planSaleItems,
} from "@/lib/import/plan-finance";
import {
  aliasRows,
  type ResponsibleAliasRow,
  type ResponsibleChoice,
  type ResponsibleForm,
} from "@/lib/import/task-responsibles";
import { isRemovalUrl } from "@/lib/associates/controls";
import { compareSections } from "@/lib/associates/model";
import {
  AUDIENCE_INITIAL_CHOICES,
  BRANCH_CHOICES,
  CONDITION_CHOICES,
  CONTROL_STATUS_CHOICES,
  DIRECTORATE_CHOICES,
  FILE_ORDER,
  FUNCTION_CHOICES,
  ITEM_KIND_CHOICES,
  KINSHIP_CHOICES,
  REGISTRATION_CHOICES,
  VALUE_KIND_CHOICES,
  type Choice,
  type FileKind,
} from "@/lib/import/contract";
import { countYear, type ReadFile, type ReadRow, type Values } from "@/lib/import/read";
import type {
  ImportState,
  StateCategory,
  StateFunction,
  StateItem,
  StateLink,
  StatePerson,
  StateStatus,
} from "@/lib/import/state";
import { cleanText, nameKey, parseControlCell, type ControlCell } from "@/lib/import/values";
import {
  planAdultAttendance,
  planAttendanceConfig,
  planAttendanceForecast,
  planYouthAttendance,
} from "@/lib/import/plan-attendance";
import { planTraining, planTrainingCourses, planTrainingNeeds } from "@/lib/import/plan-training";
import { planTaskEvents, planTasks, type PlannedTask, type PlannedTaskEvent } from "@/lib/import/plan-tasks";

/**
 * Plano da importação: compara cada linha lida com o que está no app (e com as linhas anteriores do mesmo envio) e
 * diz o que vai acontecer. As linhas válidas viram o `payload` enviado a `import_batch`, que aplica as mesmas regras
 * no banco (a pré-visualização não é confiável: o banco confere tudo de novo).
 */

export type RowAction = "nova" | "atualiza" | "igual" | "erro";
export type Change = { field: string; before: string; after: string };

export type PlannedRow = {
  line: number;
  action: RowAction;
  /** Quem ou o quê (ex.: nome da pessoa). */
  label: string;
  changes: Change[];
  errors: string[];
  warnings: string[];
};

export type PlannedFile = {
  kind: FileKind;
  name: string;
  rows: PlannedRow[];
  warnings: string[];
  /** Configurações que serão criadas (ex.: "Nova seção Tropa Tupã (escoteiro)"). */
  creations: string[];
  /** Linhas que vão para o banco (nova e atualiza). */
  payload: Record<string, unknown>[];
};

export type SectionChoice = { kind: "new"; name: string } | { kind: "existing"; id: string };
export type SectionSuggestion = {
  key: string;
  branch: string;
  name: string;
  existing: { id: string; name: string }[];
};

export type BatchPlan = {
  files: PlannedFile[];
  errors: string[];
  sectionSuggestions: SectionSuggestion[];
  /** Textos de responsável de acoes.csv que passaram pela conciliação (lista da prévia). */
  responsibles: ResponsibleForm[];
  /** Vínculos novos ou alterados, gravados no mesmo lote (`acoes-responsaveis`). */
  responsibleAliases: ResponsibleAliasRow[];
};

/** Rubrica conhecida durante o plano: do app ou criada por rubricas.csv do mesmo envio (sem `id`). */
export type CategoryRef = Omit<StateCategory, "id"> & { id?: string };

/** Item de controle conhecido durante o plano: do app ou criado por itens-controle.csv do mesmo envio. */
type ItemRef = Omit<StateItem, "id"> & { id?: string };

export type PlanOptions = {
  filhotes: boolean;
  today: string;
  sectionChoices?: Record<string, SectionChoice>;
  categoryChoices?: Record<string, string>;
  /** Conciliação dos responsáveis de acoes.csv: texto (`nameKey`) → áreas/adultos/seção de serviço ou a definir. */
  responsibleChoices?: Record<string, ResponsibleChoice>;
};

// Formatação para a pré-visualização ----------------------------------------------------------------------------------

export function showDate(iso: string | null | undefined) {
  if (!iso) return "";
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export function showChoice(choices: readonly Choice[], value: string | null | undefined) {
  if (!value) return "";
  return choices.find((choice) => choice.value === value)?.label ?? value;
}

const branchLabel = (value: string | null | undefined) => showChoice(BRANCH_CHOICES, value);

// Contexto do envio ---------------------------------------------------------------------------------------------------

/** Pessoa conhecida durante o plano: do app ou criada por uma linha anterior do envio. */
export type PersonRef = {
  id?: string;
  name: string;
  nickname?: string | null;
  birth: string | null;
  branch: string;
  active: boolean;
  line?: number;
};

/** Responsável conhecido durante o plano: do app ou criado por uma linha anterior do envio. */
export type RelativeRef = {
  id?: string;
  name: string;
  associateId: string | null;
  notes: string | null;
  line?: number;
  /** Jovens ligados por responsaveis.csv do envio (`PlanContext.personKey`): controle.csv acha o familiar novo por eles. */
  youths?: Set<string>;
};

type SectionRef = { id?: string; branch: string; name: string; active: boolean };
type PatrolRef = { id?: string; section: SectionRef; name: string; active: boolean };

export class PlanContext {
  readonly people: PersonRef[];
  readonly sections: SectionRef[];
  readonly patrols: PatrolRef[];
  readonly byId: Map<string, StatePerson>;
  readonly functions: StateFunction[];
  readonly relatives: RelativeRef[];
  readonly links: StateLink[];
  readonly items: ItemRef[];
  readonly statuses: StateStatus[];
  /** Materiais do inventário vistos em inventario-lotes.csv (nome comparável → controle). */
  readonly inventoryMaterials = new Map<string, { name: string; tracking: "lot" | "unit"; line: number }>();
  /** Rubricas do app e as criadas por rubricas.csv do envio (sem `id`). */
  readonly financeCategories: CategoryRef[];
  /** Contas e formas de pagamento (nome comparável → nome e se está ativa), com as criadas no envio. */
  readonly financeAccounts = new Map<string, { name: string; active: boolean }>();
  readonly financeMethods = new Map<string, { name: string; active: boolean }>();
  /** Ids de dívida conhecidos: do app, de dividas.csv e das linhas de dívida de lancamentos.csv. */
  readonly debtIds = new Set<string>();
  /** Ids de lançamento criados por lancamentos.csv do envio. */
  readonly entryIds = new Set<string>();
  /** Indicadores de indicadores.csv do envio (código → texto) e os de cada plano (`2027|059`; `2027|` = só o plano). */
  readonly indicatorCodes = new Set<string>();
  readonly indicatorTexts = new Map<string, { area: string; text: string }>();
  readonly groupPlanCodes = new Set<string>();
  /** Situação de cada ano em acoes-plano.csv do envio. */
  readonly planStatuses = new Map<number, string>();
  /** Metas de plano-metas.csv do envio que têm id. */
  readonly goalIds = new Set<string>();
  /** Meses de mensalidade marcados (`pessoa|AAAA-MM-01`), do app e de mensalidades.csv. */
  readonly feeMonths = new Set<string>();
  /** Ações de acoes.csv do envio, espaços de acoes-espacos.csv e siglas de acoes-areas.csv. */
  readonly plannedTasks: PlannedTask[] = [];
  readonly taskSpaces = new Set<string>();
  /** Áreas de acoes-areas.csv do envio (sigla comparável → sigla e nome). */
  readonly taskAreas = new Map<string, { short: string; name: string }>();
  /** Famílias de inventario-familias.csv (nome comparável → código e linha). */
  readonly inventoryFamilies = new Map<string, { code?: string; name: string; line: number }>();
  /** Nomes comparáveis de quem está em quarentena (018). */
  readonly quarantined: Set<string>;
  /** Eventos das Ações vistos em acoes-eventos.csv (acoes.csv do mesmo envio aponta para eles). */
  readonly plannedTaskEvents: PlannedTaskEvent[] = [];
  /** Textos de responsável de acoes.csv que passaram pela conciliação. */
  readonly responsibleForms = new Map<string, ResponsibleForm>();

  readonly sectionSuggestions = new Map<string, SectionSuggestion>();
  readonly sectionErrors = new Map<string, string>();
  private readonly sectionDestinations = new Map<string, string>();
  private readonly renamedSections = new Set<string>();

  constructor(
    readonly state: ImportState,
    readonly options: PlanOptions,
  ) {
    this.people = state.people.map((person) => ({
      id: person.id,
      name: person.name,
      nickname: person.nickname,
      birth: person.birth,
      branch: person.branch,
      active: person.active,
    }));
    this.functions = state.functions;
    this.relatives = state.relatives.map((relative) => ({ ...relative }));
    this.links = state.links;
    this.items = state.items.map((item) => ({ ...item, audiences: { ...item.audiences } }));
    this.statuses = state.statuses;
    this.sections = state.sections.map((section) => ({ ...section }));
    const sectionById = new Map(this.sections.map((section) => [section.id!, section]));
    this.patrols = state.patrols.flatMap((patrol) => {
      const section = sectionById.get(patrol.sectionId);
      return section ? [{ id: patrol.id, section, name: patrol.name, active: patrol.active }] : [];
    });
    this.byId = new Map(state.people.map((person) => [person.id, person]));
    this.quarantined = new Set((state.quarantined ?? []).map(nameKey));
    const finance = state.finance;
    this.financeCategories = finance.categories.map((category) => ({ ...category }));
    for (const account of finance.accounts)
      this.financeAccounts.set(nameKey(account.name), { name: account.name, active: account.active });
    for (const method of finance.paymentMethods)
      this.financeMethods.set(nameKey(method.name), { name: method.name, active: method.active });
    for (const debt of finance.debts ?? []) this.debtIds.add(debt.id);
    for (const record of finance.fees?.records ?? [])
      this.feeMonths.add(`${record.associateId}|${record.year}-${String(record.month).padStart(2, "0")}-01`);
  }

  /** Chave da pessoa nos índices do plano: o id, ou nome + nascimento de quem é criado no envio sem id. */
  personKey(person: PersonRef) {
    return person.id ?? `n:${nameKey(person.name)}|${person.birth ?? ""}`;
  }

  /**
   * Procura uma pessoa: pelo id; senão (sem id, ou id que não está no app) nome + nascimento; senão nome sem
   * nascimento, se só houver um candidato. Sem resultado: `{}`. Mais de um: `{ error }`. Quem pessoas.csv cria com o
   * id do arquivo entra em `people` com esse id, então os outros arquivos do envio o acham pelo id.
   */
  findPerson(id: unknown, name: unknown, birth: unknown): { person?: PersonRef; error?: string; byId?: boolean } {
    if (typeof id === "string") {
      const person = this.people.find((candidate) => candidate.id === id);
      // Id de outro banco (exportação de outro lugar): procura pelo nome, como sem id.
      if (person) return { person, byId: true };
    }
    if (typeof name !== "string") return {};
    const key = nameKey(name);
    const candidates = this.people.filter((candidate) => nameKey(candidate.name) === key);
    if (typeof birth === "string") {
      const exact = candidates.filter((candidate) => candidate.birth === birth);
      if (exact.length === 1) return { person: exact[0] };
      if (exact.length > 1) return { error: `há ${exact.length} pessoas "${name}" com o mesmo nascimento` };
      const undated = candidates.filter((candidate) => !candidate.birth);
      if (undated.length === 1 && candidates.length === 1) return { person: undated[0] };
      if (undated.length > 1)
        return { error: `há ${undated.length} pessoas "${name}" sem nascimento no app: informe o id` };
      return {};
    }
    if (candidates.length === 1) return { person: candidates[0] };
    if (candidates.length > 1)
      return { error: `há ${candidates.length} pessoas "${name}": informe o nascimento ou o id` };
    return {};
  }

  /** Seção só pelo nome (função de escotista): o ramo vem da seção. */
  findSectionByName(name: string): { section?: SectionRef; error?: string } {
    const source = nameKey(name);
    const aliases = [...this.sectionSuggestions.values()].filter((section) => nameKey(section.name) === source);
    const found = new Set(
      this.sections.filter((section) => section.branch !== "adulto" && nameKey(section.name) === source),
    );
    for (const alias of aliases) {
      const destination = this.sectionDestinations.get(alias.key);
      const section = destination ? this.findSection(alias.branch, destination) : undefined;
      if (section) found.add(section);
    }
    const matches = [...found];
    if (matches.length === 1) return { section: matches[0] };
    if (matches.length > 1) return { error: `há ${matches.length} seções "${name}" em ramos diferentes` };
    return { error: `seção "${name}" não cadastrada (cadastre em secoes.csv ou pessoas.csv)` };
  }

  findSection(branch: string, name: string) {
    return this.sections.find((section) => section.branch === branch && nameKey(section.name) === nameKey(name));
  }

  /** Resolve a seção informada no CSV. Seções já reconhecidas continuam com o nome do cadastro. */
  chooseSection(branch: string, source: string): string {
    const key = `${branch}|${nameKey(source)}`;
    const resolved = this.sectionDestinations.get(key);
    if (resolved !== undefined) return resolved;

    const choice = this.options.sectionChoices?.[key];
    const known = this.findSection(branch, source);
    if (!choice && known && !this.renamedSections.has(key)) return known.name;

    const existing = this.state.sections
      .filter((section) => section.branch === branch && section.active)
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    this.sectionSuggestions.set(key, { key, branch, name: source, existing });

    let destination = source;
    if (choice?.kind === "existing") {
      const match = existing.find((section) => section.id === choice.id);
      if (match) destination = match.name;
      else this.sectionErrors.set(key, `Escolha uma seção ativa do mesmo ramo para “${source}”.`);
    } else if (choice?.kind === "new") {
      const name = cleanText(choice.name);
      const conflict = this.findSection(branch, name);
      if (name.length < 2 || name.length > 60)
        this.sectionErrors.set(key, `Informe de 2 a 60 caracteres para a nova seção “${source}”.`);
      else if (conflict)
        this.sectionErrors.set(
          key,
          `Já existe uma seção “${name}” neste ramo ou ela será criada neste envio. Escolha outro nome ou uma seção existente.`,
        );
      else destination = name;
    } else if (this.renamedSections.has(key)) {
      this.sectionErrors.set(key, `Escolha outro nome para “${source}”. Outra seção do envio já usa esse nome.`);
    }

    if (choice?.kind === "new" && nameKey(destination) !== nameKey(source))
      this.renamedSections.add(`${branch}|${nameKey(destination)}`);
    this.sectionDestinations.set(key, destination);
    return destination;
  }

  mappedToExisting(branch: string, source: string) {
    return this.options.sectionChoices?.[`${branch}|${nameKey(source)}`]?.kind === "existing";
  }

  findPatrol(section: SectionRef, name: string) {
    return this.patrols.find((patrol) => patrol.section === section && nameKey(patrol.name) === nameKey(name));
  }

  /** Seção do ramo, criada no plano (e anotada em `creations`) se ainda não existir. */
  ensureSection(branch: string, name: string, creations: string[]): SectionRef {
    const found = this.findSection(branch, name);
    if (found) return found;
    const created = { branch, name, active: true };
    this.sections.push(created);
    creations.push(`Nova seção "${name}" (${branchLabel(branch)})`);
    return created;
  }

  ensurePatrol(section: SectionRef, name: string, creations: string[]): PatrolRef {
    const found = this.findPatrol(section, name);
    if (found) return found;
    const created = { section, name, active: true };
    this.patrols.push(created);
    creations.push(`Nova patrulha "${name}" em ${section.name}`);
    return created;
  }

  sectionName(id: string | null) {
    return id ? (this.sections.find((section) => section.id === id)?.name ?? "") : "";
  }

  patrolName(id: string | null) {
    return id ? (this.patrols.find((patrol) => patrol.id === id)?.name ?? "") : "";
  }
}

// Planos por arquivo --------------------------------------------------------------------------------------------------

type Planner = (file: ReadFile, ctx: PlanContext, batchErrors: string[]) => PlannedFile;

export function emptyPlan(file: ReadFile): PlannedFile {
  return { kind: file.kind, name: file.name, rows: [], warnings: [...file.warnings], creations: [], payload: [] };
}

export function errorRow(row: ReadRow, label: string, errors: string[]): PlannedRow {
  return { line: row.line, action: "erro", label, changes: [], errors, warnings: [] };
}

export const str = (values: Values, key: string) =>
  typeof values[key] === "string" ? (values[key] as string) : undefined;

function planSections(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const branch = str(row.values, "branch");
    const sectionName = str(row.values, "section");
    const patrolName = str(row.values, "patrol");
    const label = [sectionName, patrolName].filter(Boolean).join(" › ") || `linha ${row.line}`;
    const errors = [...row.errors];
    if (branch === "adulto") errors.push("adultos não têm seção");
    if (branch === "filhote" && !ctx.options.filhotes) errors.push("o ramo Filhote não está ligado");
    if (errors.length || !branch || !sectionName) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    const destination = ctx.chooseSection(branch, sectionName);
    const key = `${branch}|${nameKey(destination)}|${nameKey(patrolName ?? "")}`;
    if (seen.has(key)) {
      plan.rows.push(errorRow(row, label, [`repetida no arquivo (linha ${seen.get(key)})`]));
      continue;
    }
    seen.set(key, row.line);

    const active =
      !patrolName && ctx.mappedToExisting(branch, sectionName) ? undefined : (row.values.active as boolean | undefined);
    const creations: string[] = [];
    const section = ctx.ensureSection(branch, destination, creations);
    const target = patrolName ? ctx.ensurePatrol(section, patrolName, creations) : section;
    plan.creations.push(...creations);
    const changes: Change[] = [];
    if (active !== undefined && target.active !== active) {
      changes.push({ field: "ativa", before: target.active ? "sim" : "não", after: active ? "sim" : "não" });
      target.active = active;
    }
    const action: RowAction = creations.length ? "nova" : changes.length ? "atualiza" : "igual";
    plan.rows.push({
      line: row.line,
      action,
      label,
      changes,
      errors: [],
      warnings: destination !== sectionName ? [`Seção de destino: ${section.name}`] : [],
    });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        branch,
        section: section.name,
        ...(patrolName ? { patrol: patrolName } : {}),
        ...(active !== undefined ? { active } : {}),
      });
  }
  return plan;
}

const PERSON_FIELDS: { key: string; label: string; show: (value: string | null | undefined) => string }[] = [
  { key: "name", label: "nome", show: (value) => value ?? "" },
  { key: "nickname", label: "apelido", show: (value) => value ?? "" },
  { key: "birth", label: "nascimento", show: showDate },
  { key: "registration", label: "registro", show: (value) => showChoice(REGISTRATION_CHOICES, value) },
  { key: "joined", label: "entrada", show: showDate },
  { key: "promise", label: "promessa", show: showDate },
  { key: "notes", label: "observação", show: (value) => value ?? "" },
  { key: "transitionStarted", label: "transição iniciada", show: showDate },
  { key: "definitiveOn", label: "definitivo em", show: showDate },
];

function planPeople(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<PersonRef, number>();
  for (const row of file.rows) {
    const v = row.values;
    const name = str(v, "name") ?? "";
    const errors = [...row.errors];
    const warnings: string[] = [];
    const found = ctx.findPerson(v.id, name, v.birth);
    if (found.error) errors.push(found.error);
    const existing = found.person?.id ? ctx.byId.get(found.person.id) : undefined;
    if (found.person && seen.has(found.person)) errors.push(`mesma pessoa da linha ${seen.get(found.person)}`);
    if (typeof v.id === "string" && found.person && !found.byId)
      warnings.push("o id do arquivo não está no app: a pessoa foi achada pelo nome");
    if (!found.person && name && ctx.quarantined.has(nameKey(name))) {
      warnings.push(
        "há um cadastro com este nome na lista de exclusão (Associados › Configurações › Excluídos): se for a mesma pessoa, restaure-o em vez de cadastrar de novo",
      );
    }

    const branch = str(v, "branch") ?? existing?.branch;
    if (!existing && !found.person && !str(v, "branch") && !row.errors.some((error) => error.startsWith("ramo")))
      errors.push("ramo é obrigatório para cadastrar");
    if (branch === "filhote" && !ctx.options.filhotes) errors.push("o ramo Filhote não está ligado");
    const birth = str(v, "birth") ?? existing?.birth ?? null;
    for (const [key, label] of [
      ["birth", "nascimento"],
      ["joined", "entrada"],
      ["promise", "promessa"],
      ["left", "desligamento"],
    ] as const) {
      const date = str(v, key);
      if (date && date > ctx.options.today) errors.push(`${label} no futuro`);
    }
    const joined = str(v, "joined") ?? existing?.joined ?? null;
    const promise = str(v, "promise") ?? existing?.promise ?? null;
    const transition = str(v, "transitionStarted");
    if (transition && transition > ctx.options.today) errors.push("transição iniciada no futuro");
    if (transition && branch === "adulto") errors.push("adultos não têm transição de ramo");
    const definitiveOn = str(v, "definitiveOn");
    if (definitiveOn && definitiveOn > ctx.options.today) errors.push("definitivo em no futuro");
    if (definitiveOn && (str(v, "registration") ?? existing?.registration ?? "provisorio") !== "definitivo")
      errors.push("definitivo em só com registro definitivo");
    if (birth && promise && promise < birth) errors.push("promessa antes do nascimento");
    if (birth && joined && joined < birth) errors.push("entrada antes do nascimento");

    // Seção e patrulha: do arquivo, ou as atuais se o ramo não mudou.
    const branchChanged = !!existing && branch !== existing.branch;
    let sectionName =
      str(v, "section") ?? (branchChanged ? undefined : ctx.sectionName(existing?.sectionId ?? null) || undefined);
    let patrolName = str(v, "patrol");
    if (branch === "adulto" && str(v, "section")) errors.push("adultos não têm seção");
    if (branch === "adulto") {
      sectionName = undefined;
      patrolName = undefined;
    }
    if (patrolName && !sectionName) errors.push("patrulha sem seção");

    // Situação: desligar precisa de data; reingresso só pela ficha.
    const situation = str(v, "situation");
    const wasActive = existing?.active ?? !!found.person;
    if (situation === "desligado" && (wasActive || !found.person) && !str(v, "left"))
      errors.push("informe a data do desligamento (desligado em)");
    if (situation === "desligado" && !found.person && !str(v, "joined"))
      errors.push("informe a entrada de quem já está desligado");
    if (situation === "ativo" && existing && !existing.active)
      errors.push("reingresso só pela ficha do associado (Reingressar)");
    if (str(v, "left") && situation !== "desligado" && (!existing || existing.active))
      warnings.push("desligado em sem situação desligado: ignorado");
    const left = str(v, "left");
    if (left && joined && left < joined && situation === "desligado") errors.push("desligamento antes da entrada");
    if (situation === "desligado" && existing && !existing.active && left && left !== existing.left)
      warnings.push(`já está desligado (em ${showDate(existing.left)}): a data não muda`);

    const label = name || `linha ${row.line}`;
    if (errors.length || !branch) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }

    if (sectionName && str(v, "section")) sectionName = ctx.chooseSection(branch, sectionName);
    if (
      !patrolName &&
      !branchChanged &&
      sectionName &&
      nameKey(sectionName) === nameKey(ctx.sectionName(existing?.sectionId ?? null))
    ) {
      patrolName = ctx.patrolName(existing?.patrolId ?? null) || undefined;
    }

    const creations: string[] = [];
    const section = sectionName ? ctx.ensureSection(branch, sectionName, creations) : undefined;
    if (section && patrolName) ctx.ensurePatrol(section, patrolName, creations);
    plan.creations.push(...creations);

    const payload: Record<string, unknown> = { line: row.line, ...v, branch };
    delete payload.id;
    if (section) payload.section = section.name;
    else delete payload.section;
    if (patrolName) payload.patrol = patrolName;
    else delete payload.patrol;
    if (branch === "adulto" || !section) {
      payload.section = null;
      payload.patrol = null;
    } else if (!patrolName) payload.patrol = null;

    if (str(v, "situation") === "desligado" || (existing && !existing.active)) delete payload.transitionStarted;
    if (!found.person) {
      if (typeof v.id === "string") payload.presetId = v.id;
      const person: PersonRef = {
        ...(typeof v.id === "string" ? { id: v.id } : {}),
        name,
        nickname: str(v, "nickname") ?? null,
        birth: str(v, "birth") ?? null,
        branch,
        active: situation !== "desligado",
        line: row.line,
      };
      ctx.people.push(person);
      seen.set(person, row.line);
      const changes = [
        { field: "ramo", before: "", after: branchLabel(branch) },
        ...(section
          ? [{ field: "seção", before: "", after: [section.name, patrolName].filter(Boolean).join(" › ") }]
          : []),
        ...(situation === "desligado"
          ? [{ field: "situação", before: "", after: `desligado em ${showDate(left)}` }]
          : []),
      ];
      plan.rows.push({ line: row.line, action: "nova", label, changes, errors: [], warnings });
      plan.payload.push(payload);
      continue;
    }

    seen.set(found.person, row.line);
    if (!existing) {
      // Pessoa criada por uma linha anterior deste mesmo arquivo: já tratada acima como repetida.
      plan.rows.push(errorRow(row, label, [`mesma pessoa da linha ${found.person.line}`]));
      continue;
    }
    payload.id = existing.id;
    // Achada pelo nome, a grafia do app fica (só o id renomeia).
    if (!found.byId) payload.name = existing.name;
    const changes: Change[] = [];
    for (const field of PERSON_FIELDS) {
      if (field.key === "name" && !found.byId) continue;
      const after = field.key in payload ? str(v, field.key) : undefined;
      const before = existing[field.key as keyof StatePerson] as string | null;
      if (after !== undefined && after !== before)
        changes.push({ field: field.label, before: field.show(before), after: field.show(after) });
    }
    if (branch !== existing.branch)
      changes.push({ field: "ramo", before: branchLabel(existing.branch), after: branchLabel(branch) });
    const placeBefore = [ctx.sectionName(existing.sectionId), ctx.patrolName(existing.patrolId)]
      .filter(Boolean)
      .join(" › ");
    const placeAfter = [section?.name, patrolName].filter(Boolean).join(" › ");
    if (nameKey(placeBefore) !== nameKey(placeAfter))
      changes.push({ field: "seção", before: placeBefore, after: placeAfter });
    if (situation === "desligado" && existing.active)
      changes.push({ field: "situação", before: "ativo", after: `desligado em ${showDate(left)}` });
    if (branchChanged) warnings.push("mudança de ramo sem passagem: corrige o cadastro, sem histórico");
    const action: RowAction = changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings });
    if (action === "atualiza") plan.payload.push(payload);
  }
  return plan;
}

/** Pessoa citada em outro arquivo: precisa existir no app ou em pessoas.csv do mesmo envio. */
export function citedPerson(ctx: PlanContext, v: Values, errors: string[]): PersonRef | undefined {
  const found = ctx.findPerson(v.personId, v.person, v.personBirth);
  if (found.error) errors.push(found.error);
  else if (!found.person) errors.push(`"${str(v, "person") ?? ""}" não encontrada (cadastre em pessoas.csv)`);
  return found.person;
}

/** Identificação da pessoa no payload: o id, se já existe; senão nome e nascimento (criada no mesmo envio). */
export function personPayload(person: PersonRef): Record<string, unknown> {
  return person.id
    ? { personId: person.id }
    : { person: person.name, ...(person.birth ? { personBirth: person.birth } : {}) };
}

/** Evento citado pelo id: conhecido no app ou no envio. Quem não lê as Ações deixa a conferência para o banco. */
export const knownEvent = (ctx: PlanContext, id: string) =>
  !ctx.state.tasks ||
  ctx.state.tasks.events.some((event) => event.id === id) ||
  ctx.plannedTaskEvents.some((event) => event.id === id);

export const yesNo = (value: boolean) => (value ? "sim" : "não");

function planFunctions(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const person = citedPerson(ctx, v, errors);
    if (person && person.branch !== "adulto") errors.push("só adultos têm função");
    if (person && !person.active) errors.push("pessoa desligada: reingresse antes de importar a função");
    const kind = str(v, "kind");
    const sectionName = str(v, "section");
    if (kind === "escotista" && !sectionName) errors.push("escotista precisa da seção");
    if (kind && kind !== "escotista" && sectionName) errors.push("só a função de escotista tem seção");
    const section = sectionName && kind === "escotista" ? ctx.findSectionByName(sectionName) : undefined;
    if (section?.error) errors.push(section.error);
    if (v.elected === true && kind !== "dirigente") errors.push("só diretor é eleito");
    const started = str(v, "started");
    const ended = str(v, "ended");
    if (started && started > ctx.options.today) errors.push("início no futuro");
    if (ended && ended > ctx.options.today) errors.push("fim no futuro");
    if (started && ended && ended < started) errors.push("fim antes do início");
    const kindLabel = showChoice(FUNCTION_CHOICES, kind);
    const label = `${person?.name ?? str(v, "person") ?? ""} · ${kindLabel}${section?.section ? ` (${section.section.name})` : ""}`;
    const key = person
      ? `${person.id ?? `#${person.line}`}|${kind}|${section?.section?.name ?? ""}|${started ?? ""}`
      : "";
    if (key && seen.has(key)) errors.push(`mesma função da linha ${seen.get(key)}`);
    if (errors.length || !person || !kind) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);

    const sectionId = section?.section?.id ?? null;
    const candidates =
      person.id && (!section?.section || sectionId)
        ? ctx.functions.filter((f) => f.associateId === person.id && f.kind === kind && f.sectionId === sectionId)
        : [];
    // Com início: o mesmo início (ou a única sem início). Sem início: o mesmo fim (vazio = a vigente), ou a única.
    const only = <T>(list: T[]) => (list.length === 1 ? list[0] : undefined);
    const match = started
      ? (candidates.find((f) => f.started === started) ?? only(candidates.filter((f) => !f.started)))
      : (only(candidates.filter((f) => (ended ? f.ended === ended : !f.ended))) ?? only(candidates));
    const payload: Record<string, unknown> = {
      line: row.line,
      ...v,
      ...(section?.section ? { section: section.section.name } : {}),
    };
    delete payload.person;
    delete payload.personBirth;
    delete payload.personId;
    Object.assign(payload, personPayload(person));

    if (!match) {
      if (!ended && candidates.some((f) => !f.ended && (f.title ?? "") === (str(v, "title") ?? ""))) {
        plan.rows.push(
          errorRow(row, label, [
            "a pessoa já tem esta função vigente com outro início: informe o mesmo início ou encerre a atual",
          ]),
        );
        continue;
      }
      const changes: Change[] = [
        ...(str(v, "title") ? [{ field: "cargo", before: "", after: str(v, "title")! }] : []),
        ...(started ? [{ field: "início", before: "", after: showDate(started) }] : []),
        ...(ended ? [{ field: "fim", before: "", after: showDate(ended) }] : []),
        ...(v.elected === true ? [{ field: "eleito", before: "", after: "sim" }] : []),
      ];
      plan.rows.push({ line: row.line, action: "nova", label, changes, errors: [], warnings: [] });
      plan.payload.push(payload);
      continue;
    }
    payload.functionId = match.id;
    const changes: Change[] = [];
    if (str(v, "title") !== undefined && str(v, "title") !== (match.title ?? undefined))
      changes.push({ field: "cargo", before: match.title ?? "", after: str(v, "title")! });
    if (started && started !== match.started)
      changes.push({ field: "início", before: showDate(match.started), after: showDate(started) });
    if (ended && ended !== match.ended)
      changes.push({ field: "fim", before: showDate(match.ended), after: showDate(ended) });
    if (typeof v.elected === "boolean" && v.elected !== match.elected)
      changes.push({ field: "eleito", before: yesNo(match.elected), after: yesNo(v.elected) });
    const action: RowAction = changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action === "atualiza") plan.payload.push(payload);
  }
  return plan;
}

function planRelatives(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  // um único responsável financeiro por jovem (069): duas linhas "financeiro = sim" do mesmo jovem é erro
  const financialLine = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const warnings: string[] = [];
    const youth = citedPerson(ctx, v, errors);
    if (youth && youth.branch === "adulto") errors.push("só jovens têm vínculos familiares");
    if (youth && v.financial === true) {
      const youthKey = youth.id ?? `#${youth.line}`;
      const other = financialLine.get(youthKey);
      if (other !== undefined) errors.push(`só um responsável financeiro por jovem (já marcado na linha ${other})`);
      else financialLine.set(youthKey, row.line);
    }
    const name = str(v, "relative") ?? "";
    const kinship = str(v, "kinship");
    const note = str(v, "kinshipNote");

    let relativeAssociate: PersonRef | undefined;
    if (str(v, "relativeAssociate")) {
      const found = ctx.findPerson(undefined, str(v, "relativeAssociate"), undefined);
      if (found.error) errors.push(`associado do familiar: ${found.error}`);
      else if (!found.person) errors.push(`associado "${str(v, "relativeAssociate")}" não encontrado`);
      relativeAssociate = found.person;
      if (relativeAssociate && youth && relativeAssociate === youth)
        errors.push("o jovem não pode ser vinculado a si mesmo como familiar");
    }

    const sameName = ctx.relatives.filter((relative) => nameKey(relative.name) === nameKey(name));
    if (sameName.length > 1) errors.push(`há ${sameName.length} familiares "${name}" no app`);
    let relative = sameName.length === 1 ? sameName[0] : undefined;
    if (!relative && relativeAssociate?.id)
      relative = ctx.relatives.find((r) => r.associateId === relativeAssociate!.id);

    const link =
      youth?.id && relative?.id
        ? ctx.links.find((l) => l.associateId === youth.id && l.relativeId === relative!.id)
        : undefined;
    if (kinship === "outro" && !note && !(link?.kinship === "outro" && link.kinshipNote))
      errors.push("parentesco outro: informe a descrição (ex.: avó, tia)");
    const label = `${youth?.name ?? str(v, "person") ?? ""} › ${name}`;
    const key = youth ? `${youth.id ?? `#${youth.line}`}|${relative?.id ?? nameKey(name)}` : "";
    if (key && seen.has(key)) errors.push(`mesmo vínculo da linha ${seen.get(key)}`);
    if (errors.length || !youth || !kinship) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);

    const payload: Record<string, unknown> = { line: row.line, ...v };
    delete payload.person;
    delete payload.personBirth;
    delete payload.personId;
    Object.assign(payload, personPayload(youth));
    if (relative?.id) payload.relativeId = relative.id;
    if (relativeAssociate?.id) payload.relativeAssociateId = relativeAssociate.id;

    const changes: Change[] = [];
    if (!relative) {
      relative = { name, associateId: relativeAssociate?.id ?? null, notes: str(v, "notes") ?? null, line: row.line };
      ctx.relatives.push(relative);
      changes.push({
        field: "familiar",
        before: "",
        after: `novo${relativeAssociate ? ` (associado ${relativeAssociate.name})` : ""}`,
      });
    } else {
      const others = relative.id
        ? new Set(
            ctx.links
              .filter((l) => l.relativeId === relative!.id && l.associateId !== youth.id)
              .map((l) => l.associateId),
          ).size
        : 0;
      if (!link && (others > 0 || relative.line))
        warnings.push(
          `familiar já cadastrado com este nome${others ? ` (ligado a ${others} jovem${others > 1 ? "ns" : ""})` : ""}: o mesmo cadastro fica compartilhado`,
        );
      if (str(v, "notes") !== undefined && str(v, "notes") !== (relative.notes ?? undefined))
        changes.push({ field: "observação", before: relative.notes ?? "", after: str(v, "notes")! });
      if (relativeAssociate?.id && relativeAssociate.id !== relative.associateId)
        changes.push({
          field: "associado",
          before: relative.associateId ? (ctx.byId.get(relative.associateId)?.name ?? "") : "",
          after: relativeAssociate.name,
        });
    }
    (relative.youths ??= new Set()).add(ctx.personKey(youth));
    if (!link) {
      changes.push({
        field: "parentesco",
        before: "",
        after: [showChoice(KINSHIP_CHOICES, kinship), note].filter(Boolean).join(": "),
      });
      if (v.legal === true) changes.push({ field: "legal", before: "", after: "sim" });
      if (v.financial === true) changes.push({ field: "financeiro", before: "", after: "sim" });
      plan.rows.push({ line: row.line, action: "nova", label, changes, errors: [], warnings });
      plan.payload.push(payload);
      continue;
    }
    payload.linkId = link.id;
    if (kinship !== link.kinship || (note !== undefined && note !== (link.kinshipNote ?? undefined))) {
      changes.push({
        field: "parentesco",
        before: [showChoice(KINSHIP_CHOICES, link.kinship), link.kinshipNote].filter(Boolean).join(": "),
        after: [showChoice(KINSHIP_CHOICES, kinship), note ?? (kinship === link.kinship ? link.kinshipNote : null)]
          .filter(Boolean)
          .join(": "),
      });
    }
    if (typeof v.legal === "boolean" && v.legal !== link.legal)
      changes.push({ field: "legal", before: yesNo(link.legal), after: yesNo(v.legal) });
    if (typeof v.financial === "boolean" && v.financial !== link.financial)
      changes.push({ field: "financeiro", before: yesNo(link.financial), after: yesNo(v.financial) });
    const action: RowAction = changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings });
    if (action === "atualiza") plan.payload.push(payload);
  }
  return plan;
}

const AUDIENCES = ["jovem", "adulto", "responsavel"] as const;
const AUDIENCE_LABEL: Record<string, string> = { jovem: "jovem", adulto: "adulto", responsavel: "familiar" };
const initialLabel = (value: string | null | undefined) =>
  value === undefined ? "não" : value === null ? "sim" : showChoice(AUDIENCE_INITIAL_CHOICES, value);

function planItems(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const name = str(v, "name") ?? "";
    const key = nameKey(name);
    if (seen.has(key)) errors.push(`mesmo item da linha ${seen.get(key)}`);
    const existing = ctx.items.find((item) => nameKey(item.name) === key);
    if (!existing && !str(v, "directorate")) errors.push("diretoria é obrigatória para criar");
    if (!existing && !str(v, "kind")) errors.push("tipo é obrigatório para criar");
    const audiences: Record<string, string | null> = { ...(existing?.audiences ?? {}) };
    for (const audience of AUDIENCES) {
      const value = str(v, audience);
      if (value === undefined) continue;
      if (value === "nao_aplica") delete audiences[audience];
      else audiences[audience] = value === "sim" ? null : value;
    }
    if (!Object.keys(audiences).length) errors.push("o item precisa valer para jovem, adulto ou familiar");
    const removalUrl = str(v, "removalUrl");
    if (removalUrl && !isRemovalUrl(removalUrl))
      errors.push("link para remover: use um endereço começando com https://");
    if (errors.length) {
      plan.rows.push(errorRow(row, name, errors));
      continue;
    }
    seen.set(key, row.line);

    const payload: Record<string, unknown> = {
      line: row.line,
      ...v,
      audiences: AUDIENCES.filter((a) => a in audiences).map((a) => ({ audience: a, initial_status: audiences[a] })),
    };
    if (!existing) {
      const item: ItemRef = {
        name,
        kind: str(v, "kind")!,
        directorate: str(v, "directorate")!,
        valueKind: str(v, "valueKind") ?? "situacao",
        validityMonths: (v.validityMonths as number | undefined) ?? null,
        removeOnLeave: (v.removeOnLeave as boolean | undefined) ?? false,
        removalHint: str(v, "removalHint") ?? null,
        removalUrl: removalUrl ?? null,
        active: (v.active as boolean | undefined) ?? true,
        audiences,
      };
      ctx.items.push(item);
      const changes: Change[] = [
        { field: "diretoria", before: "", after: showChoice(DIRECTORATE_CHOICES, item.directorate) },
        {
          field: "tipo",
          before: "",
          after: `${showChoice(ITEM_KIND_CHOICES, item.kind)} (${showChoice(VALUE_KIND_CHOICES, item.valueKind)})`,
        },
        {
          field: "público",
          before: "",
          after: Object.keys(audiences)
            .map((a) => `${AUDIENCE_LABEL[a]}: ${initialLabel(audiences[a])}`)
            .join(", "),
        },
      ];
      plan.rows.push({ line: row.line, action: "nova", label: name, changes, errors: [], warnings: [] });
      plan.payload.push(payload);
      continue;
    }
    if (existing.id) payload.itemId = existing.id;
    const changes: Change[] = [];
    const compare = (field: string, before: string, after: string | undefined) => {
      if (after !== undefined && after !== before) changes.push({ field, before, after });
    };
    compare(
      "diretoria",
      showChoice(DIRECTORATE_CHOICES, existing.directorate),
      str(v, "directorate") && showChoice(DIRECTORATE_CHOICES, str(v, "directorate")),
    );
    compare(
      "tipo",
      showChoice(ITEM_KIND_CHOICES, existing.kind),
      str(v, "kind") && showChoice(ITEM_KIND_CHOICES, str(v, "kind")),
    );
    compare(
      "valor",
      showChoice(VALUE_KIND_CHOICES, existing.valueKind),
      str(v, "valueKind") && showChoice(VALUE_KIND_CHOICES, str(v, "valueKind")),
    );
    compare("validade meses", existing.validityMonths?.toString() ?? "", v.validityMonths?.toString());
    compare(
      "remover no desligamento",
      yesNo(existing.removeOnLeave),
      typeof v.removeOnLeave === "boolean" ? yesNo(v.removeOnLeave) : undefined,
    );
    compare("como remover", existing.removalHint ?? "", str(v, "removalHint"));
    compare("link para remover", existing.removalUrl ?? "", removalUrl);
    for (const audience of AUDIENCES)
      compare(
        AUDIENCE_LABEL[audience]!,
        initialLabel(existing.audiences[audience]),
        str(v, audience) !== undefined ? initialLabel(audiences[audience]) : undefined,
      );
    compare("ordem", existing.position?.toString() ?? "", v.position?.toString());
    compare("ativo", yesNo(existing.active), typeof v.active === "boolean" ? yesNo(v.active) : undefined);
    const warnings =
      existing.active || typeof v.active === "boolean"
        ? []
        : ["item desativado: continua desativado (reative em Configurações › Itens ou com ativo = sim)"];
    existing.audiences = audiences;
    if (str(v, "valueKind")) existing.valueKind = str(v, "valueKind")!;
    const action: RowAction = changes.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label: existing.name, changes, errors: [], warnings });
    if (action === "atualiza") plan.payload.push(payload);
  }
  return plan;
}

function showCell(cell: ControlCell | StateStatus | undefined, valueKind: string) {
  if (!cell) return "";
  const parts = [
    valueKind === "ano" && cell.year ? String(cell.year) : "",
    valueKind === "data" && cell.validUntil ? showDate(cell.validUntil) : "",
    valueKind === "data_registro" && cell.status === "ok" && cell.statusDate ? showDate(cell.statusDate) : "",
    valueKind === "data_etapa" && cell.status === "pendente" && cell.statusDate ? showDate(cell.statusDate) : "",
    cell.status &&
    !(
      (valueKind === "ano" && cell.year) ||
      (valueKind === "data" && cell.validUntil) ||
      (valueKind === "data_registro" && cell.status === "ok" && cell.statusDate) ||
      (valueKind === "data_etapa" && cell.status === "pendente" && cell.statusDate)
    )
      ? showChoice(CONTROL_STATUS_CHOICES, cell.status)
      : "",
    cell.statusDate ? `em ${showDate(cell.statusDate)}` : "",
  ].filter(Boolean);
  return parts.join(" ") + (cell.note ? ` - ${cell.note}` : "");
}

function planControls(file: ReadFile, ctx: PlanContext, batchErrors: string[]): PlannedFile {
  const plan = emptyPlan(file);
  const columns = new Map<string, ItemRef>();
  for (const header of file.dynamicColumns) {
    const item = ctx.items.find((candidate) => nameKey(candidate.name) === nameKey(header));
    if (item) columns.set(header, item);
    else
      batchErrors.push(
        `${file.name}: a coluna "${header}" não é item de controle (confira o nome em Configurações › Itens ou cadastre em itens-controle.csv).`,
      );
  }
  for (const item of new Set(columns.values()))
    if (!item.active) plan.warnings.push(`O item "${item.name}" está desativado: as células dele dão erro.`);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const audience = str(v, "audience");
    let target: { associateId?: string; relativeId?: string; person?: PersonRef; relativeName?: string } | undefined;
    let label = str(v, "person") ?? "";
    if (audience === "responsavel") {
      const youthName = str(v, "youth");
      const name = str(v, "person") ?? "";
      let youth: PersonRef | undefined;
      if (youthName) {
        const found = ctx.findPerson(undefined, youthName, v.youthBirth);
        if (found.error) errors.push(`jovem: ${found.error}`);
        else if (!found.person) errors.push(`jovem "${youthName}" não encontrado`);
        youth = found.person;
      }
      const linked = youth?.id
        ? new Set(ctx.links.filter((l) => l.associateId === youth!.id).map((l) => l.relativeId))
        : undefined;
      const candidates = ctx.relatives.filter(
        (r) =>
          nameKey(r.name) === nameKey(name) &&
          (!linked ||
            (r.id && linked.has(r.id)) ||
            (!r.id && youth && !youth.id) ||
            (youth && r.youths?.has(ctx.personKey(youth)))),
      );
      if (candidates.length > 1) errors.push(`há ${candidates.length} familiares "${name}": informe o jovem`);
      else if (!candidates.length)
        errors.push(
          `familiar "${name}" não encontrado${youthName ? ` entre os de ${youthName}` : ""} (cadastre em responsaveis.csv)`,
        );
      const relative = candidates.length === 1 ? candidates[0] : undefined;
      target = relative ? { relativeId: relative.id, relativeName: relative.name } : undefined;
      label = `${name}${youthName ? ` (familiar de ${youthName})` : ""}`;
      if (relative && !relative.id) target = { relativeName: relative.name };
      if (target && youth && !youth.id) Object.assign(target, { person: youth });
    } else if (audience) {
      const person = citedPerson(ctx, v, errors);
      if (person && (person.branch === "adulto" ? "adulto" : "jovem") !== audience)
        errors.push(`público ${AUDIENCE_LABEL[audience]}, mas é ${person.branch === "adulto" ? "adulto" : "jovem"}`);
      target = person ? { associateId: person.id, person } : undefined;
      label = person?.name ?? label;
    }
    const key = target
      ? (target.associateId ?? target.relativeId ?? `${target.relativeName}|${target.person?.name}`)
      : "";
    if (key && seen.has(key)) errors.push(`mesma pessoa da linha ${seen.get(key)}`);

    const cells: Record<string, unknown>[] = [];
    const changes: Change[] = [];
    for (const [header, raw] of Object.entries(row.dynamic)) {
      const item = columns.get(header);
      if (!item) continue;
      const pioneer = audience === "jovem" && target?.person?.branch === "pioneiro" && !("jovem" in item.audiences);
      if (audience && !pioneer && !(audience in item.audiences)) {
        errors.push(`${item.name}: não se aplica a ${AUDIENCE_LABEL[audience]}`);
        continue;
      }
      if (!item.active) {
        errors.push(`${item.name}: item desativado`);
        continue;
      }
      const parsed = parseControlCell(raw, item.valueKind, CONTROL_STATUS_CHOICES);
      if (parsed.error !== undefined) {
        errors.push(`${item.name}: ${parsed.error}`);
        continue;
      }
      const cell: ControlCell = parsed.value;
      // início de estágio pendente pode estar marcado para depois, como na tela
      const scheduled = item.valueKind === "data_etapa" && cell.status === "pendente";
      if (cell.statusDate && cell.statusDate > ctx.options.today && !scheduled) {
        errors.push(`${item.name}: data no futuro`);
        continue;
      }
      const current =
        item.id && (target?.associateId || target?.relativeId)
          ? ctx.statuses.find(
              (s) =>
                s.itemId === item.id &&
                (target!.associateId ? s.associateId === target!.associateId : s.relativeId === target!.relativeId),
            )
          : undefined;
      if (cell.clear) {
        // sem situação: apaga a que houver; pessoa nova ainda ganha a inicial ao ser cadastrada
        // sem situação no app: nada a apagar (pessoa que só vai ser criada ganha a inicial: apaga depois)
        const known = target?.associateId
          ? ctx.state.people.some((p) => p.id === target!.associateId)
          : !!target?.relativeId && ctx.state.relatives.some((r) => r.id === target!.relativeId);
        if (!current && known) continue;
        changes.push({ field: item.name, before: showCell(current, item.valueKind), after: "vazio" });
        cells.push({ item: item.name, ...(item.id ? { itemId: item.id } : {}), clear: true });
        continue;
      }
      const status = cell.status ?? "ok";
      const same =
        current &&
        current.status === status &&
        (cell.year === undefined || cell.year === current.year) &&
        (cell.validUntil === undefined || cell.validUntil === current.validUntil) &&
        (cell.statusDate === undefined || cell.statusDate === current.statusDate) &&
        (cell.note === undefined || cell.note === current.note);
      if (same) continue;
      changes.push({
        field: item.name,
        before: showCell(current, item.valueKind),
        after: showCell({ ...cell, status }, item.valueKind),
      });
      cells.push({ item: item.name, ...(item.id ? { itemId: item.id } : {}), ...cell });
    }
    if (errors.length || !target || !audience) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const action: RowAction = cells.length ? "atualiza" : "igual";
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (!cells.length) continue;
    const payload: Record<string, unknown> = { line: row.line, audience, cells };
    if (audience === "responsavel") {
      if (target.relativeId) payload.relativeId = target.relativeId;
      else
        Object.assign(payload, {
          relative: target.relativeName,
          ...(target.person ? { youth: target.person.name, youthBirth: target.person.birth } : {}),
        });
    } else Object.assign(payload, personPayload(target.person!));
    plan.payload.push(payload);
  }
  return plan;
}

// movimentacoes.csv -------------------------------------------------------------------------------------------------

function planMovements(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  type Entry = { row: ReadRow; errors: string[]; fact: { date: string; kind: string; reason: string | null } };
  const byPerson = new Map<PersonRef, Entry[]>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const person = citedPerson(ctx, v, errors);
    const date = str(v, "date");
    const kind = str(v, "kind");
    if (date && date > ctx.options.today) errors.push("data no futuro");
    if (!person || !date || !kind) {
      plan.rows.push(errorRow(row, str(v, "person") ?? "", errors.length ? errors : ["linha incompleta"]));
      continue;
    }
    byPerson.set(person, [
      ...(byPerson.get(person) ?? []),
      { row, errors, fact: { date, kind, reason: str(v, "reason") ?? null } },
    ]);
  }
  const label = (person: PersonRef, fact: Entry["fact"]) =>
    `${person.name} · ${fact.kind === "saida" ? "saída" : "entrada"} ${showDate(fact.date)}`;
  for (const [person, entries] of byPerson) {
    // na ordem das datas; no mesmo dia, a ordem do arquivo
    const sorted = entries
      .map((e, index) => ({ e, index }))
      .sort((a, b) => a.e.fact.date.localeCompare(b.e.fact.date) || a.index - b.index);
    sorted.forEach(({ e }, index) => {
      const expected = index % 2 === 0 ? "entrada" : "saida";
      if (e.fact.kind !== expected)
        e.errors.push(
          index === 0 ? "a primeira linha da pessoa é uma entrada" : "entrada e saída precisam se alternar",
        );
    });
    const failed = entries.find((e) => e.errors.length);
    if (failed) {
      for (const e of entries)
        plan.rows.push(
          errorRow(
            e.row,
            label(person, e.fact),
            e.errors.length ? e.errors : [`${person.name} fica de fora: corrija a linha ${failed.row.line}`],
          ),
        );
      continue;
    }
    const facts = sorted.map(({ e }) => e.fact);
    const current = person.id
      ? (ctx.state.movements ?? [])
          .filter((m) => m.associateId === person.id)
          .map((m) => ({ date: m.date, kind: m.kind, reason: m.reason }))
      : [];
    const same = JSON.stringify(facts) === JSON.stringify(current);
    sorted.forEach(({ e }, index) =>
      plan.rows.push({
        line: e.row.line,
        action: same ? "igual" : current.length ? "atualiza" : "nova",
        label: label(person, e.fact),
        changes: [],
        errors: [],
        warnings:
          !same && index === 0 && current.length
            ? [`substitui ${current.length} entrada(s) e saída(s) de ${person.name} no app`]
            : [],
      }),
    );
    if (!same) plan.payload.push({ line: sorted[0]!.e.row.line, ...personPayload(person), movements: facts });
  }
  plan.rows.sort((a, b) => a.line - b.line);
  return plan;
}

type LifeKind = "periodo" | "exclusao" | "evento" | "estrela" | "anotacao";
const LIFE_LABEL: Record<LifeKind, [string, string]> = {
  periodo: ["período", "períodos"],
  exclusao: ["exclusão", "exclusões"],
  evento: ["evento", "eventos"],
  estrela: ["estrela", "estrelas"],
  anotacao: ["anotação", "anotações"],
};
const LIFE_KEY: Record<LifeKind, string> = {
  periodo: "periods",
  exclusao: "exclusions",
  evento: "events",
  estrela: "stars",
  anotacao: "notes",
};

/** Fatos de um tipo, comparáveis (ordem e grafia normalizadas). */
const sameFacts = (a: unknown[], b: unknown[]) => JSON.stringify(a) === JSON.stringify(b);

function planLife(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  type Entry = {
    person: PersonRef;
    rows: { row: ReadRow; kind: LifeKind; errors: string[]; label: string; fact: Record<string, unknown> }[];
  };
  const byPerson = new Map<PersonRef, Entry>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const person = citedPerson(ctx, v, errors);
    const kind = str(v, "kind") as LifeKind | undefined;
    const fact: Record<string, unknown> = {};
    let label = "";
    const start = str(v, "start");
    const end = str(v, "end");
    if (kind === "periodo") {
      const branch = str(v, "branch");
      if (!branch) errors.push("período sem ramo");
      if (!start) errors.push("período sem início");
      if (start && end && end <= start) errors.push("fim antes do início");
      if (start && start > ctx.options.today) errors.push("início no futuro");
      if (end && end > ctx.options.today) errors.push("fim no futuro (deixe vazio enquanto vigente)");
      Object.assign(fact, { branch, started_on: start, ended_on: end ?? null, place: str(v, "place") ?? null });
      // origem só quando a coluna vem: sem ela, o período entra como planilha e a comparação a ignora
      if (str(v, "source")) fact.source = str(v, "source");
      label = `${showChoice(BRANCH_CHOICES, branch)} ${showDate(start)} – ${end ? showDate(end) : "vigente"}${str(v, "place") ? ` (${str(v, "place")})` : ""}`;
    } else if (kind === "exclusao") {
      const reason = str(v, "reason");
      if (!start || !end) errors.push("exclusão precisa de início e fim");
      if (!reason) errors.push("exclusão sem motivo");
      if (start && end && end <= start) errors.push("fim antes do início");
      if (reason === "outro" && !str(v, "description")) errors.push("motivo outro: descreva na descrição");
      if (reason === "licenca" && start && end && (Date.parse(end) - Date.parse(start)) / 86400000 <= 60)
        errors.push("licença só conta acima de 60 dias");
      Object.assign(fact, { started_on: start, ended_on: end, reason, note: str(v, "description") ?? null });
      label = `exclusão ${showDate(start)} – ${showDate(end)}`;
    } else if (kind === "evento") {
      if (!str(v, "date")) errors.push("evento sem data");
      if (!str(v, "title")) errors.push("evento sem título");
      if (str(v, "date") && str(v, "date")! > ctx.options.today) errors.push("data no futuro");
      Object.assign(fact, { date: str(v, "date"), title: str(v, "title"), description: str(v, "description") ?? null });
      label = `${showDate(str(v, "date"))} ${str(v, "title") ?? ""}`;
    } else if (kind === "estrela") {
      if (typeof v.star !== "number") errors.push("informe o número da estrela");
      if (!str(v, "branch") && !str(v, "delivered")) errors.push("estrela sem entrega nem ramo: nada a registrar");
      if (str(v, "delivered") && str(v, "delivered")! > ctx.options.today) errors.push("entrega no futuro");
      Object.assign(fact, { star: v.star, branch: str(v, "branch") ?? null, delivered: str(v, "delivered") ?? null });
      label = `estrela ${v.star ?? "?"}${str(v, "delivered") ? ` entregue em ${showDate(str(v, "delivered"))}` : ""}`;
    } else if (kind === "anotacao") {
      if (!str(v, "description")) errors.push("anotação sem texto (coluna descrição)");
      fact.text = str(v, "description");
      label = `anotação`;
    }
    if (!person || !kind) {
      plan.rows.push(errorRow(row, str(v, "person") ?? "", errors));
      continue;
    }
    const entry = byPerson.get(person) ?? { person, rows: [] };
    byPerson.set(person, entry);
    entry.rows.push({ row, kind, errors, label: `${person.name} · ${label}`, fact });
  }

  for (const { person, rows } of byPerson.values()) {
    // Sobreposição e vigente único, entre os períodos do arquivo.
    const periods = rows
      .filter((r) => r.kind === "periodo" && !r.errors.length)
      .sort((a, b) => String(a.fact.started_on).localeCompare(String(b.fact.started_on)));
    for (let i = 1; i < periods.length; i++) {
      const previous = periods[i - 1]!;
      if (!previous.fact.ended_on || String(previous.fact.ended_on) > String(periods[i]!.fact.started_on))
        periods[i]!.errors.push(`sobrepõe o período da linha ${previous.row.line}`);
    }
    const exclusions = rows
      .filter((r) => r.kind === "exclusao" && !r.errors.length)
      .sort((a, b) => String(a.fact.started_on).localeCompare(String(b.fact.started_on)));
    for (let i = 1; i < exclusions.length; i++) {
      if (String(exclusions[i - 1]!.fact.ended_on) > String(exclusions[i]!.fact.started_on))
        exclusions[i]!.errors.push(`sobrepõe a exclusão da linha ${exclusions[i - 1]!.row.line}`);
    }
    const stars = new Map<number, number>();
    for (const r of rows.filter((x) => x.kind === "estrela")) {
      const star = r.fact.star as number;
      if (stars.has(star)) r.errors.push(`estrela ${star} repetida (linha ${stars.get(star)})`);
      else stars.set(star, r.row.line);
    }

    const failed = rows.find((r) => r.errors.length);
    if (failed) {
      for (const r of rows)
        plan.rows.push(
          errorRow(
            r.row,
            r.label,
            r.errors.length ? r.errors : [`${person.name} fica de fora: corrija a linha ${failed.row.line}`],
          ),
        );
      continue;
    }

    const current = {
      periodo: person.id
        ? ctx.state.life.periods
            .filter((p) => p.associateId === person.id)
            .map((p) => ({
              branch: p.branch,
              started_on: p.started,
              ended_on: p.ended,
              place: p.place,
              source: p.source,
            }))
        : [],
      exclusao: person.id
        ? ctx.state.life.exclusions
            .filter((e) => e.associateId === person.id)
            .map((e) => ({ started_on: e.started, ended_on: e.ended, reason: e.reason, note: e.note }))
        : [],
      evento: person.id
        ? ctx.state.life.events
            .filter((e) => e.associateId === person.id)
            .map((e) => ({ date: e.date, title: e.title, description: e.description }))
        : [],
      estrela: person.id
        ? ctx.state.life.stars
            .filter((s) => s.associateId === person.id)
            .map((s) => ({ star: s.star, branch: s.branch, delivered: s.delivered }))
        : [],
      anotacao: person.id && ctx.state.life.notes[person.id] ? [{ text: ctx.state.life.notes[person.id] }] : [],
    } satisfies Record<LifeKind, unknown[]>;
    const payload: Record<string, unknown> = { line: rows[0]!.row.line, ...personPayload(person) };
    for (const kind of Object.keys(LIFE_LABEL) as LifeKind[]) {
      const ofKind = rows.filter((r) => r.kind === kind);
      if (!ofKind.length) continue;
      const sortKey = (fact: Record<string, unknown>) =>
        String(fact.started_on ?? fact.date ?? fact.star ?? "").padStart(3, "0");
      const facts =
        kind === "anotacao"
          ? [{ text: ofKind.map((r) => r.fact.text).join("\n") }]
          : ofKind.map((r) => r.fact).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      const withSource = kind === "periodo" && ofKind.some((r) => r.fact.source !== undefined);
      const before = [...current[kind]]
        .map((fact) => (kind === "periodo" && !withSource ? { ...fact, source: undefined } : fact))
        .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
      const same = sameFacts(facts, before);
      const replaced = current[kind].length;
      const [one, many] = LIFE_LABEL[kind];
      ofKind.forEach((r, index) => {
        const warnings =
          !same && index === 0 && replaced > 0
            ? [`substitui ${replaced} ${replaced === 1 ? one : many} de ${person.name} no app`]
            : [];
        plan.rows.push({
          line: r.row.line,
          action: same ? "igual" : replaced ? "atualiza" : "nova",
          label: r.label,
          changes: [],
          errors: [],
          warnings,
        });
      });
      if (!same) payload[LIFE_KEY[kind]] = kind === "anotacao" ? (facts[0] as { text: string }).text : facts;
    }
    if (Object.keys(payload).some((key) => Object.values(LIFE_KEY).includes(key))) plan.payload.push(payload);
  }
  plan.rows.sort((a, b) => a.line - b.line);
  return plan;
}

/** Caminho de divisão: partes separadas por `›` ou `>`, sem espaços sobrando. */
export function locationPath(text: string): string[] {
  return text
    .split(/\s*[›>]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

const INVENTORY_REPLACE = (ctx: PlanContext) => {
  const inv = ctx.state.inventory;
  return inv.materials || inv.locations
    ? [
        `Substitui o inventário atual (${inv.locations} divisões, ${inv.materials} materiais, ${inv.lots} lotes, ${inv.units} peças): o que não estiver nos arquivos some.`,
      ]
    : [];
};

type MaterialAttrs = {
  name: string;
  familyCode?: string;
  family?: string;
  consumable?: boolean;
  minimum?: number;
  description?: string;
  materialActive?: boolean;
  line: number;
};

/** inventario-familias.csv: famílias (também as sem material), criadas na carga antes dos lotes. */
function planInventoryFamilies(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const codes = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const name = str(v, "name") ?? "";
    const code = str(v, "code");
    if (code && !/^\d{3}$/.test(code)) errors.push(`código "${code}" deve ter 3 dígitos`);
    const same = ctx.inventoryFamilies.get(nameKey(name));
    if (same) errors.push(`mesma família da linha ${same.line}`);
    if (code && codes.has(code)) errors.push(`código ${code} já é da linha ${codes.get(code)}`);
    const label = [code, name].filter(Boolean).join(" ");
    if (errors.length) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    if (code) codes.set(code, row.line);
    ctx.inventoryFamilies.set(nameKey(name), { code, name, line: row.line });
    const changes: Change[] = v.active === false ? [{ field: "ativa", before: "", after: "não" }] : [];
    plan.rows.push({ line: row.line, action: "nova", label, changes, errors: [], warnings: [] });
    plan.payload.push({ line: row.line, ...v });
  }
  return plan;
}

/** inventario-divisoes.csv: a árvore de divisões, na ordem da tela (também as vazias). */
function planInventoryDivisions(file: ReadFile): PlannedFile {
  const plan = emptyPlan(file);
  const seen = new Map<string, number>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const path = locationPath(str(v, "location") ?? "");
    if (!path.length) errors.push("divisão vazia");
    if (path.some((part) => part.length > 80)) errors.push("parte da divisão com mais de 80 caracteres");
    const key = path.map(nameKey).join("›");
    if (seen.has(key)) errors.push(`mesma divisão da linha ${seen.get(key)}`);
    const color = str(v, "color")?.toLowerCase();
    if (color && !isFillColor(color))
      errors.push(`cor "${str(v, "color")}" não existe (use ${FILL_COLORS.join(", ")})`);
    const label = path.join(" › ");
    if (errors.length) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    seen.set(key, row.line);
    const changes: Change[] = [
      ...(str(v, "description") ? [{ field: "descrição", before: "", after: str(v, "description")! }] : []),
      ...(v.active === false ? [{ field: "ativa", before: "", after: "não" }] : []),
      ...(color ? [{ field: "cor", before: "", after: color }] : []),
    ];
    plan.rows.push({ line: row.line, action: "nova", label, changes, errors: [], warnings: [] });
    plan.payload.push({ line: row.line, ...v, location: label, color: color ?? null });
  }
  return plan;
}

const MATERIAL_FIELD_LABEL = {
  familyCode: "código da família",
  family: "família",
  consumable: "consumível",
  minimum: "mínimo",
  materialDescription: "descrição",
  materialActive: "material ativo",
} as const;

/** Posição do material na divisão: igual em todas as linhas do par. */
function positionConflict(
  positions: Map<string, { position: number; line: number }>,
  key: string,
  position: number | undefined,
  line: number,
): string | undefined {
  if (position === undefined) return undefined;
  const before = positions.get(key);
  if (!before) positions.set(key, { position, line });
  else if (before.position !== position) return `ordem diferente da linha ${before.line} (mesmo material e divisão)`;
  return undefined;
}

/** Campos do lote/peça que vão como estão: aquisição, origem, fornecedor, nota, venda e ordem. */
function lotExtras(v: Values) {
  const out: Record<string, unknown> = {};
  for (const key of ["acquired", "origin", "supplier", "invoice", "forSale", "salePrice", "position"])
    if (v[key] !== undefined) out[key] = v[key];
  return out;
}

function planInventoryLots(file: ReadFile, ctx: PlanContext, batchErrors: string[]): PlannedFile {
  const plan = emptyPlan(file);
  if (ctx.state.inventory.appMovements) {
    batchErrors.push(
      `${file.name}: o inventário já tem ${ctx.state.inventory.appMovements} registros feitos no app; a carga por CSV só substitui um inventário vazio ou carregado por CSV.`,
    );
  }
  plan.warnings.push(...INVENTORY_REPLACE(ctx));
  const years = file.dynamicColumns.map((header) => [header, countYear(header)] as const);
  for (const [header, year] of years)
    if (!year || year < 2000 || year > 2100) batchErrors.push(`${file.name}: coluna "${header}" com ano inválido.`);

  // Atributos do material: iguais em todas as linhas dele.
  const materials = new Map<string, MaterialAttrs>();
  const families = new Map<string, { code?: string; name: string; line: number }>(
    [...ctx.inventoryFamilies].map(([key, family]) => [key, { ...family }]),
  );
  const conflicts = new Map<number, string[]>();
  const conflict = (line: number, message: string) => conflicts.set(line, [...(conflicts.get(line) ?? []), message]);
  for (const row of file.rows) {
    const v = row.values;
    const name = str(v, "material");
    if (!name) continue;
    const key = nameKey(name);
    const current = materials.get(key) ?? { name, line: row.line };
    materials.set(key, current);
    for (const field of [
      "familyCode",
      "family",
      "consumable",
      "minimum",
      "materialDescription",
      "materialActive",
    ] as const) {
      const value = v[field];
      if (value === undefined) continue;
      const target = field === "materialDescription" ? "description" : field;
      const before = current[target as keyof MaterialAttrs];
      if (before === undefined) Object.assign(current, { [target]: value });
      else if (
        before !== value &&
        !(typeof before === "string" && typeof value === "string" && nameKey(before) === nameKey(value))
      ) {
        conflict(row.line, `${name}: ${MATERIAL_FIELD_LABEL[field]} diferente da linha ${current.line}`);
      }
    }
    const familyName = str(v, "family");
    const code = str(v, "familyCode");
    if (code && !/^\d{3}$/.test(code)) conflict(row.line, `código da família "${code}" deve ter 3 dígitos`);
    if (code && !familyName) conflict(row.line, "código da família sem o nome da família");
    if (familyName) {
      const fam = families.get(nameKey(familyName));
      if (!fam) families.set(nameKey(familyName), { code, name: familyName, line: row.line });
      else if (code && fam.code && fam.code !== code)
        conflict(row.line, `família ${familyName} com código diferente da linha ${fam.line}`);
      else if (code && !fam.code) fam.code = code;
      if (code)
        for (const other of families.values())
          if (other !== fam && other.code === code && nameKey(other.name) !== nameKey(familyName))
            conflict(row.line, `código ${code} já é da família ${other.name}`);
    }
  }

  const locations = new Set<string>();
  const counts = new Map<string, { line: number; counts: Record<string, number> }>();
  const lotKeys = new Map<string, number>();
  const positions = new Map<string, { position: number; line: number }>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors, ...(conflicts.get(row.line) ?? [])];
    const warnings: string[] = [];
    const material = str(v, "material") ?? "";
    const attrs = materials.get(nameKey(material));
    const path = locationPath(str(v, "location") ?? "");
    // Sem divisão: só o material (sem saldo em lugar nenhum), quantidade 0, sem contagens nem ordem.
    const materialOnly = !path.length && !v.quantity && !Object.keys(row.dynamic).length && v.position === undefined;
    if (!path.length && !materialOnly) errors.push("divisão vazia");
    if (v.forSale === true && v.salePrice === undefined) errors.push("informe o preço de venda do lote à venda");
    if (v.salePrice !== undefined && v.forSale !== true)
      errors.push("preço de venda só em lote à venda (à venda = sim)");
    const pairKey = `${nameKey(material)}|${path.map(nameKey).join("›")}`;
    const positionError = path.length
      ? positionConflict(positions, pairKey, v.position as number | undefined, row.line)
      : undefined;
    if (positionError) errors.push(positionError);
    if (path.some((part) => part.length > 80)) errors.push("parte da divisão com mais de 80 caracteres");
    const rowCounts: Record<string, number> = {};
    for (const [header, raw] of Object.entries(row.dynamic)) {
      const year = countYear(header);
      if (!year) continue;
      const quantity = Number(raw.replace(/\./g, ""));
      if (!/^\d+$/.test(raw.replace(/\./g, "")) || quantity > 1_000_000)
        errors.push(`${header}: "${raw}" não é quantidade`);
      else rowCounts[year] = quantity;
    }
    let quantity = v.quantity as number | undefined;
    const latest = Object.keys(rowCounts).sort().at(-1);
    if (quantity === undefined && latest) quantity = rowCounts[latest];
    if (quantity === undefined && !materialOnly && v.position === undefined)
      errors.push("informe a quantidade ou uma contagem");
    quantity ??= 0;
    const label = path.length ? `${material} · ${path.join(" › ")}` : material;
    if (errors.length || !attrs) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }

    const pathText = path.join(" › ") || null;
    for (let i = 1; i <= path.length; i++) locations.add(path.slice(0, i).map(nameKey).join("›"));
    ctx.inventoryMaterials.set(nameKey(material), { name: attrs.name, tracking: "lot", line: attrs.line });
    const lotKey = [
      nameKey(material),
      path.map(nameKey).join("›"),
      str(v, "condition") ?? "",
      str(v, "expires") ?? "",
      nameKey(str(v, "variant") ?? ""),
      v.forSale === true ? String(v.salePrice) : "",
    ].join("|");
    if (quantity && lotKeys.has(lotKey))
      warnings.push(`mesmo lote da linha ${lotKeys.get(lotKey)}: as quantidades somam`);
    else if (quantity) lotKeys.set(lotKey, row.line);
    const countKey = `${nameKey(material)}|${path.map(nameKey).join("›")}`;
    const counted = counts.get(countKey);
    if (counted)
      for (const [year, value] of Object.entries(rowCounts)) counted.counts[year] = (counted.counts[year] ?? 0) + value;
    else counts.set(countKey, { line: row.line, counts: { ...rowCounts } });

    const changes: Change[] = [
      {
        field: "quantidade",
        before: "",
        after:
          String(quantity) + (str(v, "condition") ? ` (${showChoice(CONDITION_CHOICES, str(v, "condition"))})` : ""),
      },
      ...(Object.keys(rowCounts).length
        ? [
            {
              field: "contagens",
              before: "",
              after: Object.entries(rowCounts)
                .map(([year, value]) => `${year}: ${value}`)
                .join(", "),
            },
          ]
        : []),
    ];
    if (!quantity && Object.keys(rowCounts).length)
      warnings.push("quantidade 0: não vira lote, só registra as contagens");
    plan.rows.push({ line: row.line, action: "nova", label, changes, errors: [], warnings });
    const familyCode = attrs.familyCode ?? (attrs.family ? families.get(nameKey(attrs.family))?.code : undefined);
    plan.payload.push({
      line: row.line,
      location: pathText,
      material: attrs.name,
      ...(attrs.family ? { family: attrs.family } : {}),
      ...(familyCode ? { familyCode } : {}),
      consumable: attrs.consumable ?? false,
      ...(attrs.minimum !== undefined ? { minimum: attrs.minimum } : {}),
      ...(attrs.description ? { materialDescription: attrs.description } : {}),
      quantity,
      ...(str(v, "condition") ? { condition: str(v, "condition") } : {}),
      ...(str(v, "expires") ? { expires: str(v, "expires") } : {}),
      ...(v.unitValue !== undefined ? { unitValue: v.unitValue } : {}),
      ...(str(v, "variant") ? { variant: str(v, "variant") } : {}),
      ...(str(v, "notes") ? { notes: str(v, "notes") } : {}),
      ...(attrs.materialActive === false ? { materialActive: false } : {}),
      ...lotExtras(v),
    });
  }
  // As contagens vão somadas por material e divisão, na primeira linha de cada par.
  for (const { line, counts: byYear } of counts.values()) {
    const row = plan.payload.find((entry) => entry.line === line);
    if (row && Object.keys(byYear).length) row.counts = byYear;
  }
  if (plan.payload.length)
    plan.creations.push(
      `${locations.size} divisões, ${families.size} famílias e ${materials.size} materiais (a carga cria tudo de novo)`,
    );
  return plan;
}

function planInventoryUnits(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const tags = new Map<string, number>();
  const positions = new Map<string, { position: number; line: number }>();
  const unitMaterials = new Map<string, { family?: string; line: number }>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const tag = str(v, "tag");
    const material = str(v, "material") ?? "";
    const path = locationPath(str(v, "location") ?? "");
    if (tag && !/^GEAS-\d{3}-\d{4}$/.test(tag)) errors.push(`etiqueta "${tag}" fora do formato GEAS-000-0000`);
    if (tag && tags.has(tag)) errors.push(`etiqueta repetida (linha ${tags.get(tag)})`);
    if (tag && str(v, "familyCode") && tag.slice(5, 8) !== str(v, "familyCode"))
      errors.push(`a etiqueta ${tag} não é da família ${str(v, "familyCode")}`);
    const lots = ctx.inventoryMaterials.get(nameKey(material));
    if (lots?.tracking === "lot")
      errors.push(`${material} já é material por quantidade (inventario-lotes.csv, linha ${lots.line})`);
    const previous = unitMaterials.get(nameKey(material));
    if (previous && str(v, "family") && previous.family && nameKey(previous.family) !== nameKey(str(v, "family")!))
      errors.push(`família diferente da linha ${previous.line}`);
    if (!path.length) errors.push("divisão vazia");
    const positionError = positionConflict(
      positions,
      `${nameKey(material)}|${path.map(nameKey).join("›")}`,
      v.position as number | undefined,
      row.line,
    );
    if (positionError) errors.push(positionError);
    const label = `${tag ?? str(v, "legacyCode") ?? "sem etiqueta"} · ${material}`;
    if (errors.length) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    if (tag) tags.set(tag, row.line);
    if (!previous) unitMaterials.set(nameKey(material), { family: str(v, "family"), line: row.line });
    plan.rows.push({
      line: row.line,
      action: "nova",
      label,
      changes: [{ field: "divisão", before: "", after: path.join(" › ") }],
      errors: [],
      warnings: [],
    });
    plan.payload.push({ line: row.line, ...v, location: path.join(" › ") });
  }
  return plan;
}

// Financeiro: lançamentos -----------------------------------------------------------------------------------------

/** Rubrica pelo texto da planilha: código (`1.1`, `1.1.`, `1.1. Mensalidades`) ou nome único. */
export function findCategory<T extends CategoryRef>(
  categories: T[],
  text: string,
): { category?: T; error?: string; warning?: string } {
  const match = text.trim().match(/^(\d+(?:\.\d+)*)\.?(?:\s+(.+))?$/);
  if (match) {
    const category = categories.find((c) => c.code === match[1]);
    if (!category) return { error: `rubrica ${match[1]} não existe no app` };
    const warning =
      match[2] && nameKey(match[2]) !== nameKey(category.name)
        ? `rubrica ${match[1]}: no app o nome é "${category.name}"`
        : undefined;
    return { category, ...(warning ? { warning } : {}) };
  }
  const found = categories.filter((c) => nameKey(c.name) === nameKey(text));
  if (found.length === 1) return { category: found[0] };
  if (found.length > 1)
    return { error: `há ${found.length} rubricas "${text}" (${found.map((c) => c.code).join(", ")}): use o código` };
  return { error: `rubrica "${text}" não existe no app` };
}

const entrySignature = (date: string, account: string, name: string, total: number) =>
  [date, nameKey(account), nameKey(name), total].join("|");
export const money = (cents: number) =>
  `${cents < 0 ? "-" : ""}R$ ${(Math.abs(cents) / 100)
    .toFixed(2)
    .replace(".", ",")
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

/**
 * lancamentos.csv: um rateio por linha; `lançamento` junta linhas num lançamento. Identifica pelo `id` ou pela
 * assinatura data + conta + histórico + total (iguais no mesmo dia contam um a um: o 2º PIX de R$ 30 igual só é
 * "igual" se o app já tiver dois). Contas e formas que faltam são criadas; nada existente muda.
 */
function planLedgerEntries(file: ReadFile, ctx: PlanContext): PlannedFile {
  const plan = emptyPlan(file);
  const finance = ctx.state.finance;
  const categoriesById = new Map(
    ctx.financeCategories.filter((category) => category.id).map((category) => [category.id!, category]),
  );
  const choices = ctx.options.categoryChoices ?? {};
  const byId = new Map(finance.entries.map((entry) => [entry.id, entry]));
  const remaining = new Map<string, number>();
  for (const entry of finance.entries) {
    const key = entrySignature(entry.date, entry.account, entry.name, entry.total);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  // Contas e formas: do app e de contas.csv / formas-pagamento.csv do envio (as criadas inativas só ficam inativas no fim).
  const accounts = ctx.financeAccounts;
  const methods = ctx.financeMethods;
  const debtIds = new Set(ctx.debtIds);

  // Linhas do mesmo `lançamento` juntas, na ordem da primeira.
  const groups = new Map<string, ReadRow[]>();
  for (const row of file.rows) {
    const key = str(row.values, "group") ? `g:${nameKey(str(row.values, "group")!)}` : `l:${row.line}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  for (const rows of groups.values()) {
    const first = rows[0]!;
    const v = first.values;
    const errors = rows.flatMap((row) =>
      row.errors.map((error) => (rows.length > 1 ? `linha ${row.line}: ${error}` : error)),
    );
    // Erros que só valem para criar (rubrica inativa…): um lançamento que já existe continua "igual".
    const createErrors: string[] = [];
    const warnings: string[] = [];
    const at = (row: ReadRow, text: string) => (rows.length > 1 ? `linha ${row.line}: ${text}` : text);
    const date = str(v, "date") ?? "";
    const account = str(v, "account");
    const method = str(v, "paymentMethod");
    for (const row of rows.slice(1)) {
      for (const [key, label] of [
        ["date", "data"],
        ["account", "conta"],
        ["paymentMethod", "forma de pagamento"],
      ] as const) {
        const other = str(row.values, key);
        if (other && nameKey(other) !== nameKey(str(v, key) ?? ""))
          errors.push(`linha ${row.line}: ${label} diferente da linha ${first.line} (o lançamento é um só)`);
      }
    }
    if (date && date > ctx.options.today) errors.push("data no futuro");

    const notes: string[] = str(v, "notes") ? [str(v, "notes")!] : [];
    const splits: Record<string, unknown>[] = [];
    const shown: string[] = [];
    const newDebts: string[] = [];
    let total = 0;
    for (const row of rows) {
      const r = row.values;
      const text = str(r, "category");
      const amount = r.amount as number | undefined;
      if (!text || amount === undefined) continue;
      const key = nameKey(text);
      const found = Object.hasOwn(choices, key)
        ? { category: categoriesById.get(choices[key]!), error: undefined, warning: undefined }
        : findCategory(ctx.financeCategories, text);
      if (found.error || !found.category) {
        errors.push(at(row, found.error ?? `a rubrica escolhida para "${text}" não existe no app`));
        continue;
      }
      if (found.warning) warnings.push(found.warning);
      const category = found.category;
      if (!category.active) createErrors.push(at(row, `rubrica ${category.code} ${category.name} está inativa`));
      if (!category.kind) {
        errors.push(at(row, `rubrica ${category.code} ${category.name} não é de receita nem de despesa`));
        continue;
      }
      if (amount === 0) {
        errors.push(at(row, "valor zero"));
        continue;
      }
      const isDebt = str(r, "kind") === "divida";
      const description = str(r, "description") ?? str(r, "name") ?? str(v, "name") ?? category.name;
      const associateName = str(r, "associate");
      let person: PersonRef | undefined;
      if (associateName || typeof r.associateId === "string") {
        const cited = ctx.findPerson(r.associateId, associateName, undefined);
        if (cited.person) person = cited.person;
        else if (isDebt || str(r, "paysDebt") || str(r, "fees"))
          errors.push(
            at(row, `associado "${associateName ?? r.associateId}" ${cited.error ? "ambíguo" : "não encontrado"}`),
          );
        else {
          warnings.push(
            `associado "${associateName}" ${cited.error ? "ambíguo" : "não encontrado"}: o nome vai para a observação`,
          );
          notes.push(`Associado na planilha: ${associateName}`);
        }
      }
      const base = {
        ...categoryPayload(category),
        amount_cents: 0,
        description: description.slice(0, 200),
        ...(person ? personPayload(person) : {}),
      };
      const showPerson = person ? ` · ${person.name}` : "";
      if (isDebt) {
        if (category.kind !== "receita") errors.push(at(row, "linha de dívida precisa de rubrica de receita"));
        if (!person && !errors.length) errors.push(at(row, "linha de dívida precisa do associado"));
        const debtId = str(r, "debtId");
        if (debtId) {
          if (debtIds.has(debtId)) errors.push(at(row, `dívida ${debtId} repetida`));
          newDebts.push(debtId);
        }
        splits.push({ ...base, kind: "divida", amount_cents: amount, ...(debtId ? { presetDebtId: debtId } : {}) });
        shown.push(`dívida ${category.code} ${category.name} · ${money(amount)} · ${description}${showPerson}`);
        continue;
      }
      if (str(r, "debtId")) errors.push(at(row, "dívida id só vale em linha do tipo dívida"));
      const signed = category.kind === "despesa" ? -amount : amount;
      total += signed;
      const paysDebt = str(r, "paysDebt");
      if (paysDebt) {
        if (category.kind !== "receita") errors.push(at(row, "só rateio de receita paga dívida"));
        else if (!person) errors.push(at(row, "rateio que paga dívida precisa do associado"));
        else if (!debtIds.has(paysDebt))
          errors.push(
            at(row, `dívida ${paysDebt} não existe (dividas.csv, mensalidades.csv ou linha de dívida anterior)`),
          );
      }
      const fees: string[] = [];
      for (const piece of (str(r, "fees") ?? "")
        .split(/[;,]/)
        .map((part) => part.trim())
        .filter(Boolean)) {
        const month = /^(\d{1,2})\/(\d{4})$/.exec(piece);
        if (!month || Number(month[1]) < 3 || Number(month[1]) > 12) {
          errors.push(at(row, `mês de mensalidade "${piece}" inválido (use 03/2026; março a dezembro)`));
          continue;
        }
        fees.push(`${month[2]}-${month[1]!.padStart(2, "0")}-01`);
      }
      if (fees.length && !person) errors.push(at(row, "rateio de mensalidade precisa do associado"));
      if (fees.length && category.kind !== "receita") errors.push(at(row, "só rateio de receita paga mensalidade"));
      splits.push({
        ...base,
        amount_cents: signed,
        document: str(r, "document") ?? null,
        document_filed: r.filed === true,
        ...(paysDebt ? { debt_id: paysDebt } : {}),
        ...(fees.length ? { fees } : {}),
      });
      shown.push(
        `${category.code} ${category.name} · ${money(signed)} · ${description}${showPerson}${paysDebt ? " · paga dívida" : ""}${fees.length ? ` · mensalidades ${fees.map((month) => showDate(month).slice(3)).join(", ")}` : ""}`,
      );
    }
    const name = (str(v, "name") ?? str(v, "description") ?? (splits[0]?.description as string) ?? "").slice(0, 200);
    const label = `${showDate(date)} · ${name || "sem histórico"} · ${money(total)}${rows.length > 1 ? ` (${rows.length} linhas)` : ""}`;
    if (!errors.length && splits.length && total === 0) errors.push("o total do lançamento é zero");

    const id = str(v, "id");
    if (id && byId.has(id)) {
      if (errors.length) {
        plan.rows.push(errorRow(first, label, errors));
        continue;
      }
      for (const debtId of newDebts) ctx.debtIds.add(debtId);
      plan.rows.push({ line: first.line, action: "igual", label, changes: [], errors: [], warnings });
      continue;
    }
    errors.push(...createErrors);
    if (!account) errors.push("conta é obrigatória para criar o lançamento");
    if (!method) errors.push("forma de pagamento é obrigatória para criar o lançamento");
    if (account && accounts.get(nameKey(account))?.active === false) errors.push(`a conta ${account} está inativa`);
    if (method && methods.get(nameKey(method))?.active === false)
      errors.push(`a forma de pagamento ${method} está inativa`);
    if (errors.length || !splits.length || !account || !method) {
      plan.rows.push(errorRow(first, label, errors));
      continue;
    }

    const signature = entrySignature(date, accounts.get(nameKey(account))?.name ?? account, name, total);
    const left = id ? 0 : (remaining.get(signature) ?? 0);
    if (left > 0) {
      remaining.set(signature, left - 1);
      plan.rows.push({ line: first.line, action: "igual", label, changes: [], errors: [], warnings });
      continue;
    }
    if (id) ctx.entryIds.add(id);
    for (const debtId of newDebts) {
      ctx.debtIds.add(debtId);
      debtIds.add(debtId);
    }
    if (!accounts.has(nameKey(account))) {
      accounts.set(nameKey(account), { name: account, active: true });
      plan.creations.push(`Nova conta "${account}"`);
    }
    if (!methods.has(nameKey(method))) {
      methods.set(nameKey(method), { name: method, active: true });
      plan.creations.push(`Nova forma de pagamento "${method}"`);
    }
    const changes: Change[] = shown.map((after) => ({ field: "rateio", before: "", after }));
    plan.rows.push({ line: first.line, action: "nova", label, changes, errors: [], warnings });
    plan.payload.push({
      line: first.line,
      ...(id ? { presetId: id } : {}),
      date,
      name,
      account: accounts.get(nameKey(account))!.name,
      payment_method: methods.get(nameKey(method))!.name,
      ...(notes.length ? { notes: notes.join("\n").slice(0, 2000) } : {}),
      total_cents: total,
      splits,
    });
  }
  return plan;
}

/**
 * Contexto das Ações: os adultos do app e os criados por pessoas.csv do mesmo envio (com id), para os responsáveis,
 * pessoas acompanhadas e membros de área de um banco novo.
 */
export function tasksWithBatchAdults(ctx: PlanContext) {
  const tasks = ctx.state.tasks;
  if (!tasks) return undefined;
  const known = new Set(tasks.adults.map((adult) => adult.id));
  const adults = ctx.people
    .filter((person) => person.id && person.branch === "adulto" && !known.has(person.id))
    .map((person) => ({ id: person.id!, name: person.name, nickname: person.nickname ?? null, active: person.active }));
  // Áreas criadas no envio (acoes-areas.csv e as das seções novas, que o banco cria com a seção): id `n:<sigla>`,
  // gravado como área nova (import_task_new_areas acha a criada pela sigla ou pelo nome).
  const knownAreas = new Set(tasks.areas.flatMap((area) => [nameKey(area.short), nameKey(area.name)]));
  const areas = [
    ...[...ctx.taskAreas.values()],
    ...ctx.sections
      .filter((section) => !section.id && section.branch !== "adulto")
      .map((section) => ({ short: section.name.slice(0, 16), name: section.name })),
  ]
    .filter((area) => {
      const fresh = !knownAreas.has(nameKey(area.short)) && !knownAreas.has(nameKey(area.name));
      knownAreas.add(nameKey(area.short)).add(nameKey(area.name));
      return fresh;
    })
    .map((area) => ({ id: `${NEW_AREA_PREFIX}${area.short}`, short: area.short, name: area.name }));
  const indicators = [...ctx.indicatorCodes].filter((code) => !tasks.indicators.includes(code));
  return adults.length || areas.length || indicators.length
    ? {
        ...tasks,
        indicators: [...tasks.indicators, ...indicators],
        adults: [...tasks.adults, ...adults],
        areas: [...tasks.areas, ...areas],
      }
    : tasks;
}

const tasksContext = (ctx: PlanContext) => ({
  tasks: tasksWithBatchAdults(ctx),
  sections: ctx.sections,
  plannedEvents: ctx.plannedTaskEvents,
  responsibleChoices: ctx.options.responsibleChoices,
  responsibleForms: ctx.responsibleForms,
  plannedTasks: ctx.plannedTasks,
});

const PLANNERS: Partial<Record<FileKind, Planner>> = {
  "acoes-plano": planTaskPlan,
  "acoes-orgaos": planTaskOrganizers,
  "acoes-areas": planTaskAreas,
  "acoes-espacos": planTaskSpaces,
  indicadores: planGroupIndicators,
  "plano-de-grupo": planGroupPlans,
  "plano-metas": planGroupPlanGoals,
  "plano-versoes": planGroupPlanVersions,
  "acoes-eventos": (file, ctx) => planTaskEvents(file, tasksContext(ctx)),
  acoes: (file, ctx) => planTasks(file, tasksContext(ctx)),
  "acoes-acompanhamento": planTaskChecks,
  "acoes-reservas": planTaskBookings,
  "acoes-comentarios": planTaskComments,
  "frequencia-previsao": planAttendanceForecast,
  formacao: planTraining,
  "formacao-necessidades": planTrainingNeeds,
  "formacao-cursos": planTrainingCourses,
  rubricas: planCategories,
  contas: planAccounts,
  "formas-pagamento": planPaymentMethods,
  "mensalidades-config": planFeeConfig,
  "mensalidades-associados": planFeePeople,
  mensalidades: planFeeRecords,
  dividas: planDebts,
  lancamentos: planLedgerEntries,
  "lojinha-vendas": planSaleItems,
  "inventario-familias": planInventoryFamilies,
  "inventario-divisoes": planInventoryDivisions,
  "inventario-lotes": planInventoryLots,
  "inventario-pecas": planInventoryUnits,
  "vida-escoteira": planLife,
  "frequencia-jovens": planYouthAttendance,
  "frequencia-adultos": planAdultAttendance,
  "frequencia-config": planAttendanceConfig,
  movimentacoes: planMovements,
  "itens-controle": planItems,
  controle: planControls,
  secoes: planSections,
  pessoas: planPeople,
  funcoes: planFunctions,
  responsaveis: planRelatives,
};

/** Tipos que a importação já aceita (os outros aparecem como "ainda não disponível"). */
export const SUPPORTED_KINDS = FILE_ORDER.filter((kind) => PLANNERS[kind]);

/** Plano do envio inteiro, na ordem de gravação; dois arquivos do mesmo tipo são erro. */
export function planBatch(files: ReadFile[], state: ImportState, options: PlanOptions): BatchPlan {
  const errors: string[] = [];
  const ctx = new PlanContext(state, options);
  const byKind = new Map<FileKind, ReadFile>();
  for (const file of files) {
    const other = byKind.get(file.kind);
    if (other) errors.push(`${file.name} e ${other.name} são do mesmo tipo (${file.kind}.csv): envie um só.`);
    else byKind.set(file.kind, file);
  }
  // A carga do inventário substitui tudo: os outros arquivos dele só vão junto com os lotes.
  for (const kind of ["inventario-familias", "inventario-divisoes", "inventario-pecas"] as const) {
    const file = byKind.get(kind);
    if (file && !byKind.has("inventario-lotes"))
      errors.push(`${file.name}: envie junto com inventario-lotes.csv (a carga substitui o inventário inteiro).`);
  }
  const planned: PlannedFile[] = [];
  for (const kind of FILE_ORDER) {
    const file = byKind.get(kind);
    if (!file) continue;
    const planner = PLANNERS[kind];
    if (!planner) {
      errors.push(`${file.name}: a importação de ${kind}.csv ainda não está disponível.`);
      continue;
    }
    planned.push(planner(file, ctx, errors));
  }
  return {
    files: planned,
    errors: [...errors, ...ctx.sectionErrors.values()],
    sectionSuggestions: [...ctx.sectionSuggestions.values()].sort(compareSections),
    responsibles: [...ctx.responsibleForms.values()].sort(
      (a, b) =>
        // ordem fixa durante a escolha: os que chegaram sem vínculo primeiro (não `status`, que muda ao escolher)
        Number(b.unlinked) - Number(a.unlinked) || a.source.localeCompare(b.source, "pt-BR"),
    ),
    responsibleAliases: aliasRows(ctx.responsibleForms.values()),
  };
}

export function planTotals(file: PlannedFile) {
  const totals: Record<RowAction, number> = { nova: 0, atualiza: 0, igual: 0, erro: 0 };
  for (const row of file.rows) totals[row.action] += 1;
  return totals;
}
