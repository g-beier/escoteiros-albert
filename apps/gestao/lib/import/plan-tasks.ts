// Plano da importação das Ações (acoes-eventos.csv e acoes.csv; contrato em lib/import/contract.ts). Mesmas regras do
// resto da importação: célula vazia = não muda; a linha casa pelo `id`, senão pela chave natural; o payload leva o
// registro inteiro já combinado com o que está no app, porque `task_event_save`/`task_save` gravam tudo de uma vez.

import { parseStagesText, stagesText } from "@/lib/tasks/stages";
import type { ReadFile, ReadRow, Values } from "@/lib/import/read";
import type { StateTask, StateTaskEvent, StateTasks } from "@/lib/import/state";
import { nameKey } from "@/lib/import/values";
import type { Change, PlannedFile, PlannedRow, RowAction } from "@/lib/import/plan";
import {
  refPayload,
  resolveResponsibles,
  responsibleRefLabel,
  type ResponsibleChoice,
  type ResponsibleForm,
} from "@/lib/import/task-responsibles";
import { weekday } from "@/lib/tasks/dates";
import { isKnownHoliday } from "@/lib/tasks/holidays";
import { originsInput, parseOrigins } from "@/lib/tasks/labels";
import {
  DEFAULT_CADENCE,
  DEFAULT_UNIT,
  TASK_CADENCE_LABELS,
  TASK_KIND_LABELS,
  defaultDueKind,
  isTaskCadence,
  isTaskKind,
  kindShapeErrors,
  type DueKind,
  type TaskKind,
  ORIGIN_NAME_MAX,
  type TaskOrigin,
} from "@/lib/tasks/model";

/** Evento conhecido durante o plano: do app ou de uma linha anterior de acoes-eventos.csv do mesmo envio. */
export type PlannedTaskEvent = {
  id?: string;
  year: number;
  title: string;
  short: string | null;
  startsOn: string;
  code?: string | null;
};
/** Ação criada ou atualizada por acoes.csv do envio (as marcas de acoes-acompanhamento.csv a acham). */
export type PlannedTask = { id?: string; year: number; code: string | null; title: string };

const EVENT_PENDING = [
  { value: "data", label: "data" },
  { value: "horario", label: "horário" },
  { value: "local", label: "local" },
  { value: "tema", label: "tema" },
] as const;
const isoOf = (text: string) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  return m ? `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}` : null;
};
const brDate = (iso: string) => iso.split("-").reverse().join("/");
/** Locais dos sábados de um mês, como no CSV: "06:sede; 13:extrassede". */
export const placesText = (places: Record<string, string>) =>
  Object.entries(places)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, place]) => `${day.slice(8, 10)}:${place}`)
    .join("; ");
export const rangeText = (r: { startsOn: string; endsOn: string | null }) =>
  r.endsOn && r.endsOn !== r.startsOn ? `${brDate(r.startsOn)}-${brDate(r.endsOn)}` : brDate(r.startsOn);
export const partText = (p: { mode: string; startsOn: string; endsOn: string | null; location: string | null }) =>
  [p.mode === "ead" ? "EAD" : "Presencial", rangeText(p), p.location].filter(Boolean).join(" ");
export const pendingText = (fields: string[]) =>
  fields.map((field) => EVENT_PENDING.find((p) => p.value === field)?.label ?? field).join("; ");

const RANGE = /^(\d{1,2}\/\d{1,2}\/\d{4})(?:\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4}))?/;

/** `EAD 01/03/2027-30/04/2027 Local; Presencial 22/05/2027` → partes. */
export function parseParts(text: string, errors: string[]) {
  return list(text).flatMap((piece) => {
    const mode = /^(ead|presencial)\s+/i.exec(piece);
    const range = mode ? RANGE.exec(piece.slice(mode[0].length)) : null;
    const startsOn = range ? isoOf(range[1]!) : null;
    const endsOn = range?.[2] ? isoOf(range[2]) : null;
    if (!mode || !range || !startsOn || (range[2] && !endsOn)) {
      errors.push(`parte "${piece}" não reconhecida (use EAD 01/03/2027-30/04/2027 Local)`);
      return [];
    }
    const location = piece.slice(mode[0].length + range[0].length).trim() || null;
    return [{ mode: mode[1]!.toLowerCase(), startsOn, endsOn, location }];
  });
}

/** `17/04/2027; 24/04/2027-25/04/2027` → datas. */
export function parseRanges(text: string, errors: string[]) {
  return list(text).flatMap((piece) => {
    const range = RANGE.exec(piece);
    const startsOn = range ? isoOf(range[1]!) : null;
    const endsOn = range?.[2] ? isoOf(range[2]) : null;
    if (!range || range[0].length !== piece.length || !startsOn || (range[2] && !endsOn)) {
      errors.push(`data "${piece}" não reconhecida (use 17/04/2027 ou 24/04/2027-25/04/2027)`);
      return [];
    }
    return [{ startsOn, endsOn }];
  });
}

function parsePending(text: string, errors: string[]) {
  if (nameKey(text) === "nada") return [];
  return list(text).flatMap((piece) => {
    const found = EVENT_PENDING.find((p) => nameKey(p.label) === nameKey(piece) || p.value === nameKey(piece));
    if (!found) errors.push(`"${piece}" não pode ficar a definir (use data, horário, local, tema)`);
    return found ? [found.value] : [];
  });
}

type Ctx = {
  tasks: StateTasks | undefined;
  sections: { id?: string; name: string; branch: string; active?: boolean }[];
  plannedEvents: PlannedTaskEvent[];
  /** Escolhas da prévia para os textos de responsável (chave `nameKey` do texto). */
  responsibleChoices?: Record<string, ResponsibleChoice>;
  /** Textos de responsável que passaram pela conciliação (preenchido pelo plano de acoes.csv). */
  responsibleForms: Map<string, ResponsibleForm>;
  plannedTasks?: PlannedTask[];
};

const str = (v: Values, k: string) => (typeof v[k] === "string" ? (v[k] as string) : undefined);
const num = (v: Values, k: string) => (typeof v[k] === "number" ? (v[k] as number) : undefined);
const bool = (v: Values, k: string) => (typeof v[k] === "boolean" ? (v[k] as boolean) : undefined);
const list = (text: string | undefined) =>
  (text ?? "")
    .split(";")
    .map((p) => p.trim())
    .filter(Boolean);
const show = (value: unknown) =>
  value === null || value === undefined || value === ""
    ? ""
    : Array.isArray(value)
      ? value.join("; ")
      : typeof value === "boolean"
        ? value
          ? "sim"
          : "não"
        : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
          ? value.split("-").reverse().join("/")
          : String(value);

function emptyPlan(file: ReadFile): PlannedFile {
  return { kind: file.kind, name: file.name, rows: [], warnings: [...file.warnings], creations: [], payload: [] };
}
const errorRow = (row: ReadRow, label: string, errors: string[]): PlannedRow => ({
  line: row.line,
  action: "erro",
  label,
  changes: [],
  errors,
  warnings: [],
});

/** Compara os campos combinados com os atuais e devolve as mudanças (rótulos em português). */
function diff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  labels: Record<string, string>,
): Change[] {
  if (!before) return [];
  return Object.entries(labels).flatMap(([key, field]) => {
    const a = show(before[key]);
    const b = show(after[key]);
    return a === b ? [] : [{ field, before: a, after: b }];
  });
}

/** Seção criada por secoes.csv do mesmo envio (sem id ainda): `n:<nome>`, que o banco acha pelo nome. */
const NEW_SECTION = "n:";
const sectionKey = (s: Ctx["sections"][number]) => s.id ?? `${NEW_SECTION}${s.name}`;

function sectionIds(ctx: Ctx, names: string[], errors: string[]) {
  // `todas` = as seções ativas de jovens
  if (names.length === 1 && nameKey(names[0]) === "todas")
    return ctx.sections.filter((s) => s.branch !== "adulto" && s.active !== false).map(sectionKey);
  return names.flatMap((name) => {
    const found = ctx.sections.filter((s) => s.branch !== "adulto" && nameKey(s.name) === nameKey(name));
    if (found.length !== 1) {
      errors.push(found.length > 1 ? `há ${found.length} seções "${name}"` : `seção "${name}" não cadastrada`);
      return [];
    }
    return [sectionKey(found[0])];
  });
}

// em ordem alfabética: a ordem do arquivo não muda nada
const sectionNames = (ctx: Ctx, ids: string[]) =>
  ids
    .map((id) => (id.startsWith(NEW_SECTION) ? id.slice(2) : (ctx.sections.find((s) => s.id === id)?.name ?? id)))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

// Eventos -------------------------------------------------------------------------------------------------------------

const EVENT_LABELS: Record<string, string> = {
  organizer: "órgão",
  title: "evento",
  short: "nome curto",
  startsOn: "início",
  endsOn: "fim",
  timeText: "horário",
  location: "local",
  theme: "tema",
  sections: "seções",
  superSaturday: "supersábado",
  registrationUntil: "inscrições até",
  link: "link",
  notes: "observação",
  importCode: "código",
  parts: "partes",
  alternatives: "datas alternativas",
  pending: "a definir",
  outcome: "resultado",
  color: "cor",
  holiday: "feriado",
  continues: "continua o evento",
};

/** Ano que já estava encerrado no app: só para consulta, também para a importação (`task_year_check`). */
export const CLOSED = (year: number) =>
  `o ano de ${year} está encerrado: desfaça o encerramento no Plano de Grupo para mudar`;
export const isClosedYear = (tasks: StateTasks, year: number | undefined) =>
  !!tasks.extra?.plans.some((plan) => plan.year === year && plan.status === "encerrado");

/**
 * Ano sem Programa de Grupo: a importação cria o plano (rascunho, acompanhamento desde novembro do ano anterior, como
 * `import_task_plans` no banco). Avisado uma vez por arquivo em "cria".
 */
function newPlan(state: NonNullable<Ctx["tasks"]>, year: number, plan: PlannedFile) {
  if (state.plans.some((p) => p.year === year)) return;
  const text = `Programa de Grupo ${year} (rascunho; acompanhamento desde nov./${year - 1}; confira a seção de serviço de cada mês em Ações › Configurações › Plano do ano)`;
  if (!plan.creations.includes(text)) plan.creations.push(text);
}

export function planTaskEvents(file: ReadFile, ctx: Ctx): PlannedFile {
  const plan = emptyPlan(file);
  const state = ctx.tasks;
  if (!state) {
    plan.rows = file.rows.map((row) => errorRow(row, `linha ${row.line}`, ["só editores das Ações importam eventos"]));
    return plan;
  }
  const seen = new Map<string, number>();
  const newOrganizers = new Set<string>();
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const title = str(v, "title");
    const label = title ?? `linha ${row.line}`;
    const year = num(v, "year");
    if (year) newPlan(state, year, plan);
    const id = str(v, "id");
    const code = str(v, "importCode");
    let current: StateTaskEvent | undefined;
    // id de outro banco (exportar tudo → importar num banco novo): cria com esse id
    if (id && state.events.some((e) => e.id === id)) {
      current = state.events.find((e) => e.id === id);
    } else if (year && code && state.events.some((e) => e.year === year && sameCode(e.importCode, code))) {
      current = state.events.find((e) => e.year === year && sameCode(e.importCode, code));
    } else if (year && title && str(v, "startsOn")) {
      current = state.events.find(
        (e) =>
          e.year === year &&
          nameKey(e.title) === nameKey(title) &&
          e.startsOn === str(v, "startsOn") &&
          (!code || !e.importCode),
      );
    }
    const key = current?.id ?? `${year}|${nameKey(title ?? "")}|${str(v, "startsOn")}`;
    if (seen.has(key)) errors.push(`repetido no arquivo (linha ${seen.get(key)})`);
    seen.set(key, row.line);
    const organizerName = str(v, "organizer");
    if (!current && !organizerName) errors.push("informe o órgão");
    const sectionsText = str(v, "sections");
    const ids = sectionsText !== undefined ? sectionIds(ctx, list(sectionsText), errors) : (current?.sectionIds ?? []);
    const parts = str(v, "parts") !== undefined ? parseParts(str(v, "parts")!, errors) : undefined;
    const alternatives =
      str(v, "alternatives") !== undefined ? parseRanges(str(v, "alternatives")!, errors) : undefined;
    const pending = str(v, "pending") !== undefined ? parsePending(str(v, "pending")!, errors) : undefined;
    const finalParts = parts ?? current?.parts ?? [];
    const finalAlternatives = alternatives ?? current?.alternatives ?? [];
    if (finalParts.length && finalAlternatives.length) errors.push("evento com partes não tem datas alternativas");
    const continues = str(v, "continues") ?? current?.continues ?? null;
    if (
      continues &&
      !file.rows.some((other) => str(other.values, "id") === continues) &&
      !state.events.some((item) => item.id === continues)
    )
      errors.push("o evento que continua não existe");
    if (errors.length || !year || !title) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    const organizer = organizerName
      ? (state.organizers.find(
          (o) => nameKey(o.name) === nameKey(organizerName) || (o.short && nameKey(o.short) === nameKey(organizerName)),
        )?.name ?? organizerName)
      : current!.organizer;
    if (!state.organizers.some((o) => o.name === organizer) && !newOrganizers.has(nameKey(organizer))) {
      newOrganizers.add(nameKey(organizer));
      plan.creations.push(`Novo órgão "${organizer}" (de fora do grupo)`);
    }
    const pick = <T>(value: T | undefined, fallback: T | null | undefined) =>
      value !== undefined ? value : (fallback ?? null);
    // data especial nova num feriado conhecido: já vem marcada, como no cadastro
    const suggestedHoliday =
      !current &&
      (state.extra?.organizers.find((o) => o.name === organizer)?.commemorative ?? false) &&
      isKnownHoliday(str(v, "startsOn") ?? "");
    const merged = {
      organizer,
      title,
      short: pick(str(v, "short"), current?.short),
      startsOn: str(v, "startsOn") ?? current?.startsOn ?? null,
      endsOn: pick(str(v, "endsOn"), current?.endsOn),
      timeText: pick(str(v, "timeText"), current?.timeText),
      location: pick(str(v, "location"), current?.location),
      theme: pick(str(v, "theme"), current?.theme),
      sections: sectionNames(ctx, ids),
      superSaturday: bool(v, "superSaturday") ?? current?.superSaturday ?? false,
      registrationUntil: pick(str(v, "registrationUntil"), current?.registrationUntil),
      link: pick(str(v, "link"), current?.link),
      notes: pick(str(v, "notes"), current?.notes),
      importCode: code && !sameCode(current?.importCode, code) ? code : (current?.importCode ?? code ?? null),
      parts: finalParts.map(partText).join("; "),
      alternatives: finalAlternatives.map(rangeText).join("; "),
      pending: pendingText(pending ?? current?.pendingFields ?? []),
      outcome: str(v, "outcome") ?? current?.outcome ?? "",
      color: str(v, "color") ?? current?.color ?? "",
      holiday: bool(v, "holiday") ?? current?.holiday ?? suggestedHoliday,
      continues,
    };
    if (!merged.startsOn) {
      plan.rows.push(errorRow(row, label, ["informe o início"]));
      continue;
    }
    if (bool(v, "superSaturday") && weekday(merged.startsOn) !== 6) {
      plan.rows.push(errorRow(row, label, ["supersábado: o evento precisa começar num sábado"]));
      continue;
    }
    const before = current
      ? {
          ...current,
          sections: sectionNames(ctx, current.sectionIds),
          parts: (current.parts ?? []).map(partText).join("; "),
          alternatives: (current.alternatives ?? []).map(rangeText).join("; "),
          pending: pendingText(current.pendingFields ?? []),
          outcome: current.outcome ?? "",
          color: current.color ?? "",
          holiday: current.holiday ?? false,
          continues: current.continues ?? null,
        }
      : null;
    const changes = diff(before, merged, EVENT_LABELS);
    const action: RowAction = !current ? "nova" : changes.length ? "atualiza" : "igual";
    if (action !== "igual" && isClosedYear(state, year)) {
      plan.rows.push(errorRow(row, label, [CLOSED(year)]));
      continue;
    }
    ctx.plannedEvents.push({
      id: current?.id ?? id,
      year,
      title,
      short: merged.short,
      startsOn: merged.startsOn,
      code: merged.importCode,
    });
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        id: current?.id ?? null,
        year,
        organizer: merged.organizer,
        title: merged.title,
        short: merged.short,
        starts_on: merged.startsOn,
        ends_on: merged.endsOn,
        time_text: merged.timeText,
        location: merged.location,
        theme: merged.theme,
        section_ids: ids,
        // "não" só tira o supersábado do mês se este evento era dele: os de fora do grupo no mesmo dia saem "não" na
        // exportação e não podem desfazer o que veio de acoes-plano.csv
        ...(bool(v, "superSaturday") === true || (bool(v, "superSaturday") === false && current?.superSaturday)
          ? { super_saturday: bool(v, "superSaturday") }
          : {}),
        registration_until: merged.registrationUntil,
        link: merged.link,
        notes: merged.notes,
        import_code: merged.importCode,
        ...(!current && id ? { presetId: id } : {}),
        ...(parts !== undefined ? { parts: parts.map(partPayload) } : {}),
        ...(alternatives !== undefined ? { alternatives: alternatives.map(rangePayload) } : {}),
        ...(pending !== undefined ? { pending_fields: pending } : {}),
        ...(str(v, "outcome") !== undefined && str(v, "outcome") !== (current?.outcome ?? undefined)
          ? { outcome: str(v, "outcome") }
          : {}),
        ...(str(v, "color") !== undefined && str(v, "color") !== (current?.color ?? undefined)
          ? { color: str(v, "color") }
          : {}),
        ...(merged.holiday !== (current?.holiday ?? false) ? { holiday: merged.holiday } : {}),
        ...(continues ? { continues } : {}),
      });
  }
  return plan;
}

const rangePayload = (r: { startsOn: string; endsOn: string | null }) => ({ starts_on: r.startsOn, ends_on: r.endsOn });
const partPayload = (p: { mode: string; startsOn: string; endsOn: string | null; location: string | null }) => ({
  mode: p.mode,
  ...rangePayload(p),
  location: p.location,
});

// Ações ---------------------------------------------------------------------------------------------------------------

const TASK_LABELS: Record<string, string> = {
  kind: "tipo",
  cadence: "acompanhamento",
  title: "ação",
  short: "nome curto",
  event: "evento",
  responsibles: "responsáveis",
  startsOn: "início",
  dueOn: "data",
  dateText: "data em texto",
  eventDateLabel: "data como na planilha",
  months: "meses",
  sections: "seções",
  origins: "origem",
  remindDays: "avisar",
  notes: "observação",
  unit: "por",
  groupLine: "linha do grupo",
  stages: "etapas",
  people: "pessoas",
  dueKind: "prazo",
  importCode: "código",
  datePending: "data a definir",
  color: "cor",
  outcome: "situação",
  outcomeNote: "observação da situação",
  outcomeOn: "situação em",
  continues: "continua a ação",
};

/**
 * Origens da célula. Nos arquivos antigos, "outros" não dizia nada e sai, "calendário" ganha a maiúscula e "Doc01 C185" vira
 * Doc01, com o resto (`rest`) na observação da ação. Códigos unidos (`merged`) são um indicador só, o principal.
 */
function readOrigins(
  text: string,
  current = "",
  merged: Record<string, string> = {},
): { origins: TaskOrigin[]; rest: string[] } {
  const rest: string[] = [];
  const origins = new Map<string, TaskOrigin>();
  for (const origin of parseOrigins(text)) {
    if (origin.kind === "indicador") {
      const code = merged[origin.code] ?? origin.code;
      origins.set(code, { kind: "indicador", code });
    } else {
      const [, document, detail] = /^(doc\s?\d+)\s+(\S.*)$/i.exec(origin.name) ?? [];
      if (detail) rest.push(detail);
      const name =
        nameKey(origin.name) === "calendario" && !current.includes(origin.name)
          ? "Calendário"
          : (document ?? origin.name);
      if (nameKey(name) !== "outros") origins.set(nameKey(name), { ...origin, name });
    }
  }
  return { origins: [...origins.values()], rest };
}

const sameCode = (a: string | null | undefined, b: string) => !!a && a.toLowerCase() === b.toLowerCase();

/** Pessoas do CSV (apelido ou nome, separados por `;`) → ids dos adultos. */
function adultIds(state: StateTasks, text: string, errors: string[]): string[] {
  return list(text).flatMap((part) => {
    const key = nameKey(part);
    const found = state.adults.filter((a) => (a.nickname && nameKey(a.nickname) === key) || nameKey(a.name) === key);
    if (found.length === 1) return [found[0].id];
    errors.push(
      found.length > 1
        ? `há ${found.length} pessoas "${part}": use o nome completo`
        : `pessoa "${part}" não encontrada`,
    );
    return [];
  });
}

const personLabel = (state: StateTasks, id: string) => {
  const a = state.adults.find((x) => x.id === id);
  return a?.nickname ?? a?.name ?? "?";
};

const MONTH_ABBR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "3;4;5", "mar;abr", "março; abril" → [3, 4, 5]; `null` = algo não reconhecido. */
export function parseMonths(text: string): number[] | null {
  const out = new Set<number>();
  for (const part of list(text.replace(/,/g, ";"))) {
    const n = Number(part);
    if (Number.isInteger(n) && n >= 1 && n <= 12) out.add(n);
    else {
      const index = MONTH_ABBR.indexOf(nameKey(part).slice(0, 3));
      if (index < 0) return null;
      out.add(index + 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** O que saiu do nome da origem vai para o começo da observação, uma vez só. */
const withRest = (notes: string | null, rest: string[]) => {
  const missing = rest.filter((text) => !notes?.includes(text));
  return missing.length ? [missing.join("; "), notes].filter(Boolean).join("\n") : notes;
};

/** Rótulos dos responsáveis na prévia, com "a definir" no fim quando marcado. */
const responsibleLabels = (state: StateTasks, refs: string[], pending: boolean) => [
  ...refs.map((r) => responsibleRefLabel(state, r)),
  ...(pending ? ["a definir"] : []),
];

export function planTasks(file: ReadFile, ctx: Ctx): PlannedFile {
  const plan = emptyPlan(file);
  const state = ctx.tasks;
  if (!state) {
    plan.rows = file.rows.map((row) => errorRow(row, `linha ${row.line}`, ["só editores das Ações importam ações"]));
    return plan;
  }
  const seen = new Map<string, number>();
  const eventLabel = (id: string | null) => {
    if (!id) return "";
    const e = state.events.find((x) => x.id === id);
    return e ? (e.short ?? e.title) : "";
  };
  for (const row of file.rows) {
    const v = row.values;
    const errors = [...row.errors];
    const title = str(v, "title");
    const label = title ?? `linha ${row.line}`;
    const year = num(v, "year");
    // já avisado em acoes-eventos.csv do mesmo envio
    if (year && !ctx.plannedEvents.some((e) => e.year === year)) newPlan(state, year, plan);
    const kindValue = str(v, "kind");
    const kind: TaskKind | undefined = isTaskKind(kindValue) ? kindValue : undefined;

    // evento: do app ou de acoes-eventos.csv do mesmo envio, pelo nome ou nome curto, no mesmo ano
    const eventName = str(v, "event");
    let event: PlannedTaskEvent | undefined;
    if (eventName && year) {
      const found = ctx.plannedEvents
        .concat(
          state.events
            .filter((e) => !ctx.plannedEvents.some((p) => p.id === e.id))
            .map((e) => ({ id: e.id, year: e.year, title: e.title, short: e.short, startsOn: e.startsOn })),
        )
        .filter(
          (e) =>
            e.year === year &&
            (nameKey(e.title) === nameKey(eventName) || (e.short && nameKey(e.short) === nameKey(eventName))),
        );
      // mais de um evento com o nome: a data do evento escolhe
      const eventStart = str(v, "eventStartsOn");
      const byDate = eventStart ? found.filter((e) => e.startsOn === eventStart) : found;
      if (byDate.length === 1) event = byDate[0];
      else
        errors.push(
          byDate.length > 1
            ? `há ${byDate.length} eventos "${eventName}" em ${year}: informe a data do evento`
            : eventStart && found.length
              ? `evento "${eventName}" de ${eventStart.split("-").reverse().join("/")} não encontrado`
              : `evento "${eventName}" não encontrado em ${year}`,
        );
    }

    const id = str(v, "id");
    const code = str(v, "importCode");
    let current: StateTask | undefined;
    if (id && state.tasks.some((t) => t.id === id)) {
      current = state.tasks.find((t) => t.id === id);
    } else if (year && code && state.tasks.some((t) => t.year === year && sameCode(t.importCode, code))) {
      current = state.tasks.find((t) => t.year === year && sameCode(t.importCode, code));
    } else if (year && kind && title) {
      current = state.tasks.find(
        (t) =>
          t.year === year &&
          t.kind === kind &&
          nameKey(t.title) === nameKey(title) &&
          (t.eventId ?? null) === (event?.id ?? null) &&
          (!code || !t.importCode),
      );
    }
    const key =
      current?.id ??
      (code
        ? `${year}|código|${code.toLowerCase()}`
        : `${year}|${kind}|${nameKey(title ?? "")}|${event?.title ?? ""}|${event?.startsOn ?? ""}`);
    if (seen.has(key)) errors.push(`repetida no arquivo (linha ${seen.get(key)})`);
    seen.set(key, row.line);

    const finalKind = kind ?? (current?.kind as TaskKind | undefined);
    if (!finalKind) errors.push("informe o tipo");
    const cadence = str(v, "cadence") ?? current?.cadence ?? (finalKind ? DEFAULT_CADENCE[finalKind] : undefined);
    if (finalKind === "evento" && !event && !current?.eventId && !(current?.kind === "evento" && current.dueOn))
      errors.push("evento precisa do evento");
    const responsiblesText = str(v, "responsibles");
    const resolved =
      responsiblesText !== undefined
        ? resolveResponsibles({
            state,
            text: responsiblesText,
            line: row.line,
            choices: ctx.responsibleChoices,
            forms: ctx.responsibleForms,
            errors,
          })
        : current
          ? { refs: current.responsibles, pending: current.responsiblePending }
          : undefined;
    const refs = resolved?.refs;
    const responsiblePending = resolved?.pending ?? false;
    if ((!refs || refs.length === 0) && !responsiblePending && !errors.some((e) => e.includes("sem vínculo")))
      errors.push("informe os responsáveis");
    const monthsText = str(v, "months");
    const readMonths = monthsText !== undefined ? parseMonths(monthsText) : (current?.months ?? []);
    // sem data fixa feita uma vez sem meses = todos os meses do ano
    const months =
      finalKind === "sem_data" &&
      cadence === "unica" &&
      readMonths?.length === 0 &&
      (monthsText !== undefined || !current)
        ? Array.from({ length: 12 }, (_, i) => i + 1)
        : readMonths;
    if (months === null) errors.push(`meses "${monthsText}" não reconhecidos (use 3;4;5 ou mar;abr;mai)`);
    if (cadence === "continua" && months && months.length === 0) errors.push("contínua precisa dos meses");
    const secText = str(v, "sections");
    const secIds = secText !== undefined ? sectionIds(ctx, list(secText), errors) : (current?.sectionIds ?? []);
    const unit = str(v, "unit") ?? current?.unit ?? (finalKind ? DEFAULT_UNIT[finalKind] : "grupo");
    if (unit === "secao" && secIds.length === 0) errors.push("por seção precisa das seções");
    const groupLine = unit === "secao" && (bool(v, "groupLine") ?? current?.groupLine ?? false);
    const stagesInput = str(v, "stages");
    const parsedStages = stagesInput !== undefined && year ? parseStagesText(stagesInput, year) : null;
    if (parsedStages && "error" in parsedStages) errors.push(parsedStages.error);
    // etapas novas pegam o id da atual de mesmo nome (mantém as marcas ao reimportar)
    const stages =
      parsedStages && "stages" in parsedStages
        ? parsedStages.stages.map((st) => ({
            ...st,
            id: current?.stages.find((c) => nameKey(c.label) === nameKey(st.label))?.id ?? null,
          }))
        : (current?.stages ?? []);
    if (cadence === "etapas" && stages.length === 0 && !(parsedStages && "error" in parsedStages))
      errors.push("por etapas precisa das etapas (Nome: jan-jul; …)");
    const peopleText = str(v, "people");
    const people = peopleText !== undefined ? adultIds(state, peopleText, errors) : (current?.people ?? []);
    if (unit === "pessoa" && people.length === 0) errors.push("por pessoa precisa das pessoas");
    const dueText = str(v, "dueOn") !== undefined ? str(v, "dueOn") : current?.dueOn;
    const dueKind = (str(v, "dueKind") ??
      (finalKind && (kind || !current) ? defaultDueKind(finalKind) : current?.dueKind) ??
      "dia") as DueKind;
    // tipo, acompanhamento e prazo que combinam (o banco recusa os outros: 041)
    if (finalKind && cadence && isTaskCadence(cadence))
      for (const e of kindShapeErrors(finalKind, cadence, dueText, dueKind)) errors.push(e.toLowerCase());
    if (finalKind === "sem_data" && str(v, "startsOn"))
      errors.push("na ação sem data fixa, os meses marcados dizem quando começa (deixe início vazio)");
    const originsText = str(v, "origins") ?? current?.origins ?? "";
    const { origins, rest } = readOrigins(originsText, current?.origins, state.mergedIndicators);
    for (const o of origins) {
      if (o.kind === "indicador" && !state.indicators.includes(o.code))
        errors.push(`indicador ${o.code} não existe no catálogo`);
      if (o.kind === "outra" && o.name.length > ORIGIN_NAME_MAX)
        errors.push(`origem "${o.name}" tem mais de ${ORIGIN_NAME_MAX} letras`);
    }
    const outcome = str(v, "outcome") ?? current?.outcome ?? null;
    if (!outcome && (str(v, "outcomeNote") || str(v, "outcomeOn")))
      errors.push("a observação e o dia da situação precisam da situação (cancelada)");
    if (outcome && finalKind === "evento" && (event || current?.eventId))
      errors.push("a ação de um evento segue o evento: use a situação em acoes-eventos.csv");
    const continues = str(v, "continues") ?? current?.continues ?? null;
    if (
      continues &&
      !file.rows.some((other) => str(other.values, "id") === continues) &&
      !state.tasks.some((item) => item.id === continues)
    )
      errors.push("a ação que continua não existe");
    if (errors.length || !year || !title || !finalKind || !cadence || !refs || !months) {
      plan.rows.push(errorRow(row, label, errors));
      continue;
    }
    const pick = <T>(value: T | undefined, fallback: T | null | undefined) =>
      value !== undefined ? value : (fallback ?? null);
    const eventId = event?.id ?? (eventName ? null : (current?.eventId ?? null));
    const merged = {
      kind: TASK_KIND_LABELS[finalKind],
      cadence: TASK_CADENCE_LABELS[cadence as keyof typeof TASK_CADENCE_LABELS] ?? cadence,
      title,
      short: pick(str(v, "short"), current?.short),
      event: event ? (event.short ?? event.title) : eventLabel(eventId),
      responsibles: responsibleLabels(state, refs, responsiblePending),
      startsOn: pick(str(v, "startsOn"), current?.startsOn),
      dueOn: pick(str(v, "dueOn"), current?.dueOn),
      dateText: pick(str(v, "dateText"), current?.dateText),
      eventDateLabel: finalKind === "evento" ? pick(str(v, "eventDateLabel"), current?.eventDateLabel) : null,
      months,
      sections: sectionNames(ctx, secIds),
      origins: originsInput(origins),
      remindDays: pick(num(v, "remindDays"), current?.remindDays),
      notes: withRest(pick(str(v, "notes"), current?.notes), rest),
      unit,
      groupLine,
      stages: cadence === "etapas" && year ? stagesText(stages, year) : "",
      people: unit === "pessoa" ? people.map((id) => personLabel(state, id)) : [],
      dueKind,
      importCode: code && !sameCode(current?.importCode, code) ? code : (current?.importCode ?? code ?? null),
      datePending: bool(v, "datePending") ?? current?.datePending ?? false,
      color: str(v, "color") ?? current?.color ?? "",
      outcome,
      outcomeNote: pick(str(v, "outcomeNote"), current?.outcomeNote),
      outcomeOn: pick(str(v, "outcomeOn"), current?.outcomeOn),
      continues,
    };
    const before = current
      ? {
          kind: TASK_KIND_LABELS[current.kind as TaskKind] ?? current.kind,
          cadence: TASK_CADENCE_LABELS[current.cadence as keyof typeof TASK_CADENCE_LABELS] ?? current.cadence,
          title: current.title,
          short: current.short,
          event: eventLabel(current.eventId),
          responsibles: responsibleLabels(state, current.responsibles, current.responsiblePending),
          startsOn: current.startsOn,
          dueOn: current.dueOn,
          dateText: current.dateText,
          eventDateLabel: current.eventDateLabel ?? null,
          months: current.months,
          sections: sectionNames(ctx, current.sectionIds),
          origins: originsInput(parseOrigins(current.origins)),
          remindDays: current.remindDays,
          notes: current.notes,
          unit: current.unit,
          groupLine: current.groupLine,
          stages: current.cadence === "etapas" ? stagesText(current.stages, current.year) : "",
          people: current.people.map((id) => personLabel(state, id)),
          dueKind: current.dueKind,
          importCode: current.importCode,
          datePending: current.datePending ?? false,
          color: current.color ?? "",
          outcome: current.outcome ?? null,
          outcomeNote: current.outcomeNote ?? null,
          outcomeOn: current.outcomeOn ?? null,
          continues: current.continues ?? null,
        }
      : null;
    const changes = diff(before, merged, TASK_LABELS);
    const action: RowAction = !current ? "nova" : changes.length ? "atualiza" : "igual";
    if (action !== "igual" && isClosedYear(state, year)) {
      plan.rows.push(errorRow(row, label, [CLOSED(year)]));
      continue;
    }
    ctx.plannedTasks?.push({ id: current?.id ?? id, year, code: merged.importCode, title });
    plan.rows.push({ line: row.line, action, label, changes, errors: [], warnings: [] });
    if (action !== "igual")
      plan.payload.push({
        line: row.line,
        id: current?.id ?? null,
        year,
        kind: finalKind,
        cadence,
        title,
        short: merged.short,
        event_id: eventId,
        event_title: event && !event.id ? event.title : null,
        event_starts_on: event && !event.id ? event.startsOn : null,
        starts_on: merged.startsOn,
        due_on: merged.dueOn,
        date_text: merged.dateText,
        event_date_label: merged.eventDateLabel,
        months,
        section_ids: unit === "secao" ? secIds : [],
        unit,
        group_line: groupLine,
        stages:
          cadence === "etapas"
            ? stages.map((st) => ({ id: st.id, label: st.label, starts_on: st.startsOn, ends_on: st.endsOn }))
            : [],
        people: unit === "pessoa" ? people : [],
        due_kind: dueKind,
        remind_days: merged.remindDays,
        notes: merged.notes,
        responsibles: refs.map(refPayload),
        ...(responsiblesText !== undefined ? { responsible_pending: responsiblePending } : {}),
        import_code: merged.importCode,
        origins,
        ...(!current && id ? { presetId: id } : {}),
        ...(bool(v, "datePending") !== undefined ? { date_pending: merged.datePending } : {}),
        ...(merged.color !== (current?.color ?? "") ? { color: merged.color } : {}),
        ...(outcome ? { outcome, outcome_note: merged.outcomeNote, outcome_on: merged.outcomeOn } : {}),
        ...(continues ? { continues } : {}),
      });
  }
  return plan;
}
