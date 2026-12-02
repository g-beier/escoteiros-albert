import { YearSelect } from "@/components/shell/year-select";
import type { TaskPlan } from "@/lib/tasks/model";

/**
 * Ano do Programa de Grupo no canto direito do cabeçalho (o mesmo seletor do Financeiro): só os planos que existem; criar
 * um plano é em Configurações › Plano do ano. `href` monta o endereço da mesma tela no outro ano (mantendo os filtros).
 */
export function PlanSelect({
  plans,
  current,
  href,
}: {
  plans: Pick<TaskPlan, "year">[];
  current: number | null;
  href: (year: number) => string;
}) {
  const years = [...new Set(plans.map((p) => p.year))].sort((a, b) => b - a);
  if (years.length === 0 || current === null) return null;
  return <YearSelect year={current} links={years.map((year) => ({ year, href: href(year) }))} />;
}
