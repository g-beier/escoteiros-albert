import { Badge } from "@geas/ui/components/badge";
import { PLAN_STATUS_LABELS, type PlanStatus } from "@/lib/tasks/model";

/** A situação do ano, igual no Plano de Grupo e em Configurações › Plano do ano. */
export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  return (
    <Badge variant={status === "aprovado" ? "success" : status === "encerrado" ? "muted" : "caution"}>
      {PLAN_STATUS_LABELS[status]}
    </Badge>
  );
}
