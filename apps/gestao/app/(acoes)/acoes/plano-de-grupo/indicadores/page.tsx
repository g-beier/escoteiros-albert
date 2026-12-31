import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { IndicatorPicker } from "@/components/tasks/group-plan/indicator-picker";
import { todayISO } from "@/lib/associates/model";
import { pageSession } from "@/lib/server/session";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import { canEditPlan, chooseGroupPlan } from "@/lib/tasks/group-plan";

export const metadata = { title: "Indicadores do plano" };

/** Corrigir os indicadores de um plano que já existe. */
export default async function PlanIndicatorsPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const plans = await groupPlan.plans(member.db, member.groupId);
  const plan = chooseGroupPlan(plans, todayISO(), Number(search.plano) || null);
  if (!plan || !canEditPlan(member.can, plan.status)) redirect("/acoes/plano-de-grupo");
  const [indicators, chosen] = await Promise.all([
    groupPlan.indicators(member.db, member.groupId),
    groupPlan.planIndicators(member.db, plan.id),
  ]);
  const codes = chosen.map((item) => item.code);
  return (
    <div className="shell">
      <AppHeader current="/acoes/plano-de-grupo" member={member} />
      <PageBody>
        <PageHeader
          title={`Indicadores do plano ${plan.startYear}`}
          crumbs={[
            { label: "Ações", href: "/acoes" },
            { label: "Plano de Grupo", href: `/acoes/plano-de-grupo?plano=${plan.startYear}` },
            { label: "Ajustar indicadores" },
          ]}
          description="Para corrigir a escolha. Os que ficam guardam o diagnóstico e as metas."
        />
        <IndicatorPicker
          mode={{ type: "ajuste", year: plan.startYear, planId: plan.id }}
          indicators={indicators.filter((item) => item.active || codes.includes(item.code))}
          initial={codes}
          written={chosen.filter((item) => item.answer || item.situation).map((item) => item.code)}
        />
      </PageBody>
    </div>
  );
}
