"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import { isFunctionKind } from "@/lib/associates/controls";
import { CONTROL_ITEMS } from "@/lib/associates/enrollment";
import { todayISO } from "@/lib/associates/model";
import {
  enteredByDecision,
  isNewPerson,
  isVolunteerOrigin,
  missingLabels,
  VOLUNTEER_CONTROL_ITEMS,
  VOLUNTEER_FIELDS,
  volunteerAgeIssue,
  volunteerChecks,
  volunteerSteps,
  type VolunteerField,
} from "@/lib/associates/volunteer";
import { dateBR, formatCents } from "@/lib/format";
import { parseMoneyToCents } from "@/lib/money";
import type { ControlWrite } from "@/lib/server/associates/enrollment";
import type { FunctionInput } from "@/lib/server/associates/functions";
import * as training from "@/lib/server/associates/training";
import * as volunteers from "@/lib/server/associates/volunteer";
import type { Db } from "@/lib/server/db";
import { permissionOrError } from "@/lib/server/session";
import { date, id, notes, optionalId, text } from "../form-data";

// Assistente do POP 03 (/associados/voluntarios): da entrevista ao começo da experiência. Quem tem
// `associados:inscrever`; Controle de dados, Financeiro e plano de formação só mudam com a permissão de cada um.

const revalidate = () => {
  revalidatePath("/associados", "layout");
  revalidatePath("/");
};

const guard = () => permissionOrError("associados:inscrever");

async function load(member: { db: Db; groupId: string }, formData: FormData) {
  const volunteer = await volunteers.get(member.db, member.groupId, id(formData, "volunteerId"));
  if (!volunteer) throw new InputError("Inscrição não encontrada. Recarregue a página.");
  if (volunteer.finishedAt) throw new InputError("A inscrição já foi concluída.");
  return volunteer;
}

function requireChecks(volunteer: volunteers.Volunteer, until: "cadastro" | "experiencia") {
  const missing = missingLabels(volunteer, until);
  if (missing.length) throw new InputError(`Falta na inscrição: ${missing.join("; ")}.`);
}

function functionInput(formData: FormData, startedOn: string): FunctionInput {
  const kind = text(formData, "kind");
  if (!isFunctionKind(kind)) throw new InputError("Escolha o tipo da função.", "kind");
  const sectionId = kind === "escotista" ? optionalId(formData, "sectionId") : null;
  if (kind === "escotista" && !sectionId) throw new InputError("Escolha a seção do escotista.", "sectionId");
  return {
    kind,
    sectionId,
    title: notes(formData, "title", 80, "Cargo"),
    startedOn,
    elected: kind === "dirigente" && text(formData, "elected") === "on",
  };
}

/**
 * O que o Controle de dados guarda da experiência, e por onde o fim dela é acompanhado: "ATV" OK com o término como
 * validade, "Início do estágio" pendente até concluir. Só o estágio aceita data futura; o ATV leva a de hoje.
 */
const trialControls = (start: string, end: string): ControlWrite[] => [
  {
    item: VOLUNTEER_CONTROL_ITEMS.atv,
    status: "ok",
    date: start > todayISO() ? todayISO() : start,
    note: "Experiência",
    validUntil: end,
  },
  { item: VOLUNTEER_CONTROL_ITEMS.estagio, status: "pendente", date: start, note: null },
];

/** Quem acompanha é o APF: vai para o plano de formação. Observação, linhas e necessidades ficam como estão. */
async function saveAdvisor(db: Db, groupId: string, associateId: string, advisorId: string) {
  const adult = (await training.adults(db, groupId, todayISO())).find((a) => a.id === associateId);
  if (!adult || adult.advisorId === advisorId) return;
  await training.saveAdult(db, adult.id, {
    advisorId,
    notes: adult.notes,
    lines: adult.lines,
    needs: adult.needs.map((need) => ({ ...need, eventIds: need.courses.map((course) => course.eventId) })),
    version: adult.version,
  });
}

/** Passo Entrevista: guarda o candidato e abre o andamento. */
export async function startVolunteer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  let target = "";
  const result = await runAction(guard, async ({ db, groupId }) => {
    const origin = text(formData, "origin");
    if (!isVolunteerOrigin(origin)) throw new InputError("Escolha a situação do voluntário.", "origin");
    const associateId = isNewPerson(origin) ? null : optionalId(formData, "associateId");
    if (!isNewPerson(origin) && !associateId) throw new InputError("Escolha o cadastro do voluntário.", "associateId");
    const name = text(formData, "name");
    if (!associateId && (name.length < 2 || name.length > 120))
      throw new InputError("Informe o nome (2 a 120 caracteres).", "name");
    const today = todayISO();
    const interviewOn = date(formData, "interviewOn", "a data da entrevista", true);
    if (interviewOn > today) throw new InputError("A entrevista não pode ser futura.", "interviewOn");
    const kind = text(formData, "kind");
    if (kind && !isFunctionKind(kind)) throw new InputError("Escolha a função pretendida.", "kind");
    const allowed = new Set(volunteerSteps(origin)[0]!.checks.map((check) => check.key));
    const newId = await volunteers.start(db, groupId, {
      associateId,
      name,
      origin,
      kind: isFunctionKind(kind) ? kind : null,
      title: notes(formData, "title", 80, "Cargo"),
      interviewOn,
      checks: [...new Set(formData.getAll("check").map(String))].filter((key) => allowed.has(key)),
    });
    revalidate();
    target = `/associados/voluntarios/${newId}?passo=materiais`;
  });
  if (result.error || !target) return result;
  redirect(target);
}

/** Assinala ou desmarca um item (salvo na hora), conferido pelo catálogo. */
export async function checkVolunteer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(guard, async (member) => {
    const volunteer = await load(member, formData);
    const key = text(formData, "key");
    const check = volunteerChecks(volunteer.origin).find((c) => c.key === key);
    if (!check) throw new InputError("Item desconhecido. Recarregue a página.");
    const done = text(formData, "done") === "1";
    const note = check.note ? notes(formData, "note", 200, check.note) : null;
    const medicalPending = check.control?.item === CONTROL_ITEMS.medica && check.control.status === "pendente";
    await volunteers.check(member.db, member.groupId, {
      volunteer,
      key,
      done,
      note,
      control:
        check.control && member.can("controle:editar")
          ? {
              ...check.control,
              date: todayISO(),
              note: medicalPending && volunteer.medicalDueOn ? `Devolver até ${dateBR(volunteer.medicalDueOn)}` : note,
            }
          : null,
    });
    revalidate();
    return {};
  });
}

/** Datas e observação (campo presente muda; vazio apaga). */
export async function setVolunteerFields(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(guard, async (member) => {
    const volunteer = await load(member, formData);
    const fields: Partial<Record<VolunteerField | "note", string | null>> = {};
    for (const key of VOLUNTEER_FIELDS) if (formData.has(key)) fields[key] = date(formData, key, "a data");
    if ("board_approved_on" in fields && volunteer.boardApprovedOn && enteredByDecision(volunteer))
      throw new InputError("A data já virou a de ingresso. Corrija na ficha.", "board_approved_on");
    if (fields.board_approved_on && fields.board_approved_on > todayISO())
      throw new InputError("A decisão de ingresso não pode ser futura.", "board_approved_on");
    if (formData.has("note")) fields.note = notes(formData, "note", 500, "Observação");
    await volunteers.set(member.db, volunteer.id, fields);
    revalidate();
    return {};
  });
}

/** Passo Cadastro: o candidato entra no cadastro do grupo como adulto. */
export async function enrollVolunteer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  let target = "";
  const result = await runAction(guard, async (member) => {
    const volunteer = await load(member, formData);
    if (volunteer.enrolledOn) throw new InputError("O voluntário já está cadastrado.");
    requireChecks(volunteer, "cadastro");
    const today = todayISO();
    const name = text(formData, "name");
    if (name.length < 2 || name.length > 120) throw new InputError("Informe o nome (2 a 120 caracteres).", "name");
    const birthDate = date(formData, "birthDate", "a data de nascimento", true);
    if (birthDate > today) throw new InputError("O nascimento não pode ser futuro.", "birthDate");
    // a data da decisão é a de ingresso (a do pioneiro, que já é do grupo, não muda)
    const joinedOn = volunteer.boardApprovedOn!;
    const ageIssue = volunteerAgeIssue(birthDate, joinedOn);
    if (ageIssue) throw new InputError(ageIssue, "birthDate");
    await volunteers.enroll(member.db, member.groupId, volunteer, { name, birthDate, joinedOn });
    revalidate();
    target = `/associados/voluntarios/${volunteer.id}?passo=registro`;
  });
  if (result.error || !target) return result;
  redirect(target);
}

/** Passo Pagamento: receita para revisar e/ou dívida na rubrica do registro; assinala o item com o resumo. */
export async function volunteerPayment(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(guard, async (member) => {
    if (!member.can("financeiro:lancar")) throw new InputError("Só quem lança no Financeiro anota o pagamento.");
    const volunteer = await load(member, formData);
    const entryDate = date(formData, "date", "a data", true);
    if (entryDate > todayISO()) throw new InputError("A data do pagamento não pode ser futura.", "date");
    const money = (key: string) => {
      const raw = text(formData, key);
      if (!raw) return 0;
      const cents = parseMoneyToCents(raw);
      if (cents === null || cents < 0) throw new InputError("Valor inválido.", key);
      return cents;
    };
    const paidCents = money("paid");
    const owedCents = money("owed");
    if (owedCents && !member.can("dividas:ver-nomes"))
      throw new InputError("Só quem pode ver quem deve anota a dívida.", "owed");
    if (!paidCents && !owedCents) throw new InputError("Informe quanto foi pago ou quanto ficou devendo.", "paid");
    const paymentMethodId = paidCents ? optionalId(formData, "paymentMethodId") : null;
    if (paidCents && !paymentMethodId) throw new InputError("Escolha a forma de pagamento.", "paymentMethodId");
    await volunteers.registrationPayment(member.db, {
      id: volunteer.id,
      date: entryDate,
      paymentMethodId,
      paidCents,
      owedCents,
    });
    if (!volunteer.marks.v_pagamento) {
      const summary = [
        paidCents ? `${formatCents(paidCents)} pagos em ${dateBR(entryDate)}` : null,
        owedCents ? `${formatCents(owedCents)} em dívida` : null,
      ].filter(Boolean);
      await volunteers.check(member.db, member.groupId, {
        volunteer,
        key: "v_pagamento",
        done: true,
        note: summary.join("; ").slice(0, 200),
        control: null,
      });
    }
    revalidate();
    revalidatePath("/financeiro", "layout");
    return { success: owedCents && !paidCents ? "Dívida anotada." : "Pagamento lançado para revisar." };
  });
}

/** Passo Experiência: função (nova ou já cadastrada), o APF que acompanha e as datas do ATV. */
export async function saveTrial(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(guard, async (member) => {
    const volunteer = await load(member, formData);
    requireChecks(volunteer, "experiencia");
    const start = date(formData, "start", "o início da experiência", true);
    const later = start > todayISO();
    const end = date(formData, "end", "o término da experiência", true);
    if (end <= start) throw new InputError("O término precisa ser depois do início.", "end");
    const supervisorId = optionalId(formData, "supervisorId");
    if (!supervisorId) throw new InputError("Escolha quem acompanha a experiência.", "supervisorId");
    const functionId = optionalId(formData, "functionId");
    // antes da experiência: se falhar, nada foi gravado e "Continuar" repete tudo
    if (volunteer.associateId && member.can("formacao:editar"))
      await saveAdvisor(member.db, member.groupId, volunteer.associateId, supervisorId);
    await volunteers.trial(member.db, member.groupId, volunteer, {
      functionId,
      // marcada para depois: a função é registrada quando a experiência começar
      newFunction: functionId || later ? null : functionInput(formData, start),
      supervisorId,
      start,
      end,
      controls: member.can("controle:editar") ? trialControls(start, end) : [],
    });
    revalidate();
    return volunteer.trialStart ? "Experiência atualizada." : "Experiência registrada.";
  });
}

/** Conclui, ou registra que não seguiu: sem cadastro, o candidato é apagado. */
export async function finishVolunteer(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  let target = "";
  const result = await runAction(guard, async (member) => {
    const volunteer = await load(member, formData);
    const outcome = text(formData, "outcome") === "desistencia" ? "desistencia" : "concluida";
    if (outcome === "concluida" && !volunteer.functionId)
      throw new InputError("Registre a experiência, com a função, antes de concluir.");
    await volunteers.finish(member.db, volunteer.id, outcome);
    revalidate();
    target = volunteer.associateId ? `/associados/${volunteer.associateId}` : "/associados";
  });
  if (result.error || !target) return result;
  redirect(target);
}
