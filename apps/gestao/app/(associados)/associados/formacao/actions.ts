"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { todayISO } from "@/lib/associates/model";
import {
  isActionKind,
  isParticipationStatus,
  maxLevel,
  parseLevelNeed,
  parseLineKey,
  type ParticipationStatus,
  type TrainingLine,
} from "@/lib/associates/training";
import { parseMoneyToCents } from "@/lib/money";
import * as training from "@/lib/server/associates/training";
import { associatesEditorOrError } from "@/lib/server/session";
import { date, id, ids, notes, optionalId, text } from "../form-data";

// Plano de formação (Doc 19): só o Editor do Associados grava; as regras ficam nas funções SQL training_*.

function revalidate() {
  revalidatePath("/associados", "layout");
  revalidatePath("/");
}

function parseList(data: FormData, key: string): Record<string, unknown>[] {
  try {
    const list: unknown = JSON.parse(text(data, key) || "[]");
    if (Array.isArray(list) && list.length <= 60) return list as Record<string, unknown>[];
  } catch {
    // cai no erro abaixo
  }
  throw new InputError("Confira a situação formativa e as necessidades.");
}

/** Situação por linha/ramo (JSON do editor: `key` da linha, `completed`, `course`). */
function readLines(data: FormData): TrainingLine[] {
  const seen = new Set<string>();
  return parseList(data, "lines").map((item) => {
    const key = String(item.key ?? "");
    const ref = parseLineKey(key);
    const completed = Number(item.completed);
    const course = Number(item.course);
    if (!ref) throw new InputError("Escolha a linha/ramo de cada situação.");
    if (seen.has(key)) throw new InputError("Cada linha/ramo só pode aparecer uma vez na situação formativa.");
    seen.add(key);
    const valid = (n: number) => Number.isInteger(n) && n >= 0 && n <= maxLevel(ref.line);
    if (!valid(completed) || !valid(course)) throw new InputError("Confira a situação formativa.");
    return { ...ref, completed, course };
  });
}

/** Necessidades (JSON do editor): `level` = chave de um nível (sem linha/ramo, recusada), ou `title` = texto; `done` e `doneOn`. */
function readNeeds(data: FormData): training.NeedInput[] {
  return parseList(data, "needs").map((item) => {
    const done = item.done === true;
    const doneOn = done && /^\d{4}-\d{2}-\d{2}$/.test(String(item.doneOn ?? "")) ? String(item.doneOn) : null;
    const target = parseLevelNeed(String(item.level ?? ""));
    if (target) return { ...target, title: null, done, doneOn };
    if (item.level) throw new InputError("Escolha a linha/ramo de cada necessidade.");
    const title = String(item.title ?? "").trim();
    if (!title) throw new InputError("Escolha ou escreva cada necessidade, ou remova a linha vazia.");
    if (title.length > 80) throw new InputError("Necessidade: no máximo 80 caracteres.");
    return { line: null, branch: null, level: null, title, done, doneOn };
  });
}

export async function saveTrainingAdult(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(associatesEditorOrError, async ({ db }) => {
    const associateId = optionalId(formData, "associateId");
    if (!associateId) throw new InputError("Escolha o adulto.", "associateId");
    await training.saveAdult(db, associateId, {
      advisorId: optionalId(formData, "advisorId"),
      notes: notes(formData, "notes", 500, "Observação"),
      lines: readLines(formData),
      needs: readNeeds(formData),
    });
    revalidate();
    return "Plano de formação salvo.";
  });
}

export async function removeTrainingAdult(associateId: string): Promise<ActionResult> {
  return runAction(associatesEditorOrError, async ({ db }) => {
    const data = new FormData();
    data.set("associateId", associateId);
    await training.removeAdult(db, id(data, "associateId"));
    revalidate();
    return { success: "Registros do plano apagados.", tone: "neutral" };
  });
}

/** Grava a situação do alvo do formulário: um curso (`eventId` + `associateId`) ou uma ação (`actionId`). */
async function writeStatus(
  db: Parameters<typeof training.setPrice>[0],
  data: FormData,
  status: ParticipationStatus,
  reason: string | null,
) {
  const actionId = optionalId(data, "actionId");
  if (actionId) await training.setActionStatus(db, actionId, status, reason);
  else
    await training.setParticipation(db, {
      eventId: id(data, "eventId"),
      associateId: id(data, "associateId"),
      status,
      reason,
      funded: text(data, "funded") === "on",
    });
}

/** Situação e custeio de uma pessoa num curso, ou situação de uma ação. */
export async function setTrainingStatus(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(associatesEditorOrError, async ({ db }) => {
    const status = text(formData, "status");
    if (!isParticipationStatus(status)) throw new InputError("Situação inválida.");
    const reason = status === "nao_realizado" ? notes(formData, "reason", 300, "Motivo") : null;
    if (status === "nao_realizado" && !reason) throw new InputError("Informe por que não foi realizado.", "reason");
    await writeStatus(db, formData, status, reason);
    revalidate();
    return { success: "Situação salva.", tone: "neutral" };
  });
}

/**
 * Marca realizado e grava a situação formativa confirmada pela DME, com as necessidades que ela disse resolvidas. O
 * APF, a observação e as demais necessidades são os do banco. Repetir o envio dá o mesmo resultado.
 */
export async function completeTraining(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(associatesEditorOrError, async ({ db, groupId }) => {
    const associateId = id(formData, "associateId");
    const lines = readLines(formData);
    const resolved = new Set(ids(formData, "needId"));
    const doneOn = date(formData, "doneOn", "a data", true);
    const adult = (await training.adults(db, groupId, todayISO())).find((a) => a.id === associateId);
    if (!adult) throw new InputError("Adulto não encontrado. Recarregue a página.");
    await writeStatus(db, formData, "realizado", null);
    if (adult.registered || lines.length || resolved.size)
      await training.saveAdult(db, associateId, {
        advisorId: adult.advisorId,
        notes: adult.notes,
        lines,
        needs: adult.needs.map((need) =>
          resolved.has(need.id) && !need.done ? { ...need, done: true, doneOn } : need,
        ),
      });
    revalidate();
    return "Realização registrada.";
  });
}

export async function saveTrainingPrice(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(associatesEditorOrError, async ({ db }) => {
    const value = text(formData, "price");
    const cents = value ? parseMoneyToCents(value) : null;
    if (value && (cents === null || cents < 0)) throw new InputError("Confira o valor.", "price");
    await training.setPrice(db, id(formData, "eventId"), cents);
    revalidate();
    return "Valor salvo.";
  });
}

export async function saveTrainingAction(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(associatesEditorOrError, async ({ db }) => {
    const actionId = optionalId(formData, "actionId");
    const associateId = optionalId(formData, "associateId");
    if (!associateId) throw new InputError("Escolha o adulto.", "associateId");
    const kind = text(formData, "kind");
    if (!isActionKind(kind)) throw new InputError("Escolha o tipo da ação.", "kind");
    const target = kind === "concluir" ? parseLevelNeed(text(formData, "level")) : null;
    if (kind === "concluir" && !target) throw new InputError("Escolha o nível a concluir e a linha/ramo.", "level");
    const title = text(formData, "title");
    if (title.length < 2 || title.length > 200) throw new InputError("Descreva a ação (2 a 200 caracteres).", "title");
    const year = Number(text(formData, "year"));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new InputError("Confira o ano.", "year");
    const month = text(formData, "month") ? Number(text(formData, "month")) : null;
    if (month !== null && !(Number.isInteger(month) && month >= 1 && month <= 12))
      throw new InputError("Confira o mês.", "month");
    await training.saveAction(db, {
      id: actionId,
      associateId,
      kind,
      title,
      line: target?.line ?? null,
      branch: target?.branch ?? null,
      level: target?.level ?? null,
      year,
      month,
    });
    revalidate();
    return actionId ? "Ação salva." : "Ação incluída.";
  });
}

export async function deleteTrainingAction(actionId: string): Promise<ActionResult> {
  return runAction(associatesEditorOrError, async ({ db }) => {
    const data = new FormData();
    data.set("actionId", actionId);
    await training.removeAction(db, id(data, "actionId"));
    revalidate();
    return { success: "Ação excluída.", tone: "neutral" };
  });
}
