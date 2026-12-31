"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import {
  isAdultMark,
  isSaturday,
  isRollCallMark,
  isYouthMark,
  longDay,
  ROLL_CALL_MARKS,
  type AdultMark,
  type RollCall,
  type YouthMark,
} from "@/lib/associates/attendance";
import * as attendance from "@/lib/server/associates/attendance";
import * as alerts from "@/lib/server/associates/attendance-alerts";
import type { AdultCellRef, YouthCellRef } from "@/lib/server/associates/attendance";
import { memberOrError, permissionOrError } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import * as eventsData from "@/lib/server/tasks/events";
import type { TaskFormContext } from "@/components/tasks/task-dialog";
import { formAccess } from "@/lib/tasks/access";
import type { EventRow, TaskRow } from "@/lib/tasks/model";

// Frequência (071): a grade grava na hora, célula ou seleção inteira. As marcas não revalidam a página (a grade
// guarda o estado e a próxima visita lê de novo); lançamentos e sábados sem atividade revalidam.

const editor = () => permissionOrError("frequencia:lancar", "Você não tem permissão para lançar a frequência.");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CELLS = 5000;

function youthCells(value: unknown): YouthCellRef[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_CELLS)
    throw new InputError("Seleção inválida. Recarregue a página.");
  return value.map((c) => {
    const cell = c as Record<string, unknown>;
    if (
      typeof cell?.associate_id !== "string" ||
      !UUID.test(cell.associate_id) ||
      typeof cell.section_id !== "string" ||
      !UUID.test(cell.section_id) ||
      typeof cell.day !== "string" ||
      !DATE.test(cell.day) ||
      !isSaturday(cell.day)
    )
      throw new InputError("Seleção inválida. Recarregue a página.");
    return { associate_id: cell.associate_id, section_id: cell.section_id, day: cell.day };
  });
}

function adultCells(value: unknown): AdultCellRef[] {
  if (!Array.isArray(value) || !value.length || value.length > MAX_CELLS)
    throw new InputError("Seleção inválida. Recarregue a página.");
  return value.map((c) => {
    const cell = c as Record<string, unknown>;
    if (
      typeof cell?.session_id !== "string" ||
      !UUID.test(cell.session_id) ||
      typeof cell.associate_id !== "string" ||
      !UUID.test(cell.associate_id)
    )
      throw new InputError("Seleção inválida. Recarregue a página.");
    return { session_id: cell.session_id, associate_id: cell.associate_id };
  });
}

export async function setYouthMarks(cells: YouthCellRef[], mark: YouthMark | null): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (mark !== null && !isYouthMark(mark)) throw new InputError("Marca inválida.");
    await attendance.setYouth(db, groupId, youthCells(cells), mark);
  });
}

export async function setAdultMarks(cells: AdultCellRef[], mark: AdultMark | null): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (mark !== null && !isAdultMark(mark)) throw new InputError("Marca inválida.");
    await attendance.setAdult(db, groupId, adultCells(cells), mark);
  });
}

/** Marca e observação de um adulto num lançamento (a observação acompanha a marca). */
export async function setAdultNote(cell: AdultCellRef, mark: AdultMark, note: string | null): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (!isAdultMark(mark)) throw new InputError("Marca inválida.");
    if (note !== null && (typeof note !== "string" || note.trim().length > 500))
      throw new InputError("Escreva até 500 caracteres na observação.");
    await attendance.setAdultNote(db, groupId, adultCells([cell])[0], mark, note);
  });
}

export async function setReview(
  youth: YouthCellRef[],
  adult: AdultCellRef[],
  status: "para_revisar" | "revisado",
): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (status !== "para_revisar" && status !== "revisado") throw new InputError("Situação inválida.");
    await attendance.setReview(
      db,
      groupId,
      youth.length ? youthCells(youth) : [],
      adult.length ? adultCells(adult) : [],
      status,
    );
  });
}

export async function setSectionOff(sectionId: string, day: string, off: boolean): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    if (!UUID.test(sectionId) || !DATE.test(day) || !isSaturday(day)) throw new InputError("Data inválida.");
    await attendance.setSectionOff(db, sectionId, day, off);
    revalidatePath("/associados/frequencia", "layout");
    revalidatePath("/rapido/frequencia");
  });
}

/**
 * Configurações › Frequência: grava de uma vez os períodos de atividades alterados (datas vazias = ano inteiro) e o
 * percentual dos adultos a destacar (vazio = sem destaque). Só o que mudou vem do cliente.
 */
export async function saveAttendanceSettings(input: {
  periods: { year: number; startsOn: string; endsOn: string }[];
  highlight?: string;
}): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("frequencia:configurar"),
    async ({ db, groupId }) => {
      const periods = (Array.isArray(input?.periods) ? input.periods : [])
        .slice(0, 20)
        .map(({ year, startsOn, endsOn }) => {
          if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new InputError("Ano inválido.");
          if (!startsOn && !endsOn) return { year, period: null };
          if (!DATE.test(startsOn ?? "") || !DATE.test(endsOn ?? ""))
            throw new InputError(`${year}: informe o reinício e o encerramento, ou deixe os dois vazios.`);
          if (!startsOn.startsWith(`${year}-`) || !endsOn.startsWith(`${year}-`))
            throw new InputError(`${year}: as duas datas precisam ser de ${year}.`);
          if (startsOn > endsOn) throw new InputError(`${year}: o reinício vem antes do encerramento.`);
          return { year, period: { startsOn, endsOn } };
        });
      let pct: number | null | undefined;
      if (typeof input?.highlight === "string") {
        const clean = input.highlight.trim().replace("%", "");
        pct = clean ? Number(clean) : null;
        if (pct !== null && (!Number.isInteger(pct) || pct < 1 || pct > 100))
          throw new InputError("Destaque: informe um percentual inteiro de 1 a 100, ou deixe vazio.");
      }
      for (const { year, period } of periods) await attendance.setPeriod(db, groupId, year, period);
      if (pct !== undefined) await attendance.setAdultHighlight(db, groupId, pct);
      revalidatePath("/associados/frequencia", "layout");
      revalidatePath("/associados/configuracoes/frequencia");
    },
  );
}

/**
 * Chamada do registro rápido (com sinal ou pela fila): grava OK/F/FJ/– de um sábado e uma seção. Como as marcas das Ações,
 * compara com a marca atual: igual à desejada = já feito; igual à `base` = grava; outra = alguém mudou desde então,
 * recusa tudo com `conflict` (a fila oferece "Enviar por cima", `force`).
 */
export async function saveRollCall(call: RollCall, force = false): Promise<ActionResult & { conflict?: boolean }> {
  let conflict = false;
  const result = await runAction(editor, async ({ db, groupId }) => {
    if (!UUID.test(call?.sectionId ?? "") || !DATE.test(call?.day ?? "") || !isSaturday(call.day))
      throw new InputError("Chamada inválida. Recarregue a página.");
    const cells = Array.isArray(call.cells) ? call.cells : [];
    if (!cells.length || cells.length > 500) throw new InputError("Chamada inválida. Recarregue a página.");
    for (const cell of cells)
      if (
        !UUID.test(cell?.associateId ?? "") ||
        !isRollCallMark(cell.want) ||
        (cell.base !== null && !isYouthMark(cell.base))
      )
        throw new InputError("Chamada inválida. Recarregue a página.");
    const current = await attendance.youthMarksAt(
      db,
      groupId,
      call.sectionId,
      call.day,
      cells.map((c) => c.associateId),
    );
    const todo = cells.filter((cell) => (current.get(cell.associateId) ?? null) !== cell.want);
    const changed = todo.filter((cell) => (current.get(cell.associateId) ?? null) !== cell.base);
    if (changed.length && !force) {
      conflict = true;
      throw new InputError(
        `${changed.length === 1 ? "1 marca mudou" : `${changed.length} marcas mudaram`} na grade desde a chamada. Confira na Frequência ou envie por cima.`,
      );
    }
    for (const mark of ROLL_CALL_MARKS) {
      const refs = todo
        .filter((cell) => cell.want === mark)
        .map((cell) => ({ associate_id: cell.associateId, section_id: call.sectionId, day: call.day }));
      if (refs.length) await attendance.setYouth(db, groupId, refs, mark);
    }
  });
  return conflict ? { ...result, conflict } : result;
}

/** DME dá OK no alerta de faltas do jovem: as faltas até `throughDay` deixam de contar. */
export async function acknowledgeAbsences(associateId: string, throughDay: string): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (!UUID.test(associateId) || !DATE.test(throughDay))
      throw new InputError("Alerta inválido. Recarregue a página.");
    await alerts.acknowledgeAbsences(db, groupId, associateId, throughDay);
    revalidatePath("/associados/frequencia", "layout");
    revalidatePath("/");
  });
}

function revalidateSessions() {
  revalidatePath("/associados/frequencia", "layout");
  revalidatePath("/presenca");
  revalidatePath("/rapido/presenca");
  revalidatePath("/");
}

export async function loadSessionEventEditor(sessionId: string) {
  let data: { event: EventRow; task: TaskRow | undefined; context: TaskFormContext } | undefined;
  const result = await runAction(
    () => permissionOrError("acoes:criar"),
    async (member) => {
      if (!member.can("frequencia:ver") || !UUID.test(sessionId)) throw new InputError("Lançamento inválido.");
      const [editable] = await attendance.editableSessionEvents(member, [sessionId]);
      const event = editable ? await eventsData.get(member.db, member.groupId, editable.event_id) : null;
      if (!event) throw new InputError("Você não pode editar este evento no Ações.");
      const [ctx, linked] = await Promise.all([
        tasksContext(member, String(event.planYear)),
        tasksData.list(member.db, member.groupId, { eventIds: [event.id] }),
      ]);
      if (!ctx.plan || ctx.plan.id !== event.planId) throw new InputError("Plano do evento não encontrado.");
      data = {
        event,
        task: linked.find((item) => item.kind === "evento"),
        context: {
          plan: ctx.plan,
          areas: ctx.areas,
          adults: ctx.adults,
          sections: ctx.sections,
          events: ctx.events,
          organizers: ctx.organizers,
          today: ctx.today,
          superSaturdays: ctx.superSaturdays,
          origins: ctx.origins,
          ...formAccess(member, ctx.plan.status),
        },
      };
    },
  );
  return { ...result, data };
}

export async function addEventSession(eventId: string): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (!UUID.test(eventId)) throw new InputError("Selecione um evento válido.");
    await attendance.linkSession(db, groupId, eventId, null);
    revalidateSessions();
  });
}

export async function saveSession(id: string | null, day: string | null, label: string): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (id !== null && !UUID.test(id)) throw new InputError("Lançamento inválido.");
    if (day === null ? id === null : !DATE.test(day)) throw new InputError("Informe a data.");
    const clean = label.trim().toLocaleUpperCase("pt-BR");
    if (clean.length > 40) throw new InputError("O rótulo tem no máximo 40 caracteres.");
    await attendance.saveSession(db, groupId, id, day, clean || null);
    revalidateSessions();
  });
}

/**
 * Muda a data de um lançamento dos adultos; as marcas e as respostas da previsão são dele e vão junto (o banco deixa as
 * respostas para revisar). O avulso muda aqui (`frequencia:lancar`); o vinculado, pelo evento do Ações, que leva a mesma
 * duração e traz o lançamento (`attendance_event_sync`). `from` = data que a tela mostrava.
 */
export async function changeSessionDate(_previous: ActionResult, data: FormData): Promise<ActionResult> {
  return runAction(memberOrError, async (member) => {
    const { db, groupId } = member;
    const [id, from, day] = ["sessionId", "from", "day"].map((key) => String(data.get(key) ?? ""));
    if (!UUID.test(id)) throw new InputError("Lançamento inválido. Recarregue a página.");
    if (!DATE.test(day)) throw new InputError("Informe a nova data.", "day");
    const session = await attendance.session(db, groupId, id);
    if (!session) throw new InputError("Lançamento não encontrado. Recarregue a página.");
    if (session.day !== from) throw new InputError("A data já mudou desde que você abriu a tela. Recarregue a página.");
    if (day === from) throw new InputError("Escolha outra data.", "day");
    if (session.event_id) {
      const [editable] = await attendance.editableSessionEvents(member, [id]);
      const event = editable ? await eventsData.get(db, groupId, session.event_id) : null;
      if (!event) throw new InputError("Você não pode alterar este evento no Ações.");
      if (event.parts.length || event.alternatives.length)
        throw new InputError("Este evento tem partes ou datas alternativas. Mude as datas em “Editar evento…”.", "day");
      if (day.slice(0, 4) !== from.slice(0, 4))
        throw new InputError("Para levar o evento a outro ano, use “Editar evento…”.", "day");
      await eventsData.save(db, groupId, eventsData.onDay(event, day), event.pendingFields);
      revalidatePath("/acoes", "layout");
    } else {
      if (!member.can("frequencia:lancar"))
        throw new InputError("Só quem lança a frequência muda a data de um lançamento.");
      await attendance.saveSession(db, groupId, id, day, session.label);
    }
    revalidateSessions();
    return `Data mudada para ${longDay(day)}.`;
  });
}

/** Ordem dos lançamentos de adultos numa mesma data (arrastar na grade ou setas na alça). */
export async function moveSession(id: string, target: string, place: "before" | "after"): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (!UUID.test(id) || !UUID.test(target)) throw new InputError("Lançamento inválido.");
    if (place !== "before" && place !== "after") throw new InputError("Posição inválida.");
    await attendance.moveSession(db, groupId, id, target, place);
    revalidateSessions();
  });
}

export async function deleteSession(id: string): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    if (!UUID.test(id)) throw new InputError("Lançamento inválido.");
    await attendance.deleteSession(db, id);
    revalidateSessions();
  });
}
