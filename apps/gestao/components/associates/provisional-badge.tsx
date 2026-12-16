import { Badge } from "@geas/ui/components/badge";
import { IconHourglassHigh, IconHourglassLow, IconHourglassOff } from "@tabler/icons-react";
import { dateBR } from "@/lib/format";
import { provisionalText, type ProvisionalState } from "@/lib/associates/alerts";

const VARIANT = { vencido: "destructive", vencendo: "warning", em_dia: "muted" } as const;
const ICON = { vencido: IconHourglassOff, vencendo: IconHourglassLow, em_dia: IconHourglassHigh } as const;

/**
 * Prazo do registro provisório ("Validade do registro" no Controle de dados; entrada + 30 dias): cinza "Até 19/01" enquanto está em dia, âmbar "Vence em
 * 3 dias" na última semana, vermelho "Vencido em 19/01" depois.
 */
export function ProvisionalBadge({ state, className }: { state: ProvisionalState; className?: string }) {
  const Icon = ICON[state.level];
  return (
    <Badge
      variant={VARIANT[state.level]}
      className={className}
      title={`Registro provisório até ${dateBR(state.dueOn)} (Validade do registro, no Controle de dados).`}
    >
      <Icon data-icon="inline-start" aria-hidden />
      {provisionalText(state)}
    </Badge>
  );
}
