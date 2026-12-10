"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { isAdultMark, isSaturday, isYouthMark, type AdultMark, type YouthMark } from "@/lib/associates/attendance";
import * as attendance from "@/lib/server/associates/attendance";
import type { AdultCellRef, YouthCellRef } from "@/lib/server/associates/attendance";
import { associatesEditorOrError } from "@/lib/server/session";

// Frequência (071): a grade grava na hora, célula ou seleção inteira. As marcas não revalidam a página (a grade
// guarda o estado e a próxima visita lê de novo); lançamentos e sábados sem atividade revalidam.

const editor = () => associatesEditorOrError("Só Editores do Associados lançam a frequência.");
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
  return runAction(editor, async ({ db, groupId }) => {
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
  });
}

export async function saveSession(id: string | null, day: string, label: string): Promise<ActionResult> {
  return runAction(editor, async ({ db, groupId }) => {
    if (id !== null && !UUID.test(id)) throw new InputError("Lançamento inválido.");
    if (!DATE.test(day)) throw new InputError("Informe a data.");
    const clean = label.trim();
    if (clean.length > 40) throw new InputError("O rótulo tem no máximo 40 caracteres.");
    await attendance.saveSession(db, groupId, id, day, clean || null);
    revalidatePath("/associados/frequencia", "layout");
  });
}

export async function deleteSession(id: string): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    if (!UUID.test(id)) throw new InputError("Lançamento inválido.");
    await attendance.deleteSession(db, id);
    revalidatePath("/associados/frequencia", "layout");
  });
}
