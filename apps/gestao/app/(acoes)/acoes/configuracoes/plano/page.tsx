import { IconPlus } from "@tabler/icons-react";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { PlanSelect } from "@/components/tasks/plan-select";
import { PlanForm, PlanMonths } from "@/components/tasks/settings/plan-settings";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import { tasksContext } from "@/lib/server/tasks/context";
import { planMonths } from "@/lib/tasks/periods";

/** Plano do ano (Programa de Grupo): criar, situação, início do acompanhamento e a seção de serviço de cada mês. */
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
  // eventos do grupo (não de outros órgãos nem datas comemorativas) por dia de início, para o seletor do supersábado
  const own = new Set(ctx.organizers.filter((o) => !o.external && !o.commemorative).map((o) => o.id));
  const dayEvents: Record<string, string[]> = {};
  for (const e of ctx.events.filter((e) => own.has(e.organizerId)))
    for (const day of new Set([e.startsOn, ...e.parts.map((p) => p.startsOn)]))
      (dayEvents[day] ??= []).push(e.short || e.title);
  return (
    <div className="shell">
      <AppHeader current="/acoes/configuracoes/plano" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs("plano")}
          tabs={<SettingsTabs current="plano" canReview={member.tasks.canReview} />}
          description={canManage ? undefined : "Você pode consultar as configurações do plano."}
          // o ano no mesmo seletor das outras telas; criar um plano é a ação principal, por último
          actions={
            <>
              <PlanSelect
                plans={creating ? [] : ctx.plans}
                current={plan?.year ?? null}
                href={(year) => `/acoes/configuracoes/plano?ano=${year}`}
              />
              {canManage && !creating && (
                <Link href="/acoes/configuracoes/plano?novo=1" className={buttonVariants({ size: "lg" })}>
                  <IconPlus data-icon="inline-start" /> Novo plano
                </Link>
              )}
            </>
          }
        />
        {plan || canManage ? (
          <PlanForm key={plan?.id ?? "novo"} plan={plan} canManage={canManage} />
        ) : (
          <div className="surface">
            <EmptyState title="Nenhum plano cadastrado." />
          </div>
        )}
        {plan && (
          <PlanMonths
            plan={plan}
            months={planMonths(plan)}
            values={months}
            sections={ctx.sections}
            dayEvents={dayEvents}
            canManage={canManage}
          />
        )}
      </PageBody>
    </div>
  );
}
