"use server";

import { tasksListHref } from "@/lib/last-list";
import { isFillColor } from "@geas/ui/lib/fill-colors";
import { isHomeAlertModule } from "@/lib/tasks/home-alert-modules";
import { isDirectorate } from "@/lib/associates/controls";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import * as catalog from "@/lib/server/tasks/catalog";
import * as events from "@/lib/server/tasks/events";
import * as tasks from "@/lib/server/tasks/tasks";
import { trackingCards, type TrackingCard, type TrackingTarget } from "@/lib/server/tasks/card";
import * as comments from "@/lib/server/tasks/comments";
import { eventOutcomeOrError, permissionOrError, tasksReaderOrError } from "@/lib/server/session";
import { describeCheck, normalizeCheck, parseCheckBase, replayDecision } from "@/lib/tasks/checks";
import type { CommentTarget } from "@/lib/tasks/comments";
import { weekday } from "@/lib/tasks/dates";
import { originNameIssue } from "@/lib/tasks/labels";
import {
  EVENT_COLORS,
  isSaturdayPlace,
  type SaturdayPlace,
  ALERT_SCOPES,
  DEFAULT_CADENCE,
  DEFAULT_UNIT,
  isAreaColor,
  isCheckValue,
  isTaskCadence,
  isTaskKind,
  isTaskUnit,
  isDueKind,
  isEventPendingField,
  type DateOption,
  type EventPart,
  isPartMode,
  isTaskPendingField,
  kindShapeErrors,
  type AlertScope,
  type TaskStage,
  parseOriginRef,
  parseResponsibleRef,
  ORIGIN_NAME_MAX,
  OUTCOME_NOTE_MAX,
  TASK_TITLE_MAX,
  type TaskOrigin,
} from "@/lib/tasks/model";
import type { Issue } from "@geas/ui/lib/live-validation";
import { duplicateIssues, eventIssues, taskIssues } from "@/lib/tasks/validation";
import { date, id, notes, optionalId, text } from "./form-data";

/** Marca o acompanhamento; o banco confere se a ação é da pessoa. */
const markerOrError = () => permissionOrError("acoes:marcar-minhas");

// Ações (032). As regras (quem pode marcar, um plano por ano) ficam nas funções SQL, que
// respondem em português; aqui só a leitura dos campos.

function revalidate() {
  revalidatePath("/acoes", "layout");
  revalidatePath("/associados/frequencia/adultos");
  revalidatePath("/presenca");
  revalidatePath("/rapido/presenca");
  revalidatePath("/espacos", "layout");
  revalidatePath("/");
}

function required(data: FormData, key: string, label: string, max: number) {
  const value = text(data, key);
  if (!value) throw new InputError(`Informe ${label}.`, key);
  if (value.length > max)
    throw new InputError(`${label[0].toUpperCase()}${label.slice(1)}: no máximo ${max} caracteres.`, key);
  return value;
}
function short(data: FormData, key = "short", max = 24) {
  const value = text(data, key);
  if (value.length > max) throw new InputError(`Nome curto: no máximo ${max} caracteres.`, key);
  return value;
}
const ids = (data: FormData, key: string) =>
  data
    .getAll(key)
    .map(String)
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v));
const flag = (data: FormData, key: string) => ["on", "true", "1"].includes(text(data, key));

type ResponsibleRef = tasks.TaskInput["responsibles"][number];
/** O primeiro erro das regras do formulário (as mesmas que a tela confere ao digitar), no campo dele. */
function check(issues: Issue[]) {
  const [issue] = issues;
  if (issue) throw new InputError(issue.message, issue.field);
}
/** Responsáveis do campo múltiplo: `a:<associado>`, `r:<área>` ou `s:servico` (seção de serviço do mês). */
function responsibles(data: FormData): ResponsibleRef[] {
  return data
    .getAll("responsible")
    .map((value) => parseResponsibleRef(String(value)))
    .filter((ref): ref is ResponsibleRef => ref !== null);
}

/** Origens do campo múltiplo: `i:<código>` ou `n:<nome>`. */
function readOrigins(data: FormData): TaskOrigin[] {
  return data.getAll("origins").flatMap((value) => {
    const origin = parseOriginRef(String(value));
    if (!origin) return [];
    if (origin.kind === "outra") {
      if (origin.name.length > ORIGIN_NAME_MAX)
        throw new InputError(`Nome da origem: no máximo ${ORIGIN_NAME_MAX} caracteres.`, "origins");
      const issue = originNameIssue(origin.name);
      if (issue) throw new InputError(issue, "origins");
    }
    return [origin];
  });
}

/** Campos marcados "a definir" no formulário (`name` repetido; o evento usa `pending`, a ação dele `taskPending`). */
const pendingOf = <T extends string>(data: FormData, name: string, valid: (v: string) => v is T): T[] =>
  data.getAll(name).map(String).filter(valid);

// Ações ---------------------------------------------------------------------------------------------------------------

function readTask(data: FormData): tasks.TaskInput {
  check(taskIssues(data));
  const kind = text(data, "kind");
  if (!isTaskKind(kind)) throw new InputError("Escolha o tipo da ação.", "kind");
  const cadenceText = text(data, "cadence");
  const cadence = cadenceText ? cadenceText : DEFAULT_CADENCE[kind];
  if (!isTaskCadence(cadence)) throw new InputError("Escolha a frequência do acompanhamento.", "cadence");
  const owners = responsibles(data);
  const pendingFields = pendingOf(data, "pending", isTaskPendingField);
  const months = data
    .getAll("month")
    .map(Number)
    .filter((m) => Number.isInteger(m) && m >= 1 && m <= 12);
  const remind = text(data, "remindDays");
  const remindDays = remind ? Number(remind) : null;
  if (remindDays !== null && (!Number.isInteger(remindDays) || remindDays < 0 || remindDays > 120))
    throw new InputError("Informe de 0 a 120 dias de antecedência para o aviso.", "remindDays");
  const dateText = text(data, "dateText");
  if (dateText.length > 40) throw new InputError("Data em texto: no máximo 40 caracteres.", "dateText");
  const unitText = text(data, "unit") || DEFAULT_UNIT[kind];
  if (!isTaskUnit(unitText))
    throw new InputError("Escolha se o acompanhamento será por grupo, seção ou pessoa.", "unit");
  // o tipo decide o prazo (041): ação do mês = o mês; sem data fixa = os meses marcados; contínua = nenhum
  const dueKind =
    kind === "mes" ? "mes" : kind === "sem_data" || kind === "continua" ? "dia" : text(data, "dueKind") || "dia";
  if (!isDueKind(dueKind)) throw new InputError("Prazo inválido.", "dueKind");
  const stages = cadence === "etapas" ? readStages(text(data, "stages")) : [];
  const people = ids(data, "person");
  // "no mês": o campo é AAAA-MM; o banco guarda o último dia
  const dueMonth = text(data, "dueMonth");
  const dueOn =
    dueKind === "mes"
      ? /^\d{4}-\d{2}$/.test(dueMonth)
        ? `${dueMonth}-01`
        : (() => {
            throw new InputError("Escolha o mês da ação.", "dueMonth");
          })()
      : kind === "continua" || kind === "sem_data"
        ? null
        : date(data, "dueOn", "a data");
  const shape = kindShapeErrors(kind, cadence, dueOn, dueKind, months);
  if (shape.length) throw new InputError(`${shape[0]}.`, shape[0].startsWith("Marque") ? "month" : "cadence");
  return {
    id: optionalId(data, "taskId"),
    planId: id(data, "planId"),
    kind,
    cadence,
    title: required(data, "title", "a descrição da ação", TASK_TITLE_MAX),
    short: short(data),
    eventId: optionalId(data, "eventId"),
    startsOn: kind === "sem_data" ? null : date(data, "startsOn", "o início"),
    dueOn,
    dateText,
    months,
    sectionIds: unitText === "secao" ? ids(data, "section") : [],
    unit: unitText,
    groupLine: unitText === "secao" && flag(data, "groupLine"),
    stages,
    people: unitText === "pessoa" ? people : [],
    dueKind,
    remindDays,
    notes: notes(data, "notes", 2000) ?? "",
    responsibles: owners,
    origins: readOrigins(data),
    pendingFields,
  };
}

/** Etapas do formulário (JSON da lista editável): nome e meses (AAAA-MM-01), na ordem; `id` mantém as marcas. */
function readStages(json: string): TaskStage[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json || "[]");
  } catch {
    throw new InputError("Etapas inválidas.", "stages");
  }
  if (!Array.isArray(raw)) throw new InputError("Etapas inválidas.", "stages");
  const month = /^\d{4}-\d{2}-01$/;
  const stages = raw.map((item: Record<string, unknown>) => {
    const label = String(item.label ?? "").trim();
    const startsOn = String(item.startsOn ?? "");
    const endsOn = String(item.endsOn ?? "");
    if (!label || label.length > 40) throw new InputError("Dê um nome de até 40 caracteres a cada etapa.", "stages");
    if (!month.test(startsOn) || !month.test(endsOn))
      throw new InputError(`Escolha o mês de início e o mês de fim da etapa “${label}”.`, "stages");
    if (endsOn < startsOn)
      throw new InputError(`Na etapa “${label}”, escolha um mês de fim igual ou posterior ao de início.`, "stages");
    return { id: typeof item.id === "string" && item.id ? item.id : null, label, startsOn, endsOn };
  });
  if (stages.length === 0) throw new InputError("Inclua pelo menos uma etapa.", "stages");
  return stages;
}

export async function saveTask(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db, groupId, can }) => {
      const task = readTask(formData);
      const taskId = await tasks.save(db, groupId, task);
      // só a ação do mês manda o campo; sem ele, a cor fica como está
      if (formData.has("color")) {
        const color = text(formData, "color");
        await tasks.setColor(db, taskId, isFillColor(color) ? color : null);
      }
      if (task.id && can("acoes:revisar-acoes") && text(formData, "reviewed") === "on")
        await tasks.review(db, groupId, { tasks: [taskId], events: [], checks: [] });
      revalidate();
      return task.id ? "Ação salva." : "Ação cadastrada.";
    },
  );
}

export async function deleteTask(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const result = await runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db }) => {
      await tasks.remove(db, id(formData, "taskId"));
      revalidate();
      return "Ação excluída.";
    },
  );
  const back = text(formData, "voltar");
  if (!result.error && back) redirect(tasksListHref(back), "replace");
  return result;
}

/** Cancela a ação ou desfaz (`move`). Mudar de mês é editar o prazo. */
export async function moveTask(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db }) => {
      const taskId = id(formData, "taskId");
      const note = notes(formData, "note", OUTCOME_NOTE_MAX, "Observação");
      const done = async (work: Promise<unknown>, message: string) => {
        await work;
        revalidate();
        return message;
      };
      switch (text(formData, "move")) {
        case "cancelar":
          return done(tasks.setOutcome(db, taskId, "cancelada", note), "Ação cancelada.");
        case "reabrir":
          return done(tasks.setOutcome(db, taskId, null, null), "Ação de volta ao acompanhamento.");
        default:
          throw new InputError("Escolha o que fazer com a ação.");
      }
    },
  );
}

/**
 * Marca uma caixa do acompanhamento. Vindo da fila sem sinal (lib/offline-queue.ts), traz `base` (a marca que a
 * pessoa viu ao marcar): se a caixa mudou no servidor desde então, recusa com `conflict` (a fila oferece "Enviar por
 * cima", que manda `force=1`); se já tem o que se quer (reenvio depois de resposta perdida), responde como gravado.
 */
export async function setCheck(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult & { conflict?: boolean }> {
  let conflict = false;
  const result = await runAction(markerOrError, async ({ db }) => {
    const valueText = text(formData, "value");
    if (valueText && !isCheckValue(valueText)) throw new InputError("Marca inválida.");
    const value = valueText && isCheckValue(valueText) ? valueText : null;
    const doneOn = date(formData, "doneOn", "a data feita");
    const note = notes(formData, "note", 500, "Observação");
    const key = {
      taskId: id(formData, "taskId"),
      period: date(formData, "period", "o mês"),
      stageId: optionalId(formData, "stageId"),
      sectionId: optionalId(formData, "sectionId"),
      associateId: optionalId(formData, "associateId"),
    };
    const done = { success: value || doneOn || note ? "Marcado." : "Marca limpa.", tone: "neutral" as const };
    const base = text(formData, "base");
    if (base && text(formData, "force") !== "1") {
      const current = await tasks.currentCheck(db, key);
      const decision = replayDecision(parseCheckBase(base), normalizeCheck({ value, doneOn, note }), current);
      if (decision === "igual") return done;
      if (decision === "conflito") {
        conflict = true;
        return { error: `A caixa mudou desde que foi marcada sem sinal (agora: ${describeCheck(current)}).` };
      }
    }
    // da fila sem sinal (traz `base`): fica para revisar, mesmo de quem revisa
    await tasks.setCheck(db, { ...key, value, doneOn, note, quick: Boolean(base) });
    revalidate();
    return done;
  });
  return conflict ? { ...result, conflict } : result;
}

// Eventos ------------------------------------------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Partes EAD / Presencial (`partMode`/`partStartsOn`/`partEndsOn`/`partLocation`, uma por linha). */
function readEventParts(data: FormData): EventPart[] {
  const modes = data.getAll("partMode").map(String);
  const ends = data.getAll("partEndsOn").map(String);
  const locations = data.getAll("partLocation").map(String);
  const parts = data.getAll("partStartsOn").flatMap((value, index): EventPart[] => {
    const start = String(value).trim();
    const end = (ends[index] ?? "").trim();
    const mode = modes[index] ?? "";
    if (!start && !end) return [];
    if (!isPartMode(mode)) throw new InputError("Escolha a modalidade de cada parte (EAD ou Presencial).");
    if (!ISO_DATE.test(start)) throw new InputError("Informe o início de cada parte.", "partStartsOn");
    if (end && !ISO_DATE.test(end)) throw new InputError("Fim de parte inválido.", "partEndsOn");
    const location = (locations[index] ?? "").trim().slice(0, 120);
    return [{ mode, startsOn: start, endsOn: end && end !== start ? end : null, location }];
  });
  if (parts.length > 6) throw new InputError("No máximo 6 partes.");
  return parts.sort((a, b) => a.startsOn.localeCompare(b.startsOn));
}

/**
 * Datas do evento: a principal e as alternativas (`altStartsOn`/`altEndsOn`, uma por linha). A mais cedo vira a data
 * do evento (a preparação mira nela); as outras ficam como alternativas. Com partes, a data do evento vai do início da
 * primeira ao fim da última, e não há alternativas.
 */
function readEventDates(data: FormData): { main: DateOption; alternatives: DateOption[]; parts: EventPart[] } {
  const parts = readEventParts(data);
  if (parts.length) {
    if (data.getAll("altStartsOn").some((v) => String(v).trim()))
      throw new InputError("Um evento com partes não tem datas alternativas.");
    const last = parts.reduce((max, p) => ((p.endsOn ?? p.startsOn) > max ? (p.endsOn ?? p.startsOn) : max), "");
    const startsOn = parts[0].startsOn;
    return { main: { startsOn, endsOn: last > startsOn ? last : null }, alternatives: [], parts };
  }
  const startsOn = date(data, "startsOn", "a data do evento", true);
  const endsOn = date(data, "endsOn", "o fim do evento");
  const ends = data.getAll("altEndsOn").map(String);
  const alternatives = data.getAll("altStartsOn").flatMap((value, index): DateOption[] => {
    const start = String(value).trim();
    const end = (ends[index] ?? "").trim();
    if (!start && !end) return [];
    if (!ISO_DATE.test(start)) throw new InputError("Informe o início de cada data alternativa.", "altStartsOn");
    if (end && !ISO_DATE.test(end)) throw new InputError("Fim de data alternativa inválido.", "altEndsOn");
    return [{ startsOn: start, endsOn: end && end !== start ? end : null }];
  });
  if (alternatives.length > 5) throw new InputError("No máximo 5 datas alternativas.");
  const [main, ...rest] = [{ startsOn, endsOn: endsOn && endsOn !== startsOn ? endsOn : null }, ...alternatives].sort(
    (a, b) => a.startsOn.localeCompare(b.startsOn) || (a.endsOn ?? "").localeCompare(b.endsOn ?? ""),
  );
  return { main, alternatives: rest, parts: [] };
}

function readEvent(data: FormData): events.EventInput {
  const { main } = readEventDates(data);
  const { startsOn, endsOn } = main;
  const link = text(data, "link");
  return {
    id: optionalId(data, "eventId"),
    planId: id(data, "planId"),
    organizerId: (() => {
      const value = optionalId(data, "organizerId");
      if (!value) throw new InputError("Escolha o órgão.", "organizerId");
      return value;
    })(),
    title: required(data, "title", "o nome do evento", 120),
    short: short(data),
    startsOn,
    endsOn,
    timeText: text(data, "timeText").slice(0, 40),
    location: text(data, "location").slice(0, 120),
    theme: text(data, "theme").slice(0, 120),
    registrationUntil: date(data, "registrationUntil", "o prazo de inscrição"),
    link,
    notes: notes(data, "notes", 2000) ?? "",
    sectionIds: ids(data, "section"),
  };
}

/**
 * Salva o evento e a ação dele (o evento é a ação): cria a ação quando ainda não existe e, se já existe, atualiza o que o
 * diálogo do evento mostra (o nome, responsáveis, início do acompanhamento, origem e, nos de fora, quem vai se
 * inscrever), mantendo o resto (seções, aviso, observação).
 */
export async function saveEvent(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db, groupId, can }) => {
      check(eventIssues(formData));
      const event = readEvent(formData);
      const { alternatives, parts } = readEventDates(formData);
      // supersábado: é do mês do plano; o campo só vem quando a data é um sábado e quem salva planeja o ano
      const superSaturday =
        can("acoes:planejar") && formData.has("superSaturday") ? text(formData, "superSaturday") === "on" : null;
      if (superSaturday && weekday(event.startsOn) !== 6)
        throw new InputError("Só um evento que começa num sábado pode ser o supersábado.", "startsOn");
      const toDefine = pendingOf(formData, "pending", isEventPendingField);
      // havendo data alternativa, a data está a definir
      if (alternatives.length && !toDefine.includes("data")) toDefine.push("data");
      const taskToDefine = pendingOf(formData, "taskPending", isTaskPendingField);
      // Tudo o que a ação do evento pede é conferido antes de gravar o evento: cada chamada é uma transação, e um erro
      // depois de gravar deixaria o evento novo salvo com o diálogo ainda sem id (salvar de novo o duplicaria).
      const follow = text(formData, "follow") === "evento";
      const people = follow ? responsibles(formData) : [];
      const startsOn = follow ? date(formData, "followStartsOn", "o início do acompanhamento") : null;
      const followTitle = follow ? required(formData, "followTitle", "o nome do acompanhamento", TASK_TITLE_MAX) : "";
      const eventDateLabel = follow && formData.has("eventDateLabel") ? text(formData, "eventDateLabel") : null;
      if (eventDateLabel && eventDateLabel.length > 40)
        throw new InputError("Data como na planilha: no máximo 40 caracteres.", "eventDateLabel");
      const origins = follow ? readOrigins(formData) : [];
      const taskId = optionalId(formData, "taskId");
      if (follow) {
        if (!startsOn) throw new InputError("Informe o início do acompanhamento.", "followStartsOn");
      }
      const current = taskId ? await tasks.get(db, groupId, taskId) : null;
      if (taskId && (!current || !event.id || current.eventId !== event.id))
        throw new InputError("Ação do evento não encontrada.");
      const eventId = await events.save(db, groupId, event, toDefine);
      // sem o campo (formulários antigos), a cor fica como está
      if (formData.has("color")) {
        const color = text(formData, "color");
        await events.setColor(db, eventId, EVENT_COLORS.find((option) => option === color) ?? null);
      }
      // "Feriado" só aparece nas datas especiais; sem o campo, a marca fica como está
      if (formData.has("holidayField")) await events.setHoliday(db, eventId, text(formData, "holiday") === "on");
      await events.setAlternatives(db, eventId, alternatives);
      await events.setParts(db, eventId, parts);
      if (superSaturday !== null) await catalog.setSuperSaturday(db, event.planId, event.startsOn, superSaturday);
      if (follow && startsOn) {
        const personField = text(formData, "personField") === "on";
        const persons = ids(formData, "person");
        // "Quem vai se inscrever" decide entre pessoa (alguém escolhido) e grupo; sem o campo, a unidade fica como está
        const kept = current?.unit ?? "grupo";
        const unit = !personField ? kept : persons.length ? "pessoa" : kept === "pessoa" ? "grupo" : kept;
        const saveTask = tasks.save(db, groupId, {
          id: current?.id ?? null,
          planId: event.planId,
          kind: "evento",
          cadence: current?.cadence ?? "mensal",
          title: followTitle,
          short: current?.short ?? "",
          eventId,
          startsOn,
          dueOn: current?.dueOn ?? null,
          dateText: current?.dateText ?? "",
          eventDateLabel:
            eventDateLabel !== null && eventDateLabel !== (current?.eventDateLabel ?? "") ? eventDateLabel : undefined,
          months: current?.months ?? [],
          sectionIds: current?.sectionIds ?? [],
          unit,
          groupLine: current?.groupLine ?? false,
          stages: current?.stages ?? [],
          people: unit === "pessoa" ? (personField ? persons : (current?.people.map((p) => p.associateId) ?? [])) : [],
          dueKind: current?.dueKind ?? "dia",
          remindDays: current?.remindDays ?? null,
          notes: current?.notes ?? "",
          responsibles: people,
          origins,
          pendingFields: taskToDefine,
        });
        try {
          await saveTask;
        } catch (error) {
          // evento novo cuja ação o banco recusou: desfaz o evento, para o próximo envio não criar outro
          if (!event.id) await events.remove(db, eventId).catch(() => undefined);
          throw error;
        }
      }
      // por último: o que ainda falhar acima deixa o evento para revisar
      if (event.id && can("acoes:revisar-acoes") && text(formData, "reviewed") === "on")
        await tasks.review(db, groupId, {
          tasks: current && follow ? [current.id] : [],
          events: [eventId],
          checks: [],
        });
      // deixou de acompanhar: a ação do evento (e as marcas dela) sai
      if (!follow && current) {
        await tasks.remove(db, current.id);
        revalidate();
        return "Evento salvo. O acompanhamento foi excluído.";
      }
      revalidate();
      return event.id ? "Evento salvo." : "Evento cadastrado.";
    },
  );
}

/** Cópias de um evento (`copyStartsOn` e `copyPending`, uma por linha). */
export async function duplicateEvent(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db }) => {
      check(duplicateIssues(formData));
      const pending = formData.getAll("copyPending").map(String);
      const copies = formData.getAll("copyStartsOn").map((value, index) => {
        const startsOn = String(value).trim();
        if (!ISO_DATE.test(startsOn)) throw new InputError("Informe a data de cada cópia.", "copyStartsOn");
        return { startsOn, pending: pending[index] === "on" };
      });
      if (!copies.length) throw new InputError("Informe a data de cada cópia.");
      const created = await events.duplicate(db, id(formData, "eventId"), copies);
      revalidate();
      return created === 1 ? "Cópia criada." : `${created} cópias criadas.`;
    },
  );
}

export async function deleteEvent(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const result = await runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db }) => {
      await events.remove(db, id(formData, "eventId"), ids(formData, "deleteTaskId"));
      revalidate();
      return "Evento excluído.";
    },
  );
  const back = text(formData, "voltar");
  if (!result.error && back.startsWith("/acoes")) redirect(back);
  return result;
}

// Configurações ------------------------------------------------------------------------------------------------------

export async function savePlan(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const result = await runAction(
    () => permissionOrError("acoes:planejar"),
    async ({ db, groupId }) => {
      const year = Number(text(formData, "year"));
      if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new InputError("Confira o ano.", "year");
      const planId = optionalId(formData, "planId");
      await catalog.savePlan(db, groupId, {
        id: planId,
        year,
        title: text(formData, "title").slice(0, 80),
        startsOn: date(formData, "startsOn", "o início do acompanhamento", true),
        notes: notes(formData, "notes", 2000) ?? "",
      });
      revalidate();
      return "Plano salvo.";
    },
  );
  if (result.success && !text(formData, "planId")) {
    redirect(`/acoes/configuracoes/plano?ano=${Number(text(formData, "year"))}`);
  }
  return result;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Rascunho da tabela de meses do plano: `months` = JSON `[{month, serviceSectionId, superSaturday, notes}]` só com os
 * alterados.
 */
export async function savePlanMonths(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:planejar"),
    async ({ db }) => {
      let raw: unknown;
      try {
        raw = JSON.parse(text(formData, "months") || "[]");
      } catch {
        throw new InputError("Meses inválidos.");
      }
      if (!Array.isArray(raw) || raw.length > 24) throw new InputError("Meses inválidos.");
      const months = raw.map(
        (m: { month?: unknown; serviceSectionId?: unknown; notes?: unknown; superSaturday?: unknown }) => {
          const month = typeof m.month === "string" && /^\d{4}-\d{2}-01$/.test(m.month) ? m.month : null;
          const section = m.serviceSectionId === null || m.serviceSectionId === "" ? null : m.serviceSectionId;
          const note = typeof m.notes === "string" ? m.notes.trim() : "";
          const saturday = m.superSaturday === null || m.superSaturday === "" ? null : m.superSaturday;
          if (
            !month ||
            (section !== null && (typeof section !== "string" || !UUID.test(section))) ||
            (saturday !== null &&
              (typeof saturday !== "string" ||
                !/^\d{4}-\d{2}-\d{2}$/.test(saturday) ||
                !saturday.startsWith(month.slice(0, 8)))) ||
            note.length > 1000
          )
            throw new InputError("Meses inválidos.");
          return {
            month,
            serviceSectionId: section as string | null,
            notes: note,
            superSaturday: saturday as string | null,
          };
        },
      );
      if (!months.length) throw new InputError("Nada para salvar.");
      await catalog.savePlanMonths(db, id(formData, "planId"), months);
      revalidate();
      return months.length === 1 ? "Mês salvo." : `${months.length} meses salvos.`;
    },
  );
}

/** O mês (1º dia) está no período do plano (do mês de início a dezembro); fora dele o Calendário não oferece o menu. */
async function planMonthOrError(
  db: Parameters<typeof catalog.plans>[0],
  groupId: string,
  planId: string,
  month: string,
) {
  const plan = (await catalog.plans(db, groupId)).find((p) => p.id === planId);
  if (!plan) throw new InputError("Plano não encontrado.");
  if (!catalog.monthInPlan(plan, month)) throw new InputError("Este mês fica fora do plano.");
}

/** Calendário, menu do sábado: liga ou desliga o supersábado do mês nesse dia (um por mês; ligar troca o anterior). */
export async function setPlanSuperSaturday(planId: string, day: string, on: boolean): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:planejar"),
    async ({ db, groupId }) => {
      if (!UUID.test(planId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new InputError("Dia inválido.");
      if (weekday(day) !== 6) throw new InputError("O supersábado deve ser um sábado.");
      await planMonthOrError(db, groupId, planId, `${day.slice(0, 8)}01`);
      await catalog.setSuperSaturday(db, planId, day, on);
      revalidate();
      return on ? "Supersábado marcado." : "Supersábado desmarcado.";
    },
  );
}

/** Calendário, menu do sábado: onde é a atividade desse dia (nulo tira). */
export async function setPlanSaturdayPlace(
  planId: string,
  day: string,
  place: SaturdayPlace | null,
): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:planejar"),
    async ({ db, groupId }) => {
      if (!UUID.test(planId) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new InputError("Dia inválido.");
      if (weekday(day) !== 6) throw new InputError("O local é de um sábado.");
      if (place !== null && !isSaturdayPlace(place)) throw new InputError("Local inválido.");
      await planMonthOrError(db, groupId, planId, `${day.slice(0, 8)}01`);
      await catalog.setSaturdayPlace(db, planId, day, place);
      revalidate();
      return place ? "Local do sábado salvo." : "Local do sábado retirado.";
    },
  );
}

/** Calendário, menu do sábado: a seção de serviço do mês desse sábado (nula tira). */
export async function setPlanServiceSection(
  planId: string,
  month: string,
  sectionId: string | null,
): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:planejar"),
    async ({ db, groupId }) => {
      if (!UUID.test(planId) || !/^\d{4}-\d{2}-01$/.test(month) || (sectionId !== null && !UUID.test(sectionId)))
        throw new InputError("Mês inválido.");
      await planMonthOrError(db, groupId, planId, month);
      await catalog.setServiceSection(db, planId, month, sectionId);
      revalidate();
      return sectionId ? "Seção de serviço salva." : "Seção de serviço retirada.";
    },
  );
}

export async function saveOrganizer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:configurar"),
    async ({ db, groupId }) => {
      await catalog.saveOrganizer(db, groupId, {
        id: optionalId(formData, "organizerId"),
        name: required(formData, "name", "o nome", 60),
        short: short(formData, "short", 12),
        external: flag(formData, "external"),
        commemorative: flag(formData, "commemorative"),
        courses: flag(formData, "courses"),
      });
      revalidate();
      return "Órgão salvo.";
    },
  );
}

export async function deleteOrganizer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:configurar"),
    async ({ db }) => {
      await catalog.deleteOrganizer(db, id(formData, "organizerId"));
      revalidate();
      return "Órgão excluído.";
    },
  );
}

export async function saveGroupRowColor(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:configurar"),
    async ({ db, groupId }) => {
      const color = text(formData, "color");
      if (!isAreaColor(color)) throw new InputError("Escolha a cor da linha Grupo.", "color");
      await catalog.saveGroupRowColor(db, groupId, color);
      revalidatePath("/acoes", "layout");
      return "Cor da linha Grupo salva.";
    },
  );
}

export async function saveArea(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:configurar"),
    async ({ db, groupId }) => {
      const color = text(formData, "color");
      const controlDirectorates = formData.getAll("controlDirectorate").map(String);
      if (!controlDirectorates.every(isDirectorate))
        throw new InputError("Selecione uma diretoria válida do Controle de Dados.");
      const homeAlertModules = formData.getAll("homeAlertModule").map(String);
      if (!homeAlertModules.every(isHomeAlertModule))
        throw new InputError("Selecione um módulo válido para os avisos.");
      await catalog.saveArea(db, groupId, {
        id: optionalId(formData, "areaId"),
        name: required(formData, "name", "o nome", 60),
        short: required(formData, "short", "a sigla", 16),
        color: isAreaColor(color) ? color : null,
        memberIds: ids(formData, "member"),
        memberOrder: flag(formData, "memberOrderChanged") ? ids(formData, "memberOrder") : null,
        controlDirectorates,
        homeAlertModules,
      });
      revalidate();
      return "Área salva.";
    },
  );
}

export async function deleteArea(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:configurar"),
    async ({ db }) => {
      await catalog.deleteArea(db, id(formData, "areaId"));
      revalidate();
      return "Área excluída.";
    },
  );
}

export async function saveSpace(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("espacos:configurar"),
    async ({ db, groupId }) => {
      // sem o campo (espaço que não precisa pedir), o link fica como está
      const requestUrl = formData.has("requestUrl") ? text(formData, "requestUrl") : null;
      if (requestUrl && (!/^https:\/\/\S+$/.test(requestUrl) || requestUrl.length > 500))
        throw new InputError("Use um endereço começando com https://", "requestUrl");
      await catalog.saveSpace(db, groupId, {
        id: optionalId(formData, "spaceId"),
        name: required(formData, "name", "o nome", 60),
        needsRequest: flag(formData, "needsRequest"),
        requestUrl,
      });
      revalidate();
      return "Espaço salvo.";
    },
  );
}

export async function deleteSpace(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("espacos:configurar"),
    async ({ db }) => {
      await catalog.deleteSpace(db, id(formData, "spaceId"));
      revalidate();
      return "Espaço excluído.";
    },
  );
}

/** Nova ordem de órgãos, áreas ou espaços (arrastar na lista). */
export async function reorder(kind: "orgaos" | "areas" | "espacos", ordered: string[]): Promise<ActionResult> {
  return runAction(
    () => permissionOrError(kind === "espacos" ? "espacos:configurar" : "acoes:configurar"),
    async ({ db, groupId }) => {
      await catalog.order(db, groupId, kind, ordered);
      revalidate();
      return { success: "Ordem salva.", tone: "neutral" };
    },
  );
}

export async function saveAlertPrefs(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksReaderOrError, async ({ db, groupId }) => {
    const scope = text(formData, "scope");
    if (!(ALERT_SCOPES as readonly string[]).includes(scope))
      throw new InputError("Escolha quais avisos ver.", "scope");
    const windowDays = Number(text(formData, "windowDays"));
    if (!Number.isInteger(windowDays) || windowDays < 1 || windowDays > 90)
      throw new InputError("Janela: de 1 a 90 dias.", "windowDays");
    await catalog.saveAlertPrefs(db, groupId, { scope: scope as AlertScope, windowDays });
    revalidatePath("/");
    return { success: "Avisos ajustados.", tone: "neutral" };
  });
}

// Revisão e realização (050) ----------------------------------------------------------------------------------------

/** Marca como revisados os itens escolhidos na tela de pendências (campos `task`, `event`, `check`). */
export async function reviewItems(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:revisar-acoes"),
    async ({ db, groupId }) => {
      const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const ids = (name: string) =>
        formData
          .getAll(name)
          .map(String)
          .filter((v) => uuid.test(v));
      const picked = { tasks: ids("task"), events: ids("event"), checks: ids("check") };
      if (!picked.tasks.length && !picked.events.length && !picked.checks.length) {
        throw new InputError("Escolha o que revisar.");
      }
      const total = await tasks.review(db, groupId, picked);
      revalidate();
      return `${total} ${total === 1 ? "item revisado" : "itens revisados"}.`;
    },
  );
}

/** Sinaliza um evento para revisar; ele entra em Revisar e confirmar. */
export async function flagEvent(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db }) => {
      await events.flagReview(db, id(formData, "eventId"));
      revalidate();
      return "Evento sinalizado para revisar.";
    },
  );
}

/** Realização de um evento do grupo depois da data: realizado, cancelado ou previsto de novo. */
export async function setEventOutcome(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(eventOutcomeOrError, async ({ db }) => {
    const raw = text(formData, "outcome");
    const outcome = raw === "realizado" || raw === "cancelado" ? raw : null;
    await events.setOutcome(db, id(formData, "eventId"), outcome);
    revalidate();
    return outcome === "realizado"
      ? "Evento realizado."
      : outcome === "cancelado"
        ? "Evento cancelado."
        : "Evento de volta ao calendário.";
  });
}

/**
 * Cartões de acompanhamento de uma ação, ou de todas as de um evento, pedidos ao abrir a janela "Acompanhar ação" (e de
 * novo depois de cada marca): a página não leva os cartões de todas as ações. Só leitura, sob RLS.
 */
export async function loadTrackingCards(target: TrackingTarget): Promise<{ cards?: TrackingCard[]; error?: string }> {
  const id = target && ("taskId" in target ? target.taskId : target.eventId);
  if (typeof id !== "string" || !UUID.test(id)) return { error: "Ação inválida." };
  const member = await tasksReaderOrError();
  if ("error" in member) return { error: member.error };
  try {
    const cards = await trackingCards(member, target);
    // evento sem ações: a janela abre só com a conversa dele
    if (cards.length || "eventId" in target) return { cards };
    return { error: "Ação não encontrada." };
  } catch (error) {
    console.error("cartões de acompanhamento", error);
    return { error: "Não foi possível abrir o acompanhamento. Tente de novo." };
  }
}

// Comentários ----------------------------------------------------------------------------------------------------------

function commentTarget(target: CommentTarget): CommentTarget {
  const id = target && ("taskId" in target ? target.taskId : target.eventId);
  if (typeof id !== "string" || !UUID.test(id)) throw new InputError("Ação inválida.");
  return "taskId" in target ? { taskId: id } : { eventId: id };
}

/** A conversa da ação ou do evento; abrir marca os avisos dela como lidos. */
export async function loadConversation(
  target: CommentTarget,
): Promise<{ conversation?: comments.Conversation; error?: string }> {
  const member = await tasksReaderOrError();
  if ("error" in member) return { error: member.error };
  try {
    const conversation = await comments.conversation(member, commentTarget(target));
    return conversation ? { conversation } : { error: "Conversa não encontrada." };
  } catch (error) {
    console.error("comentários", error);
    return { error: "Não foi possível abrir os comentários. Tente de novo." };
  }
}

/** Comenta, responde (`parentId`) ou, com `id`, muda o próprio comentário. O texto já vem com as menções por id. */
export async function saveComment(input: {
  target: CommentTarget;
  parentId?: string | null;
  id?: string | null;
  body: string;
}): Promise<ActionResult> {
  return runAction(tasksReaderOrError, async (member) => {
    const body = typeof input?.body === "string" ? input.body.trim() : "";
    if (!body) throw new InputError("Escreva o comentário.", "body");
    for (const id of [input.id, input.parentId])
      if (id != null && !UUID.test(id)) throw new InputError("Comentário inválido.");
    if (input.id) await comments.edit(member, input.id, body);
    else await comments.add(member, commentTarget(input.target), input.parentId ?? null, body);
    revalidate();
  });
}

export async function deleteComment(id: string): Promise<ActionResult> {
  return runAction(tasksReaderOrError, async (member) => {
    if (!UUID.test(id)) throw new InputError("Comentário inválido.");
    await comments.remove(member, id);
    revalidate();
  });
}

/** "Marcar todos como lidos", no sininho. */
export async function readAllNotices(): Promise<ActionResult> {
  return runAction(tasksReaderOrError, async (member) => {
    await comments.readAll(member);
  });
}
