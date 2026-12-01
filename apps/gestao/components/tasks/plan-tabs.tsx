import { SectionTabs } from "@geas/ui";
import type { TaskPlan } from "@/lib/tasks/model";

/**
 * Troca de ano (Programa de Grupo) nas telas das Ações: um botão por plano, do mais antigo ao mais novo; `href` monta o
 * endereço da mesma tela no outro ano (mantendo os filtros). Para o Editor, "Novo plano" leva a Configurações.
 */
export function PlanTabs({
  plans,
  current,
  href,
  canManage = false,
}: {
  plans: Pick<TaskPlan, "year">[];
  current: number | null;
  href: (year: number) => string;
  canManage?: boolean;
}) {
  const years = [...new Set(plans.map((p) => p.year))].sort((a, b) => a - b);
  if (years.length === 0 && !canManage) return null;
  const next = (years.at(-1) ?? new Date().getFullYear()) + 1;
  return (
    <SectionTabs
      label="Ano do Programa de Grupo"
      tabs={[
        ...years.map((year) => ({ href: href(year), label: String(year), active: year === current })),
        ...(canManage ? [{ href: `/acoes/configuracoes/plano?novo=${next}`, label: "Novo plano", active: false }] : []),
      ]}
    />
  );
}
