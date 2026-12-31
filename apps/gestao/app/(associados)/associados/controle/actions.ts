"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { isControlStatus, statusLabels } from "@/lib/associates/controls";
import { canReviewRenewal, canStandardizeControls } from "@/lib/associates/access";
import * as controls from "@/lib/server/associates/controls";
import { reviewRegistration } from "@/lib/server/associates/registration-reviews";
import { permissionOrError } from "@/lib/server/session";
import { date, id, notes, text } from "../form-data";

// Situação de um item para um associado ou um familiar (041). Item inativo e público que não se aplica: recusados
// na função SQL.

/** Pessoa da situação: `relativeId` (familiar) ou `associateId`. */
const person = (data: FormData) =>
  text(data, "relativeId")
    ? { id: id(data, "relativeId"), relative: true }
    : { id: id(data, "associateId"), relative: false };

const editor = () => permissionOrError("controle:editar", "Sem permissão para alterar o controle de dados.");
const standardizeEditor = () =>
  permissionOrError("controle:configurar", "Sem permissão para padronizar o controle de dados.");

type StandardizePerson = { id: string; relative: boolean };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function standardizePeople(value: string): StandardizePerson[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new InputError("Não foi possível ler a lista de associados. Recarregue a página.");
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.length > 1000)
    throw new InputError("A lista de pessoas é inválida. Recarregue a página.");
  const seen = new Set<string>();
  return parsed.map((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry))
      throw new InputError("A lista de pessoas é inválida. Recarregue a página.");
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== "string" || !UUID.test(row.id) || typeof row.relative !== "boolean")
      throw new InputError("A lista de pessoas é inválida. Recarregue a página.");
    const key = `${row.relative ? "r" : "a"}:${row.id}`;
    if (seen.has(key)) throw new InputError("A lista de pessoas contém repetição.");
    seen.add(key);
    return { id: row.id, relative: row.relative };
  });
}

export async function setControlStatus(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    // em branco: o item mostra um valor (ano ou data) e ele foi informado; a função SQL marca ok ou recusa
    const status = text(formData, "status") || null;
    if (status !== null && !isControlStatus(status)) throw new InputError("Escolha a situação.", "status");
    const year = text(formData, "valueYear");
    const valueYear = year ? Number(year) : null;
    if (valueYear !== null && (!Number.isInteger(valueYear) || valueYear < 1900 || valueYear > 2100))
      throw new InputError("Ano: de 1900 a 2100.", "valueYear");
    await controls.setStatus(db, {
      person: person(formData),
      itemId: id(formData, "itemId"),
      status,
      statusDate: date(formData, "statusDate", "a data da situação", false),
      validUntil: date(formData, "validUntil", "a validade"),
      valueYear,
      note: notes(formData, "note", 200, "Observação"),
    });
    revalidatePath("/associados", "layout");
    revalidatePath("/");
    return `Situação salva: ${statusLabels[status ?? "ok"]}.`;
  });
}

export async function clearControlStatus(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(editor, async ({ db }) => {
    await controls.clearStatus(db, person(formData), id(formData, "itemId"));
    revalidatePath("/associados", "layout");
    revalidatePath("/");
    return { success: "Situação excluída: sem registro.", tone: "neutral" };
  });
}

export async function standardizeControlStatus(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(standardizeEditor, async ({ db, can }) => {
    if (!canStandardizeControls({ can })) throw new InputError("Sem permissão para padronizar o controle de dados.");
    const statusValue = text(formData, "status");
    const status = statusValue || null;
    if (status !== null && !isControlStatus(status)) throw new InputError("Escolha uma situação.", "status");
    const year = text(formData, "valueYear");
    const valueYear = year ? Number(year) : null;
    if (valueYear !== null && (!Number.isInteger(valueYear) || valueYear < 1900 || valueYear > 2100))
      throw new InputError("Ano: de 1900 a 2100.", "valueYear");
    const affected = await controls.standardizeStatus(db, {
      itemId: id(formData, "itemId"),
      people: standardizePeople(text(formData, "people")),
      status,
      statusDate: date(formData, "statusDate", "a data da situação", false),
      validUntil: date(formData, "validUntil", "a data", false),
      valueYear,
    });
    revalidatePath("/associados", "layout");
    revalidatePath("/");
    return `Coluna padronizada para ${affected} ${affected === 1 ? "pessoa" : "pessoas"}.`;
  });
}

export async function resolveRegistrationReview(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("associados:revisar-cadastro"),
    async ({ db, can }) => {
      if (!canReviewRenewal({ can })) throw new InputError("Sem permissão para alterar o controle de dados.");
      const decision = text(formData, "decision");
      if (!["accept", "correct", "undo"].includes(decision)) throw new InputError("Escolha a decisão.");
      const year = decision === "correct" ? Number(text(formData, "year")) : null;
      if (year !== null && (!Number.isInteger(year) || year < 1900 || year > 2100))
        throw new InputError("Informe o ano-base.", "year");
      await reviewRegistration(db, {
        id: id(formData, "reviewId"),
        decision,
        validity: decision === "correct" ? date(formData, "validity", "a validade") : null,
        year,
        reason: notes(formData, "reason", 200),
      });
      revalidatePath("/", "layout");
      return "Revisão da renovação concluída.";
    },
  );
}
