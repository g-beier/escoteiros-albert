import type { ReactNode } from "react";
import { PageHeader, SectionTabs } from "@geas/ui";
import { PlanStatusBadge } from "@/components/tasks/plan-status-badge";
import { PlanControls } from "@/components/tasks/group-plan/plan-controls";
import type { Member } from "@/lib/server/session";
import { creatableKinds } from "@/lib/tasks/access";
import { canEditPlan, type GroupPlan } from "@/lib/tasks/group-plan";

/** Cabeçalho das telas do Plano de Grupo: abas, o ano e o que fazer com o plano. */
export function GroupPlanHeader({
  tab,
  member,
  plans,
  plan,
  changes,
  description,
}: {
  tab: "plano" | "alteracoes" | "balanco";
  member: Member;
  plans: GroupPlan[];
  plan: GroupPlan | null;
  /** Itens mudados desde a aprovação (0 = sem contagem). */
  changes: number;
  description?: ReactNode;
}) {
  const query = plan ? `?plano=${plan.startYear}` : "";
  const base = "/acoes/plano-de-grupo";
  return (
    <PageHeader
      title="Plano de Grupo"
      crumbs={[
        { label: "Ações", href: "/acoes" },
        { label: "Plano de Grupo", href: base },
        ...(tab === "plano" ? [] : [{ label: tab === "alteracoes" ? "Alterações" : "Balanço" }]),
      ]}
      tabs={
        <SectionTabs
          label="Vista do plano"
          tabs={[
            { href: `${base}${query}`, label: "Diagnóstico, metas e ações", active: tab === "plano" },
            {
              href: `${base}/alteracoes${query}`,
              label: changes ? `Alterações (${changes})` : "Alterações",
              active: tab === "alteracoes",
            },
            { href: `${base}/balanco${query}`, label: "Balanço", active: tab === "balanco" },
          ]}
        />
      }
      actions={
        plan && (
          <PlanControls
            plans={plans}
            plan={plan}
            path={tab === "plano" ? base : `${base}/${tab}`}
            canPlan={member.can("acoes:planejar")}
            canEdit={canEditPlan(member.can, plan.status)}
            canApprove={member.can("acoes:revisar-acoes")}
            canCarry={creatableKinds(member, plan.status).length > 0}
          />
        )
      }
      description={
        plan && (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <PlanStatusBadge status={plan.status} />
            {description && <span>{description}</span>}
          </span>
        )
      }
    />
  );
}
