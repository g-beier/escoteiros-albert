"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import type { Issue } from "@geas/ui/lib/live-validation";
import { InputError, runAction } from "@/lib/action";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import * as catalog from "@/lib/server/tasks/catalog";
import * as yearEnd from "@/lib/server/tasks/year-end";
import { permissionOrError } from "@/lib/server/session";
import {
  INDICATOR_MAX,
  SITUATION_MAX,
  STATEMENT_MAX,
  VERIFICATION_MAX,
  goalIssues,
  indicatorIssues,
  isAnswer,
  isGoalOutcome,
  isIndicatorArea,
  type GoalOutcome,
} from "@/lib/tasks/group-plan";
import { isPlanStatus, type PlanStatus } from "@/lib/tasks/model";
import { carriedDate } from "@/lib/tasks/year-end";
import { id, notes, optionalId, text } from "../form-data";

// Plano de Grupo (Doc 02). As regras (quem muda em cada situação, limite de indicadores, prazo da meta) ficam nas funções
// SQL, que respondem em português; aqui só a leitura dos campos.

const planner = () => permissionOrError("acoes:planejar");
const revalidate = () => revalidatePath("/acoes", "layout");
const CODE = /^([0-9]{3}|G[0-9]{2})$/;

function code(value: string) {
  if (!CODE.test(value)) throw new InputError("Indicador inválido. Recarregue a página.");
  return value;
}
function check(issues: Issue[]) {
  const [issue] = issues;
  if (issue) throw new InputError(issue.message, issue.field);
}

// Indicadores ------------------------------------------------------------------------------------------------------------

export async function saveIndicator(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(planner, async ({ db, groupId }) => {
    check(indicatorIssues(formData));
    const area = text(formData, "area");
    if (!isIndicatorArea(area)) throw new InputError("Escolha a área.", "area");
    // a prioridade só ajuda na escolha dos indicadores: não se edita, segue a que veio da lista
    const priority = Number(text(formData, "priority"));
    const current = text(formData, "indicatorCode");
    const edition = text(formData, "edition");
    if (edition.length > 10) throw new InputError("Nova edição: no máximo 10 caracteres.", "edition");
    const saved = await groupPlan.saveIndicator(db, groupId, {
      code: current ? code(current) : null,
      area,
      text: notes(formData, "text", INDICATOR_MAX, "Indicador")!,
      priority: priority >= 1 && priority <= 3 ? priority : null,
      edition: edition || null,
    });
    revalidate();
    return current ? "Indicador salvo." : `Indicador ${saved} criado.`;
  });
}

export async function setIndicatorActive(indicator: string, active: boolean): Promise<ActionResult> {
  return runAction(planner, async ({ db, groupId }) => {
    await groupPlan.setIndicatorActive(db, groupId, code(indicator), active);
    revalidate();
    return active ? `Indicador ${indicator} reativado.` : `Indicador ${indicator} aposentado.`;
  });
}

export async function deleteIndicator(indicator: string): Promise<ActionResult> {
  return runAction(planner, async ({ db, groupId }) => {
    await groupPlan.deleteIndicator(db, groupId, code(indicator));
    revalidate();
    return `Indicador ${indicator} apagado.`;
  });
}

// Plano ------------------------------------------------------------------------------------------------------------------

const codes = (formData: FormData) => formData.getAll("code").map((value) => code(String(value)));

export async function createPlan(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(planner, async ({ db, groupId }) => {
    const year = Number(text(formData, "startYear"));
    if (!Number.isInteger(year) || year < 2000 || year > 2100)
      throw new InputError("Informe o ano, com quatro números.", "startYear");
    await groupPlan.createPlan(db, groupId, year, optionalId(formData, "copyFrom"), codes(formData));
    revalidate();
    return `Plano ${year} criado.`;
  });
}

export async function replaceIndicators(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    await groupPlan.replaceIndicators(db, id(formData, "planId"), codes(formData));
    revalidate();
    return "Indicadores do plano salvos.";
  });
}

export async function saveVersion(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    await groupPlan.saveVersion(db, id(formData, "planId"), text(formData, "label"));
    revalidate();
    return "Versão guardada.";
  });
}

const STATUS_DONE: Record<PlanStatus, string> = {
  rascunho: "Ano reaberto como rascunho.",
  aprovado: "Ano aprovado.",
  encerrado: "Ano encerrado.",
};
export async function setPlanStatus(planId: string, status: PlanStatus): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:revisar-acoes"),
    async ({ db, groupId }) => {
      if (!isPlanStatus(status)) throw new InputError("Situação inválida.");
      if (status === "encerrado") {
        const open = await yearEnd.openTasks(db, groupId, await yearOf(db, groupId, planId));
        if (open.length)
          throw new InputError(
            open.length === 1
              ? "Falta decidir 1 ação em aberto antes de encerrar o ano."
              : `Falta decidir ${open.length} ações em aberto antes de encerrar o ano.`,
          );
      }
      await groupPlan.setPlanStatus(db, planId, status);
      revalidate();
      return STATUS_DONE[status];
    },
  );
}

// Fim do ano e ano seguinte ----------------------------------------------------------------------------------------------

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const plural = (count: number, one: string, many: string) => (count === 1 ? one : `${count} ${many}`);

async function yearOf(db: Parameters<typeof catalog.plans>[0], groupId: string, planId: string) {
  const plan = (await catalog.plans(db, groupId)).find((item) => item.id === planId);
  if (!plan) throw new InputError("Ano não encontrado. Recarregue a página.");
  return plan;
}

export type YearDecision = "levar" | "nao_feita" | "cancelar";

/** Decide ações em aberto do ano, várias de uma vez. As que alguém já resolveu enquanto isso ficam como estão. */
export async function decideTasks(planId: string, taskIds: string[], decision: YearDecision): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:ver"),
    async ({ db, groupId }) => {
      const chosen = new Set(taskIds);
      const plan = await yearOf(db, groupId, planId);
      const open = (await yearEnd.openTasks(db, groupId, plan)).filter(({ task }) => chosen.has(task.id));
      if (!open.length) throw new InputError("Escolha pelo menos uma ação em aberto.");
      const tasks = open.map(({ task }) => task);
      const cells = open.flatMap((item) => item.cells);
      let done: string;
      if (decision === "cancelar") {
        await yearEnd.cancelAll(db, tasks);
        done = plural(tasks.length, "Ação cancelada.", "ações canceladas.");
      } else if (decision === "nao_feita") {
        await yearEnd.settle(db, plan.id, cells);
        done = plural(tasks.length, "Ação dada por não feita.", "ações dadas por não feitas.");
      } else if (decision === "levar") {
        const next = (await catalog.plans(db, groupId)).find((item) => item.year === plan.year + 1);
        if (!next) throw new InputError(`Crie o ano de ${plan.year + 1} antes de levar ações para ele.`);
        const followed = tasks.filter((task) => task.kind === "evento" && task.eventId && task.eventStartsOn);
        const events = followed.map((task) => ({
          eventId: task.eventId!,
          ...carriedDate(
            { title: task.title, startsOn: task.eventStartsOn!, commemorative: false },
            plan.year,
            next.year,
          ),
          toReview: true,
        }));
        const others = tasks.filter((task) => !followed.includes(task)).map((task) => task.id);
        await yearEnd.carryAndSettle(db, plan.id, next.id, others, events, cells);
        done = plural(tasks.length, `Ação levada para ${next.year}.`, `ações levadas para ${next.year}.`);
      } else throw new InputError("Decisão inválida.");
      revalidate();
      return done;
    },
  );
}

/** Traz do ano anterior o que foi escolhido na tela, com a data de cada evento. */
export async function carryYear(
  planId: string,
  taskIds: string[],
  events: yearEnd.CarriedEvent[],
): Promise<ActionResult> {
  return runAction(
    () => permissionOrError("acoes:criar"),
    async ({ db }) => {
      if (![planId, ...taskIds, ...events.map((event) => event.eventId)].every((value) => UUID.test(value)))
        throw new InputError("Escolha inválida. Recarregue a página.");
      if (!taskIds.length && !events.length) throw new InputError("Marque o que trazer.");
      if (!events.every((event) => ISO_DATE.test(event.startsOn)))
        throw new InputError("Informe a data de cada evento marcado.");
      const created = await yearEnd.carry(db, planId, taskIds, events);
      revalidate();
      return created ? plural(created, "1 item trazido.", "itens trazidos.") : "Tudo isso já estava no ano.";
    },
  );
}

export async function deletePlan(planId: string): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    await groupPlan.deletePlan(db, planId);
    revalidate();
    return "Diagnóstico e metas apagados.";
  });
}

export async function saveDiagnosis(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    const answer = text(formData, "answer");
    await groupPlan.saveDiagnosis(db, id(formData, "planId"), code(text(formData, "indicatorCode")), {
      answer: isAnswer(answer) ? answer : null,
      situation: notes(formData, "situation", SITUATION_MAX, "Situação atual"),
      refresh: formData.has("refresh"),
    });
    revalidate();
    return "Diagnóstico salvo.";
  });
}

// Metas ------------------------------------------------------------------------------------------------------------------

export async function saveGoal(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    check(goalIssues(formData));
    const goalId = optionalId(formData, "goalId");
    await groupPlan.saveGoal(db, id(formData, "planId"), {
      id: goalId,
      statement: notes(formData, "statement", STATEMENT_MAX, "Meta")!,
      codes: codes(formData),
      areaId: optionalId(formData, "areaId"),
      dueYear: Number(text(formData, "dueYear")),
      verification: notes(formData, "verification", VERIFICATION_MAX, "Verificação"),
    });
    revalidate();
    return goalId ? "Meta salva." : "Meta criada.";
  });
}

export async function deleteGoal(goalId: string): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    await groupPlan.deleteGoal(db, goalId);
    revalidate();
    return "Meta apagada.";
  });
}

export async function setGoalOutcome(goalId: string, outcome: GoalOutcome | null): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    if (outcome !== null && !isGoalOutcome(outcome)) throw new InputError("Resultado inválido.");
    await groupPlan.setGoalOutcome(db, goalId, outcome);
    revalidate();
    return "Resultado salvo.";
  });
}

export async function saveGoalResult(_previous: ActionResult, formData: FormData): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    const date = text(formData, "date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new InputError("Informe a data.", "date");
    const result = text(formData, "result");
    if (!result) throw new InputError("Escreva o resultado.", "result");
    await groupPlan.saveGoalResult(db, id(formData, "goalId"), {
      date,
      result,
      comment: notes(formData, "comment", 1000, "Comentário"),
    });
    revalidate();
    return "Resultado registrado.";
  });
}

export async function deleteGoalResult(goalId: string, date: string): Promise<ActionResult> {
  return runAction(planner, async ({ db }) => {
    await groupPlan.deleteGoalResult(db, goalId, date);
    revalidate();
    return "Registro apagado.";
  });
}
