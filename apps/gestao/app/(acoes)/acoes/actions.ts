"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import * as catalog from "@/lib/server/tasks/catalog";
import * as events from "@/lib/server/tasks/events";
import * as tasks from "@/lib/server/tasks/tasks";
import { tasksEditorOrError, tasksReaderOrError, tasksWriterOrError } from "@/lib/server/session";
import { parseOrigins } from "@/lib/tasks/labels";
import {
  ALERT_SCOPES,
  ATTENDANCE_ANSWERS,
  DEFAULT_CADENCE,
  DEFAULT_UNIT,
  PLAN_STATUSES,
  isAreaColor,
  isCheckValue,
  isTaskCadence,
  isTaskKind,
  isTaskUnit,
  isDueKind,
  type AlertScope,
  type AttendanceAnswer,
  type PlanStatus,
} from "@/lib/tasks/model";
import { date, id, notes, optional, optionalId, text } from "./form-data";

// Ações (032). As regras (quem pode marcar, sobreposição de reservas, um plano por ano) ficam nas funções SQL, que
// respondem em português; aqui só a leitura dos campos.

function revalidate() {
  revalidatePath("/acoes", "layout");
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
/** Responsáveis do campo múltiplo: `a:<associado>` ou `r:<área>`. */
function responsibles(data: FormData): ResponsibleRef[] {
  const out: ResponsibleRef[] = [];
  for (const value of data.getAll("responsible").map(String)) {
    const [type, ref] = value.split(":");
    if (!ref || !/^[0-9a-f-]{36}$/i.test(ref)) continue;
    if (type === "r") out.push({ areaId: ref });
    else if (type === "a") out.push({ associateId: ref });
  }
  return out;
}

// Ações ---------------------------------------------------------------------------------------------------------------

function readTask(data: FormData): tasks.TaskInput {
  const kind = text(data, "kind");
  if (!isTaskKind(kind)) throw new InputError("Escolha o tipo da ação.", "kind");
  const cadenceText = text(data, "cadence");
  const cadence = cadenceText ? cadenceText : DEFAULT_CADENCE[kind];
  if (!isTaskCadence(cadence)) throw new InputError("Escolha como a ação é acompanhada.", "cadence");
  const owners = responsibles(data);
  if (owners.length === 0) throw new InputError("Escolha pelo menos um responsável.", "responsible");
  const months = data
    .getAll("month")
    .map(Number)
    .filter((m) => Number.isInteger(m) && m >= 1 && m <= 12);
  const remind = text(data, "remindDays");
  const remindDays = remind ? Number(remind) : null;
  if (remindDays !== null && (!Number.isInteger(remindDays) || remindDays < 0 || remindDays > 120))
    throw new InputError("Avisar: de 0 a 120 dias antes.", "remindDays");
  const dateText = text(data, "dateText");
  if (dateText.length > 40) throw new InputError("Data em texto: no máximo 40 caracteres.", "dateText");
  const unitText = text(data, "unit") || DEFAULT_UNIT[kind];
  if (!isTaskUnit(unitText)) throw new InputError("Escolha por onde a ação é acompanhada.", "unit");
  const dueKind = text(data, "dueKind") || "dia";
  if (!isDueKind(dueKind)) throw new InputError("Prazo inválido.", "dueKind");
  const semesters = data
    .getAll("semester")
    .map(Number)
    .filter((n): n is 1 | 2 => n === 1 || n === 2);
  if (cadence === "semestral" && semesters.length === 0) throw new InputError("Marque os semestres.", "semester");
  const people = ids(data, "person");
  if (unitText === "pessoa" && people.length === 0) throw new InputError("Escolha as pessoas acompanhadas.", "person");
  // "no mês": o campo é AAAA-MM; o banco guarda o último dia
  const dueMonth = text(data, "dueMonth");
  const dueOn =
    dueKind === "mes"
      ? /^\d{4}-\d{2}$/.test(dueMonth)
        ? `${dueMonth}-01`
        : (() => {
            throw new InputError("Escolha o mês da ação.", "dueMonth");
          })()
      : date(data, "dueOn", "a data");
  return {
    id: optionalId(data, "taskId"),
    planId: id(data, "planId"),
    kind,
    cadence,
    title: required(data, "title", "o que é a ação", 160),
    short: short(data),
    eventId: optionalId(data, "eventId"),
    startsOn: date(data, "startsOn", "o início"),
    dueOn,
    dateText,
    months,
    sectionIds: unitText === "secao" ? ids(data, "section") : [],
    unit: unitText,
    groupLine: unitText === "secao" && flag(data, "groupLine"),
    semesters,
    people: unitText === "pessoa" ? people : [],
    dueKind,
    remindDays,
    notes: notes(data, "notes", 2000) ?? "",
    responsibles: owners,
    origins: parseOrigins(text(data, "origins")),
  };
}

export async function saveTask(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksWriterOrError, async ({ db, groupId }) => {
    const task = readTask(formData);
    await tasks.save(db, groupId, task);
    revalidate();
    return task.id ? "Ação salva." : "Ação cadastrada.";
  });
}

export async function deleteTask(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const result = await runAction(tasksWriterOrError, async ({ db }) => {
    await tasks.remove(db, id(formData, "taskId"));
    revalidate();
    return "Ação apagada.";
  });
  const back = text(formData, "voltar");
  if (!result.error && back.startsWith("/acoes")) redirect(back);
  return result;
}

/** Marca do acompanhamento (OK, NÃO, —, data feita, observação). OK numa ação única ou por seção grava a data de hoje
 * quando não vem data, para a ação sair das páginas dos meses seguintes. */
export async function setCheck(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksWriterOrError, async ({ db }) => {
    const valueText = text(formData, "value");
    if (valueText && !isCheckValue(valueText)) throw new InputError("Marca inválida.");
    const value = valueText && isCheckValue(valueText) ? valueText : null;
    const cadence = text(formData, "cadence");
    let doneOn = date(formData, "doneOn", "a data feita");
    if (!doneOn && value === "ok" && (cadence === "unica" || cadence === "semestral")) doneOn = todayInSaoPaulo();
    const note = notes(formData, "note", 500, "Observação");
    await tasks.setCheck(db, {
      taskId: id(formData, "taskId"),
      period: date(formData, "period", "o mês"),
      sectionId: optionalId(formData, "sectionId"),
      associateId: optionalId(formData, "associateId"),
      value,
      doneOn,
      note,
    });
    revalidate();
    return { success: value || doneOn || note ? "Marcado." : "Marca apagada.", tone: "neutral" };
  });
}

// Eventos ------------------------------------------------------------------------------------------------------------

function readEvent(data: FormData): events.EventInput {
  const startsOn = date(data, "startsOn", "a data do evento", true);
  const endsOn = date(data, "endsOn", "o fim do evento");
  if (endsOn && endsOn < startsOn) throw new InputError("O fim deve ser depois do início.", "endsOn");
  const link = text(data, "link");
  if (link && !/^https?:\/\//i.test(link)) throw new InputError("O link deve começar com http:// ou https://.", "link");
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
    highlight: flag(data, "highlight"),
    registrationUntil: date(data, "registrationUntil", "o prazo de inscrição"),
    link,
    attendance: flag(data, "attendance"),
    notes: notes(data, "notes", 2000) ?? "",
    sectionIds: ids(data, "section"),
  };
}

/** Salva o evento; no cadastro, pode já criar a ação de preparação (ou de inscrição, nos de outros órgãos). */
export async function saveEvent(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksWriterOrError, async ({ db, groupId }) => {
    const event = readEvent(formData);
    const eventId = await events.save(db, groupId, event);
    const follow = text(formData, "follow");
    if (!event.id && (follow === "preparacao" || follow === "inscricao" || follow === "evento")) {
      const people = responsibles(formData);
      if (people.length === 0) throw new InputError("Escolha quem responde pela ação do evento.", "responsible");
      const label =
        follow === "preparacao" ? "Preparação do" : follow === "inscricao" ? "Acompanhamento das inscrições –" : "";
      await tasks.save(db, groupId, {
        id: null,
        planId: event.planId,
        kind: follow,
        cadence: "mensal",
        title: label ? `${label} ${event.title}` : event.title,
        short: "",
        eventId,
        startsOn: date(formData, "followStartsOn", "o início do acompanhamento"),
        dueOn: follow === "inscricao" ? (event.registrationUntil ?? event.startsOn) : null,
        dateText: "",
        months: [],
        sectionIds: [],
        unit: follow === "inscricao" && ids(formData, "person").length ? "pessoa" : "grupo",
        groupLine: false,
        semesters: [],
        people: follow === "inscricao" ? ids(formData, "person") : [],
        dueKind: follow === "inscricao" ? "ate" : "dia",
        remindDays: null,
        notes: "",
        responsibles: people,
        origins: parseOrigins(text(formData, "origins")),
      });
    }
    revalidate();
    return event.id ? "Evento salvo." : "Evento cadastrado.";
  });
}

export async function deleteEvent(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  const result = await runAction(tasksWriterOrError, async ({ db }) => {
    await events.remove(db, id(formData, "eventId"));
    revalidate();
    return "Evento apagado.";
  });
  const back = text(formData, "voltar");
  if (!result.error && back.startsWith("/acoes")) redirect(back);
  return result;
}

export async function setAttendance(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksWriterOrError, async ({ db }) => {
    const answerText = text(formData, "answer");
    if (answerText && !(ATTENDANCE_ANSWERS as readonly string[]).includes(answerText))
      throw new InputError("Resposta inválida.");
    const code = optional(formData, "code");
    if (code && code.length > 8) throw new InputError("Código: no máximo 8 caracteres.", "code");
    await events.setAttendance(db, {
      eventId: id(formData, "eventId"),
      associateId: id(formData, "associateId"),
      answer: (answerText || null) as AttendanceAnswer | null,
      code,
    });
    revalidate();
    return { success: "Presença anotada.", tone: "neutral" };
  });
}

// Reservas -----------------------------------------------------------------------------------------------------------

function time(data: FormData, key: string, label: string) {
  const value = text(data, key);
  if (!value) return null;
  if (!/^\d{2}:\d{2}$/.test(value)) throw new InputError(`Confira ${label}.`, key);
  return value;
}

export async function saveBooking(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksWriterOrError, async ({ db, groupId, tasks: permissions }) => {
    const bookingId = optionalId(formData, "bookingId");
    const spaceId = optionalId(formData, "spaceId");
    if (!spaceId) throw new InputError("Escolha o espaço.", "spaceId");
    await events.saveBooking(db, groupId, {
      id: bookingId,
      spaceId,
      bookedOn: date(formData, "bookedOn", "a data", true),
      startsAt: time(formData, "startsAt", "o início"),
      endsAt: time(formData, "endsAt", "o fim"),
      eventId: optionalId(formData, "eventId"),
      sectionId: optionalId(formData, "sectionId"),
      areaId: optionalId(formData, "areaId"),
      notes: notes(formData, "notes", 300) ?? "",
    });
    revalidate();
    if (bookingId) return "Reserva salva.";
    return permissions.canReview ? "Reserva confirmada." : "Reserva pedida. Um Editor das Ações confirma.";
  });
}

export async function setBookingStatus(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db }) => {
    const status = text(formData, "status") === "confirmado" ? "confirmado" : "pedido";
    await events.setBookingStatus(db, id(formData, "bookingId"), status);
    revalidate();
    return status === "confirmado" ? "Reserva confirmada." : "Reserva voltou para pedido.";
  });
}

export async function deleteBooking(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksWriterOrError, async ({ db }) => {
    await events.removeBooking(db, id(formData, "bookingId"));
    revalidate();
    return "Reserva cancelada.";
  });
}

// Configurações ------------------------------------------------------------------------------------------------------

export async function savePlan(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db, groupId }) => {
    const year = Number(text(formData, "year"));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new InputError("Confira o ano.", "year");
    const status = text(formData, "status") || "rascunho";
    if (!(PLAN_STATUSES as readonly string[]).includes(status)) throw new InputError("Situação inválida.", "status");
    const planId = optionalId(formData, "planId");
    await catalog.savePlan(db, groupId, {
      id: planId,
      year,
      title: text(formData, "title").slice(0, 80),
      startsOn: date(formData, "startsOn", "o início do acompanhamento", true),
      status: status as PlanStatus,
      notes: notes(formData, "notes", 2000) ?? "",
    });
    revalidate();
    return planId ? "Plano salvo." : `Programa de ${year} criado.`;
  });
}

export async function savePlanMonth(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db }) => {
    await catalog.savePlanMonth(db, id(formData, "planId"), date(formData, "month", "o mês", true), {
      serviceSectionId: optionalId(formData, "serviceSectionId"),
      theme: text(formData, "theme").slice(0, 120),
      notes: notes(formData, "notes", 1000) ?? "",
    });
    revalidate();
    return { success: "Mês salvo.", tone: "neutral" };
  });
}

export async function saveOrganizer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db, groupId }) => {
    await catalog.saveOrganizer(db, groupId, {
      id: optionalId(formData, "organizerId"),
      name: required(formData, "name", "o nome", 60),
      short: short(formData, "short", 12),
      external: flag(formData, "external"),
      leadMonths: (() => {
        const lead = Number(text(formData, "leadMonths") || (flag(formData, "external") ? 4 : 2));
        if (!Number.isInteger(lead) || lead < 0 || lead > 24)
          throw new InputError("Antecedência: de 0 a 24 meses.", "leadMonths");
        return lead;
      })(),
      commemorative: flag(formData, "commemorative"),
    });
    revalidate();
    return "Órgão salvo.";
  });
}

export async function deleteOrganizer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db }) => {
    await catalog.deleteOrganizer(db, id(formData, "organizerId"));
    revalidate();
    return "Órgão apagado.";
  });
}

export async function saveArea(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db, groupId }) => {
    const color = text(formData, "color");
    await catalog.saveArea(db, groupId, {
      id: optionalId(formData, "areaId"),
      name: required(formData, "name", "o nome", 60),
      short: required(formData, "short", "a sigla", 16),
      color: isAreaColor(color) ? color : null,
      memberIds: ids(formData, "member"),
    });
    revalidate();
    return "Área salva.";
  });
}

export async function deleteArea(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db }) => {
    await catalog.deleteArea(db, id(formData, "areaId"));
    revalidate();
    return "Área apagada.";
  });
}

export async function saveSpace(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db, groupId }) => {
    await catalog.saveSpace(db, groupId, {
      id: optionalId(formData, "spaceId"),
      name: required(formData, "name", "o nome", 60),
      needsRequest: flag(formData, "needsRequest"),
    });
    revalidate();
    return "Espaço salvo.";
  });
}

export async function deleteSpace(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db }) => {
    await catalog.deleteSpace(db, id(formData, "spaceId"));
    revalidate();
    return "Espaço apagado.";
  });
}

/** Nova ordem de órgãos, áreas ou espaços (arrastar na lista). */
export async function reorder(kind: "orgaos" | "areas" | "espacos", ordered: string[]): Promise<ActionResult> {
  return runAction(tasksEditorOrError, async ({ db, groupId }) => {
    await catalog.order(db, groupId, kind, ordered);
    revalidate();
    return { success: "Ordem salva.", tone: "neutral" };
  });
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
