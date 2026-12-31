"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { InputError, runAction } from "@/lib/action";
import {
  tooOldForYouth,
  CONTROL_ITEMS,
  enrollmentChecks,
  enrollmentContext,
  enrollmentSteps,
  isEnrollmentOrigin,
  type EnrollmentCheck,
  type EnrollmentContext,
  type EnrollmentField,
} from "@/lib/associates/enrollment";
import { isScoutBranch, NICKNAME_MAX, todayISO, type ScoutBranch } from "@/lib/associates/model";
import { dateBR, formatCents } from "@/lib/format";
import { parseMoneyToCents } from "@/lib/money";
import * as associates from "@/lib/server/associates/associates";
import * as enrollments from "@/lib/server/associates/enrollment";
import type { ControlWrite } from "@/lib/server/associates/enrollment";
import { permissionOrError } from "@/lib/server/session";
import { date, familyRows, id, notes, optionalId, text } from "../form-data";

// Assistente do POP 01 (/associados/inscricao): grava o cadastro com o que foi assinalado antes dele, assinala os
// itens dos passos seguintes, datas, efetivação e conclusão. Quem tem `associados:inscrever`; o Controle de dados só muda quando quem
// conduz tem `controle:editar` (as funções control_status_* conferem), senão fica só o andamento da inscrição.

const revalidate = () => {
  revalidatePath("/associados", "layout");
  revalidatePath("/");
};

const FIELD_KEYS: readonly EnrollmentField[] = ["medical_due_on", "welcome_on", "board_approved_on"];

/** Situação do Controle de dados que um item assinalado grava (nota do item, prazo da ficha médica). */
function controlFor(
  check: EnrollmentCheck,
  note: string | null,
  medicalDueOn: string | null,
  today: string,
  welcomeOn: string | null,
): ControlWrite | null {
  if (!check.control) return null;
  const pendingMedical = check.control.item === CONTROL_ITEMS.medica && check.control.status === "pendente";
  return {
    item: check.control.item,
    status: check.control.status,
    date: check.key === "acolhida" && welcomeOn ? welcomeOn : today,
    note: pendingMedical && medicalDueOn ? `Devolver até ${dateBR(medicalDueOn)}` : note,
  };
}

function context(formData: FormData, birthDate: string, today: string): EnrollmentContext {
  const registration = text(formData, "registration");
  if (registration !== "provisorio" && registration !== "definitivo")
    throw new InputError("Escolha o registro (provisório ou definitivo).", "registration");
  const origin = text(formData, "origin");
  if (!isEnrollmentOrigin(origin)) throw new InputError("Escolha a situação no Paxtu.", "origin");
  const branch = text(formData, "branch");
  if (!isScoutBranch(branch) || branch === "adulto")
    throw new InputError("Escolha o ramo e a seção do jovem.", "branch");
  return enrollmentContext(
    { flow: "inscricao", modality: registration, origin },
    { branch, birth_date: birthDate },
    today,
  );
}

/** Passo "Cadastro": grava tudo o que veio dos passos anteriores e abre o andamento. */
export async function enrollAssociate(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  let target = "";
  const result = await runAction(
    () => permissionOrError("associados:inscrever"),
    async (member) => {
      const { db, groupId } = member;
      const name = text(formData, "name");
      if (name.length < 2 || name.length > 120) throw new InputError("Informe o nome (2 a 120 caracteres).", "name");
      const birthDate = date(formData, "birthDate", "a data de nascimento", true);
      const today = todayISO();
      if (birthDate > today) throw new InputError("O nascimento não pode ser futuro.", "birthDate");
      if (tooOldForYouth(birthDate, today))
        throw new InputError("O jovem precisa ter menos de 22 anos. Use a inscrição de voluntário.", "birthDate");
      const ctx = context(formData, birthDate, today);
      const joinedOn = date(formData, "joinedOn", "a data de entrada", true);
      if (joinedOn > today) throw new InputError("A entrada não pode ser futura.", "joinedOn");
      const branch = text(formData, "branch") as ScoutBranch;
      const nickname = notes(formData, "nickname", NICKNAME_MAX, "Apelido");

      const draftChecks = enrollmentSteps(ctx)
        .filter((step) => step.draft)
        .flatMap((step) => step.checks);
      const allowed = new Set(draftChecks.map((check) => check.key));
      const checks = [...new Set(formData.getAll("check").map(String))].filter((key) => allowed.has(key));
      const missing = draftChecks.find((check) => check.required && !checks.includes(check.key));
      if (missing) throw new InputError(`Falta assinalar: ${missing.label}.`);
      const checkNotes: Record<string, string> = {};
      for (const check of draftChecks)
        if (check.note && checks.includes(check.key)) {
          const note = notes(formData, `note_${check.key}`, 200, check.note);
          if (note) checkNotes[check.key] = note;
        }
      const medicalDueOn = date(formData, "medical_due_on", "o prazo da ficha médica");
      const capacityNote = notes(formData, "capacityNote", 300, "Autorização para exceder a vaga");

      const controls: ControlWrite[] = [];
      if (member.can("controle:editar")) {
        for (const check of draftChecks) {
          if (!checks.includes(check.key)) continue;
          const write = controlFor(check, checkNotes[check.key] ?? null, medicalDueOn, today, null);
          if (write) controls.push(write);
        }
        // definitivo sem a ficha médica: fica pendente no Controle, com o prazo
        if (ctx.modality === "definitivo" && !checks.includes("doc07_recebida"))
          controls.push({
            item: CONTROL_ITEMS.medica,
            status: "pendente",
            date: today,
            note: medicalDueOn ? `Devolver até ${dateBR(medicalDueOn)}` : null,
          });
      }

      const saved = await enrollments.enroll(db, groupId, {
        existingId: optionalId(formData, "existingId"),
        name,
        nickname,
        birthDate,
        joinedOn,
        branch,
        sectionId: optionalId(formData, "sectionId"),
        patrolId: optionalId(formData, "patrolId"),
        notes: notes(formData),
        registration: ctx.modality,
        origin: ctx.origin,
        family: ctx.minor || formData.getAll("familyRow").length ? familyRows(formData) : [],
        checks,
        checkNotes,
        fields: { medical_due_on: medicalDueOn, note: capacityNote },
        controls,
      });
      revalidate();
      target = `/associados/inscricao/${saved.enrollmentId}?passo=orientacao`;
    },
  );
  if (result.error || !target) return result;
  redirect(target);
}

async function load(member: { db: Parameters<typeof enrollments.get>[0]; groupId: string }, enrollmentId: string) {
  const enrollment = await enrollments.get(member.db, member.groupId, enrollmentId);
  if (!enrollment) throw new InputError("Inscrição não encontrada. Recarregue a página.");
  if (enrollment.finishedAt) throw new InputError("A inscrição já foi concluída.");
  return enrollment;
}

/** Assinala ou desmarca um item (salvo na hora), conferido pelo catálogo do fluxo. */
export async function checkEnrollment(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("associados:inscrever"),
    async (member) => {
      const enrollment = await load(member, id(formData, "enrollmentId"));
      const key = text(formData, "key");
      const person = await associates.get(member.db, member.groupId, enrollment.associateId);
      if (!person) throw new InputError("Associado não encontrado.");
      const ctx = enrollmentContext(enrollment, person, todayISO());
      const check = enrollmentChecks(ctx).find((c) => c.key === key);
      if (!check) throw new InputError("Item desconhecido. Recarregue a página.");
      const done = text(formData, "done") === "1";
      const note = check.note ? notes(formData, "note", 200, check.note) : null;
      const write =
        done && member.can("controle:editar")
          ? controlFor(check, note, enrollment.medicalDueOn, todayISO(), enrollment.welcomeOn)
          : null;
      await enrollments.check(member.db, {
        groupId: member.groupId,
        associateId: enrollment.associateId,
        id: enrollment.id,
        key,
        done,
        note,
        controls: write ? [write] : [],
      });
      revalidate();
      return {};
    },
  );
}

/**
 * Passo Pagamento: anota o que a família pagou (receita, para revisar) e o que ficou devendo (dívida), na rubrica do
 * registro, e assinala o item de pagamento com o resumo como acordo, se ainda não estava assinalado.
 */
export async function registrationPayment(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("associados:inscrever"),
    async (member) => {
      if (!member.can("financeiro:lancar")) throw new InputError("Só quem lança no Financeiro anota o pagamento.");
      const enrollment = await load(member, id(formData, "enrollmentId"));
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
      await enrollments.registrationPayment(member.db, {
        id: enrollment.id,
        date: entryDate,
        paymentMethodId,
        paidCents,
        owedCents,
      });
      const key = text(formData, "checkKey");
      if (key && !enrollment.marks[key]) {
        const summary = [
          paidCents ? `${formatCents(paidCents)} pagos em ${dateBR(entryDate)}` : null,
          owedCents ? `${formatCents(owedCents)} em dívida` : null,
        ]
          .filter(Boolean)
          .join("; ");
        await enrollments.check(member.db, {
          groupId: member.groupId,
          associateId: enrollment.associateId,
          id: enrollment.id,
          key,
          done: true,
          note: summary.slice(0, 200),
          controls: [],
        });
      }
      revalidate();
      revalidatePath("/financeiro", "layout");
      return { success: owedCents && !paidCents ? "Dívida anotada." : "Pagamento lançado para revisar." };
    },
  );
}

/** Datas e observação da inscrição (campo presente muda; vazio apaga). */
export async function setEnrollmentFields(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("associados:inscrever"),
    async (member) => {
      const enrollment = await load(member, id(formData, "enrollmentId"));
      const fields: Partial<Record<EnrollmentField | "note", string | null>> = {};
      for (const key of FIELD_KEYS) if (formData.has(key)) fields[key] = date(formData, key, "a data");
      if (fields.board_approved_on && fields.board_approved_on > todayISO())
        throw new InputError("A aprovação da Diretoria não pode ser futura.", "board_approved_on");
      if (formData.has("note")) fields.note = notes(formData, "note", 500, "Observação");
      await enrollments.set(member.db, enrollment.id, fields);
      revalidate();
      return {};
    },
  );
}

/** Efetivação: o registro passa a definitivo (o prazo do provisório sai do Controle de dados). */
export async function makeDefinitive(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("associados:inscrever"),
    async (member) => {
      const enrollment = await load(member, id(formData, "enrollmentId"));
      await enrollments.makeDefinitive(member.db, enrollment.id);
      revalidate();
      return "Registro definitivo.";
    },
  );
}

/** Conclui a etapa atual ou registra a desistência, que leva ao assistente de desligamento. */
export async function finishEnrollment(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  let target = "";
  const result = await runAction(
    () => permissionOrError("associados:inscrever"),
    async (member) => {
      const enrollment = await load(member, id(formData, "enrollmentId"));
      const outcome = text(formData, "outcome") === "desistencia" ? "desistencia" : "concluida";
      await enrollments.finish(member.db, enrollment.id, outcome);
      revalidate();
      target =
        outcome === "desistencia"
          ? `/associados/desligamento?id=${enrollment.associateId}`
          : `/associados/${enrollment.associateId}`;
    },
  );
  if (result.error || !target) return result;
  redirect(target);
}

/** "Efetivar registro" (perfil, Início): abre a efetivação de um provisório, ou a que já está em andamento. */
export async function startEffectuation(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  let target = "";
  const result = await runAction(
    () => permissionOrError("associados:inscrever"),
    async (member) => {
      const associateId = id(formData, "associateId");
      const history = await enrollments.ofAssociate(member.db, member.groupId, associateId);
      const existing = history.find((e) => !e.finishedAt && e.flow === "efetivacao");
      const inscription = history.find((e) => e.flow === "inscricao");
      const enrollmentId =
        existing?.id ??
        (await enrollments.startEffectuation(
          member.db,
          associateId,
          { medical_due_on: inscription?.medicalDueOn ?? null },
          inscription?.origin,
        ));
      revalidate();
      target = `/associados/inscricao/${enrollmentId}`;
    },
  );
  if (result.error || !target) return result;
  redirect(target);
}
