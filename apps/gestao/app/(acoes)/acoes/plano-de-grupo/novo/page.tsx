import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { IndicatorPicker } from "@/components/tasks/group-plan/indicator-picker";
import { todayISO } from "@/lib/associates/model";
import { pageSession } from "@/lib/server/session";
import * as groupPlan from "@/lib/server/tasks/group-plan";

/** Plano novo: o ano e os indicadores, começando pelos do plano anterior. */
export default async function NewGroupPlanPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("acoes:planejar")) redirect("/acoes/plano-de-grupo");
  const [indicators, plans] = await Promise.all([
    groupPlan.indicators(member.db, member.groupId),
    groupPlan.plans(member.db, member.groupId),
  ]);
  const [previous] = plans;
  const chosen = previous ? await groupPlan.planIndicators(member.db, previous.id) : [];
  return (
    <div className="shell">
      <AppHeader current="/acoes/plano-de-grupo" member={member} />
      <PageBody>
        <PageHeader
          title="Novo Plano de Grupo"
          crumbs={[
            { label: "Ações", href: "/acoes" },
            { label: "Plano de Grupo", href: "/acoes/plano-de-grupo" },
            { label: "Novo" },
          ]}
          description={
            previous
              ? `Os indicadores do plano ${previous.startYear} já vêm marcados. As metas dele que ainda não venceram continuam; o diagnóstico é feito de novo.`
              : "Escolha os indicadores que o grupo vai trabalhar."
          }
        />
        <IndicatorPicker
          mode={{
            type: "novo",
            year: previous ? previous.startYear + 1 : Number(todayISO().slice(0, 4)) + 1,
            copyFrom: previous?.id ?? null,
          }}
          indicators={indicators.filter((item) => item.active)}
          initial={chosen
            .map((item) => item.code)
            .filter((code) => indicators.some((i) => i.active && i.code === code))}
          written={[]}
        />
      </PageBody>
    </div>
  );
}
