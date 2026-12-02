import { PageBody, PageHeader, SectionTabs } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { PlanForm, PlanMonths } from "@/components/tasks/settings/plan-settings";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import { planMonths } from "@/lib/tasks/periods";

/** Plano do ano (Programa de Grupo): criar, situação, início do acompanhamento e os temas de cada mês. */
export default async function PlanSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; novo?: string }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  const canManage = member.tasks.canReview;
  const creating = search.novo === "1" || /^\d{4}$/.test(search.novo ?? "");
  const plan = creating ? null : ctx.plan;
  const months = plan ? await catalog.planMonths(member.db, plan.id) : [];
  const yearTabs = ctx.plans.length
    ? [
        ...[...ctx.plans]
          .sort((a, b) => a.year - b.year)
          .map((p) => ({
            href: `/acoes/configuracoes/plano?ano=${p.year}`,
            label: String(p.year),
            active: !creating && plan?.id === p.id,
          })),
        ...(canManage ? [{ href: "/acoes/configuracoes/plano?novo=1", label: "Novo plano", active: creating }] : []),
      ]
    : [];

  return (
    <div className="shell">
      <AppHeader current="/acoes/configuracoes/plano" member={member} />
      <PageBody>
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs("plano")}
          tabs={<SettingsTabs current="plano" />}
          description={canManage ? undefined : "Você pode consultar as configurações do plano."}
        >
          {yearTabs.length > 0 && <SectionTabs label="Plano" tabs={yearTabs} />}
        </PageHeader>
        <div className="grid gap-4">
          {plan || canManage ? (
            <PlanForm key={plan?.id ?? "novo"} plan={plan} canManage={canManage} />
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum plano cadastrado.</p>
          )}
          {plan && (
            <PlanMonths
              plan={plan}
              months={planMonths(plan)}
              values={months}
              sections={ctx.sections}
              canManage={canManage}
            />
          )}
        </div>
      </PageBody>
    </div>
  );
}
