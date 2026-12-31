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
import type { GroupPlan } from "@/lib/tasks/group-plan";
import type { PlanStatus } from "@/lib/tasks/model";

/**
 * O ano do plano e o menu dele (novo plano, ajustar indicadores, aprovar, encerrar, reabrir, apagar). Só aqui a situação
 * do ano muda: ela vale para o Plano de Grupo, as ações e os eventos.
 */
export function PlanControls({
  plans,
  plan,
  path,
  canPlan,
  canEdit,
  canApprove,
  canCarry,
}: {
  plans: GroupPlan[];
  plan: GroupPlan;
  path: string;
  canPlan: boolean;
  canEdit: boolean;
  canApprove: boolean;
  /** Cria ações ou eventos neste ano. */
  canCarry: boolean;
}) {
  const router = useRouter();
  const [run, running] = useCatalogCommand();
  const move = (from: PlanStatus, to: PlanStatus, label: string, title: string, description: string) =>
    canApprove &&
    plan.status === from && {
      label: `${label}…`,
      disabled: running,
      onSelect: () =>
        run(() => setPlanStatus(plan.id, to), { title, description, confirmLabel: label, destructive: false }),
    };
  const year = plan.startYear;
  const before = plans.find((item) => item.startYear < year);
  const groups: RowActionGroups = [
    [
      canEdit && {
        label: plan.indicators ? "Ajustar indicadores…" : "Escolher indicadores…",
        onSelect: () =>
          router.push(
            plan.indicators
              ? `/acoes/plano-de-grupo/indicadores?plano=${year}`
              : `/acoes/plano-de-grupo/novo?ano=${year}`,
          ),
      },
      canCarry &&
        before && {
          label: `Trazer de ${before.startYear}…`,
          onSelect: () => router.push(`/acoes/plano-de-grupo/trazer?plano=${year}`),
        },
      canPlan && { label: "Novo plano…", onSelect: () => router.push("/acoes/plano-de-grupo/novo") },
    ],
    [
      move(
        "rascunho",
        "aprovado",
        "Aprovar o ano",
        `Aprovar o ano de ${year}?`,
        [
          !plan.indicators && "Este ano ainda não tem Plano de Grupo: só as ações e os eventos serão aprovados.",
          "O plano, as ações e os eventos ficam guardados como estão, e toda mudança daqui em diante aparece em Alterações.",
          "Só a coordenação das Ações continua criando e mudando; os responsáveis seguem marcando.",
        ]
          .filter(Boolean)
          .join(" "),
      ),
      // antes, decidir o que ficou em aberto
      canApprove &&
        plan.status === "aprovado" && {
          label: "Encerrar o ano…",
          onSelect: () => router.push(`/acoes/plano-de-grupo/encerrar?plano=${year}`),
        },
      move(
        "aprovado",
        "rascunho",
        "Reabrir como rascunho",
        `Reabrir o ano de ${year}?`,
        "Quem cria ações volta a criar e a mudar as suas. A versão aprovada continua guardada.",
      ),
      move(
        "encerrado",
        "aprovado",
        "Desfazer o encerramento",
        `Desfazer o encerramento de ${year}?`,
        "As marcas e as mudanças voltam a valer como no ano aprovado.",
      ),
    ],
    [
      canPlan &&
        plan.status === "rascunho" &&
        plan.indicators > 0 && {
          label: "Apagar diagnóstico e metas…",
          destructive: true,
          disabled: running,
          onSelect: () =>
            run(() => deletePlan(plan.id), {
              title: `Apagar o diagnóstico e as metas de ${year}?`,
              description: "Os indicadores escolhidos também saem. As ações, os eventos e as versões guardadas ficam.",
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
      {plan.indicators > 0 && (
        <Link
          href={`/acoes/relatorios/plano-de-grupo?plano=${plan.startYear}`}
          className={buttonVariants({ variant: "outline", size: "lg" })}
          target="_blank"
          title="Plano de Grupo em PDF (Documento 2)"
        >
          <IconPrinter data-icon="inline-start" aria-hidden /> Imprimir
        </Link>
      )}
      {groups.flat().some(Boolean) && <RowActionsButton groups={groups} label="Mais ações do plano" />}
    </>
  );
}
