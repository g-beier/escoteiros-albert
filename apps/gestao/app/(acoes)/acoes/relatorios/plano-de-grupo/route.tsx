import type { ReactElement } from "react";
import type { NextRequest } from "next/server";
import type { DocumentProps } from "@react-pdf/renderer";
import { GroupPlanReport } from "@/components/tasks/reports/group-plan-report";
import { errorResponse } from "@/lib/finance/export/route-helpers";
import { pdfResponse, renderReport } from "@/lib/server/reports";
import { tasksReaderOrError, type Member } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import * as tasksData from "@/lib/server/tasks/tasks";
import { chooseGroupPlan } from "@/lib/tasks/group-plan";
import { buildGroupPlanDoc, groupPlanFile, groupPlanFooter } from "@/lib/tasks/group-plan-report";

async function build(member: Member, asked: string | null) {
  const { db, groupId } = member;
  const [plans, base] = await Promise.all([groupPlan.plans(db, groupId), tasksContext(member, asked)]);
  const plan = chooseGroupPlan(plans, base.today, Number(asked) || null);
  if (!plan) return null;
  const ctx = base.plan?.year === plan.startYear ? base : await tasksContext(member, String(plan.startYear));
  // sem Programa de Grupo do ano, o plano sai sem ações
  const yearPlan = ctx.plan?.year === plan.startYear ? ctx.plan : null;
  const [indicators, goals, catalog, versions, tasks] = await Promise.all([
    groupPlan.planIndicators(db, plan.id),
    groupPlan.goals(db, plan.id),
    groupPlan.indicators(db, groupId),
    groupPlan.versions(db, plan.id),
    yearPlan ? tasksData.list(db, groupId, { planId: yearPlan.id }) : [],
  ]);
  const doc = buildGroupPlanDoc({
    plan,
    indicators,
    goals,
    tasks,
    areas: ctx.areas,
    editions: new Map(catalog.map((item) => [item.code, item.edition])),
    approvedOn: versions.at(-1)?.createdAt ?? null,
    issuedOn: ctx.today,
  });
  return {
    document: (
      <GroupPlanReport doc={doc} footerName={groupPlanFooter(plan.startYear)} issuedOn={ctx.today} />
    ) as ReactElement<DocumentProps>,
    file: groupPlanFile(plan.startYear, ctx.today),
  };
}

/** GET /acoes/relatorios/plano-de-grupo[?plano=2027][&baixar=1]: o Documento 2 em PDF. Quem lê as Ações (sob RLS). */
export async function GET(request: NextRequest) {
  const member = await tasksReaderOrError();
  if ("error" in member) return errorResponse(member.error, 403);
  const search = request.nextUrl.searchParams;
  try {
    const built = await build(member, search.get("plano"));
    if (!built) return errorResponse("Não há Plano de Grupo para este ano.", 404);
    return pdfResponse(await renderReport(built.document), built.file, search.get("baixar") === "1");
  } catch (error) {
    console.error("relatório do plano de grupo", error);
    return errorResponse("Não foi possível gerar o relatório. Tente novamente.", 500);
  }
}
