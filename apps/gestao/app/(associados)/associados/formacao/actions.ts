"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import {
  MARK_KINDS,
  markDecision,
  maxLevel,
  parseLevelNeed,
  parseLineKey,
  type TrainingLine,
  type TrainingMark,
} from "@/lib/associates/training";
import { parseMoneyToCents } from "@/lib/money";
import * as training from "@/lib/server/associates/training";
import { permissionOrError } from "@/lib/server/session";
import { id, ids, notes, optionalId, text } from "../form-data";

// Plano de formação (Doc 19): só quem tem `formacao:editar` grava; as regras ficam nas funções SQL training_*.

function revalidate() {
  revalidatePath("/associados", "layout");
  revalidatePath("/acoes", "layout");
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

/** Necessidades (JSON do editor): `level` = chave de um nível (sem linha/ramo, recusada) ou `title` = texto; `done`, `doneOn`, `month` e `events`. */
function readNeeds(data: FormData): training.NeedInput[] {
  return parseList(data, "needs").map((item) => {
    const done = item.done === true;
    const doneOn = done && /^\d{4}-\d{2}-\d{2}$/.test(String(item.doneOn ?? "")) ? String(item.doneOn) : null;
    const plan = {
      id: String(item.id ?? ""),
      done,
      doneOn,
      month: month(String(item.month ?? "")),
      eventIds: Array.isArray(item.events) ? item.events.map(String) : [],
    };
    const target = parseLevelNeed(String(item.level ?? ""));
    if (target) return { ...plan, ...target, title: null };
    if (item.level) throw new InputError("Escolha a linha/ramo de cada necessidade.");
    const title = String(item.title ?? "").trim();
    if (!title) throw new InputError("Escolha ou escreva cada necessidade, ou remova a linha vazia.");
    if (title.length > 80) throw new InputError("Necessidade: no máximo 80 caracteres.");
    return { ...plan, line: null, branch: null, level: null, title };
  });
}

export async function saveTrainingAdult(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      const associateId = optionalId(formData, "associateId");
      if (!associateId) throw new InputError("Escolha o adulto.", "associateId");
      await training.saveAdult(db, associateId, {
        advisorId: optionalId(formData, "advisorId"),
        notes: notes(formData, "notes", 500, "Observação"),
        lines: readLines(formData),
        needs: readNeeds(formData),
        version: text(formData, "version"),
      });
      revalidate();
      return "Plano de formação salvo.";
    },
  );
}

export async function removeTrainingAdult(associateId: string): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      const data = new FormData();
      data.set("associateId", associateId);
      await training.removeAdult(db, id(data, "associateId"));
      revalidate();
      return { success: "Registros do plano excluídos.", tone: "neutral" };
    },
  );
}

/** Não realizado, com o motivo (as outras situações são as caixas, em `markTraining`). */
export async function setTrainingNotDone(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      const reason = notes(formData, "reason", 300, "Motivo");
      if (!reason) throw new InputError("Informe por que não foi realizado.", "reason");
      await training.setStatus(db, {
        eventId: id(formData, "eventId"),
        associateId: id(formData, "associateId"),
        status: "nao_realizado",
        reason,
      });
      revalidate();
      return { success: "Situação salva.", tone: "neutral" };
    },
  );
}

export async function setTrainingFunded(formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      await training.setFunded(
        db,
        id(formData, "eventId"),
        id(formData, "associateId"),
        text(formData, "funded") === "on",
      );
      revalidate();
      return { success: "Custeio salvo.", tone: "neutral" };
    },
  );
}

/**
 * Uma caixa da previsão (Inscrito, Realizado ou a escolha de um curso), da tela ou da fila sem sinal. `base` = o que a
 * pessoa via: se outra mudou desde então, recusa com `conflict`; `force` grava por cima.
 */
export async function markTraining(
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult & { conflict?: boolean }> {
  let conflict = false;
  const result = await runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      const kind = MARK_KINDS.find((k) => k === text(formData, "kind"));
      if (!kind) throw new InputError("Marca inválida. Recarregue a página.");
      const mark: TrainingMark = {
        kind,
        associateId: id(formData, "associateId"),
        eventId: kind === "curso" ? id(formData, "eventId") : "",
        needId: kind === "curso" ? "" : id(formData, "needId"),
        value: text(formData, "value"),
        base: text(formData, "base"),
      };
      const done = { success: "Marcado.", tone: "neutral" as const };
      if (text(formData, "force") !== "1") {
        const decision = markDecision(mark, await training.currentMark(db, mark));
        if (decision === "conflito") conflict = true;
        if (decision !== "gravar") {
          revalidate();
          return conflict ? { error: "Esta linha mudou desde que você abriu a tela." } : done;
        }
      }
      await training.setMark(db, mark);
      revalidate();
      return done;
    },
  );
  return conflict ? { ...result, conflict } : result;
}

/** 1º dia de um mês ("2027-03-01"), ou vazio. */
function month(value: string): string | null {
  if (!value) return null;
  if (!/^20\d{2}-(0[1-9]|1[0-2])-01$/.test(value)) throw new InputError("Confira o mês.", "month");
  return value;
}

/** Os cursos que atendem a uma necessidade e o mês em que acompanhar. */
export async function planTraining(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      await training.planNeed(db, id(formData, "needId"), ids(formData, "eventId"), month(text(formData, "month")));
      revalidate();
      return "Planejamento salvo.";
    },
  );
}

/** "Está certo assim": tira o aviso de inscrição de um curso escolhido (`needId` repetido). */
export async function acceptTrainingIssue(formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      const eventId = id(formData, "eventId");
      for (const needId of ids(formData, "needId")) await training.reviewNeed(db, needId, eventId);
      revalidate();
      return { success: "Aviso conferido.", tone: "neutral" };
    },
  );
}

export async function saveTrainingPrice(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("formacao:editar"),
    async ({ db }) => {
      const value = text(formData, "price");
      const cents = value ? parseMoneyToCents(value) : null;
      if (value && (cents === null || cents < 0)) throw new InputError("Confira o valor.", "price");
      await training.setPrice(db, id(formData, "eventId"), cents);
      revalidate();
      return "Valor salvo.";
    },
  );
}
