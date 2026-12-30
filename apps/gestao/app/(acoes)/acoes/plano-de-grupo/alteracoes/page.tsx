import { PageBody } from "@geas/ui";
import { EmptyState } from "@geas/ui/components/empty-state";
import { FilterBar } from "@geas/ui/components/filter-bar";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { GroupPlanHeader } from "@/components/tasks/group-plan/plan-header";
import { PlanDiff } from "@/components/tasks/group-plan/plan-diff";
import { SaveVersionButton, VersionSelect } from "@/components/tasks/group-plan/version-controls";
import { todayISO } from "@/lib/associates/model";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import { canEditPlan, chooseGroupPlan } from "@/lib/tasks/group-plan";
import { diffPlans } from "@/lib/tasks/group-plan-diff";
import { dateBR } from "@/lib/format";

/** O que mudou no plano desde a aprovação, ou entre duas versões guardadas: indicadores, metas e ações do ano. */
export default async function PlanChangesPage({
  searchParams,
}: {
  searchParams: Promise<{ plano?: string; desde?: string; ate?: string }>;
}) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const plans = await groupPlan.plans(db, groupId);
  const plan = chooseGroupPlan(plans, todayISO(), Number(search.plano) || null);
  const versions = plan ? await groupPlan.versions(db, plan.id) : [];
  const from = versions.find((item) => String(item.number) === search.desde) ?? versions.at(-1);
  const to = versions.find((item) => String(item.number) === search.ate && item.number > (from?.number ?? 0));
  const [before, after, areas, adults] =
    plan && from
      ? await Promise.all([
          groupPlan.versionContent(db, plan.id, from.id),
          to ? groupPlan.versionContent(db, plan.id, to.id) : groupPlan.snapshot(db, plan.id),
          catalog.areas(db, groupId),
          catalog.adults(db, groupId),
        ])
      : [null, null, [], []];
  const areaNames = new Map(areas.map((area) => [area.id, area.short]));
  const adultNames = new Map(adults.map((adult) => [adult.id, adult.nickname ?? adult.name]));
  const items =
    plan && before && after
      ? diffPlans(before, after, plan.startYear, {
          area: (id) => areaNames.get(id),
          adult: (id) => adultNames.get(id),
        })
      : [];
  const options = versions.map((item) => ({
    value: String(item.number),
    label: `${item.label} (${dateBR(item.createdAt)})`,
  }));
  return (
    <div className="shell">
      <AppHeader current="/acoes/plano-de-grupo/alteracoes" member={member} />
      <PageBody>
        <GroupPlanHeader tab="alteracoes" member={member} plans={plans} plan={plan} changes={0} />
        {plan && from ? (
          <>
            <FilterBar
              end={
                canEditPlan(member.can, plan.status) &&
                plan.status !== "rascunho" && <SaveVersionButton planId={plan.id} />
              }
            >
              <VersionSelect name="desde" label="De" value={String(from.number)} options={options} />
              <VersionSelect
                name="ate"
                label="até"
                value={to ? String(to.number) : ""}
                emptyLabel="Agora"
                options={options.filter((item) => Number(item.value) > from.number)}
              />
            </FilterBar>
            <PlanDiff items={items} />
          </>
        ) : (
          <EmptyState
            title="Nada para comparar ainda"
            description="As alterações são contadas a partir da aprovação do plano: aprovar guarda como ele estava."
          />
        )}
      </PageBody>
    </div>
  );
}
