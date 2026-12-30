"use client";

import { useRouter } from "next/navigation";
import { IconPrinter } from "@tabler/icons-react";
import { buttonVariants } from "@geas/ui/components/button";
import { FilterField } from "@geas/ui/components/filter-bar";
import { Link } from "@geas/ui/components/link";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { deletePlan, setPlanStatus } from "@/app/(acoes)/acoes/plano-de-grupo/actions";
import { useCatalogCommand } from "@/components/shell/catalog-row";
import { RowActionsButton, type RowActionGroups } from "@/components/shell/row-actions";
import type { GroupPlan, GroupPlanStatus } from "@/lib/tasks/group-plan";

/** O ano do plano e o menu dele (novo plano, ajustar indicadores, aprovar, encerrar, reabrir, apagar). */
export function PlanControls({
  plans,
  plan,
  path,
  canPlan,
  canEdit,
  canApprove,
}: {
  plans: GroupPlan[];
  plan: GroupPlan;
  path: string;
  canPlan: boolean;
  canEdit: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [run, running] = useCatalogCommand();
  const move = (from: GroupPlanStatus, to: GroupPlanStatus, label: string) =>
    canApprove &&
    plan.status === from && { label, disabled: running, onSelect: () => run(() => setPlanStatus(plan.id, to)) };
  const groups: RowActionGroups = [
    [
      canEdit && {
        label: "Ajustar indicadores…",
        onSelect: () => router.push(`/acoes/plano-de-grupo/indicadores?plano=${plan.startYear}`),
      },
      canPlan && { label: "Novo plano…", onSelect: () => router.push("/acoes/plano-de-grupo/novo") },
    ],
    [
      move("rascunho", "aprovado", "Aprovar plano"),
      move("aprovado", "encerrado", "Encerrar plano"),
      move("aprovado", "rascunho", "Reabrir como rascunho"),
      move("encerrado", "aprovado", "Desfazer o encerramento"),
    ],
    [
      canPlan &&
        plan.status === "rascunho" && {
          label: "Apagar plano…",
          destructive: true,
          disabled: running,
          onSelect: () =>
            run(() => deletePlan(plan.id), {
              title: `Apagar o plano ${plan.startYear}?`,
              description: "O diagnóstico, as metas e as versões dele também são apagados. As ações do ano ficam.",
              confirmLabel: "Apagar",
            }),
        },
    ],
  ];
  return (
    <>
      <FilterField label="Plano" htmlFor="group-plan-select">
        <OptionSelect
          id="group-plan-select"
          className="w-auto"
          value={String(plan.startYear)}
          options={plans.map((item) => ({ value: String(item.startYear), label: String(item.startYear) }))}
          onValueChange={(year) => router.push(`${path}?plano=${year}`)}
        />
      </FilterField>
      <Link
        href={`/acoes/relatorios/plano-de-grupo?plano=${plan.startYear}`}
        className={buttonVariants({ variant: "outline", size: "lg" })}
        target="_blank"
        title="Plano de Grupo em PDF (Documento 2)"
      >
        <IconPrinter data-icon="inline-start" aria-hidden /> Imprimir
      </Link>
      {groups.flat().some(Boolean) && <RowActionsButton groups={groups} label="Mais ações do plano" />}
    </>
  );
}
