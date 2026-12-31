import { cn } from "@geas/ui/lib/utils";
import {
  cellStatusLabel,
  statusMatrixLabels,
  statusTone,
  type CellStatus,
  type StatusTone,
} from "@/lib/associates/controls";

const TONE_CLASS: Record<StatusTone, string> = {
  ok: "text-success",
  warn: "text-warning",
  danger: "text-destructive",
  info: "text-info",
  muted: "text-muted-foreground",
  empty: "text-muted-foreground",
};

/**
 * Situação em texto colorido e maiúsculo, como as marcas da Frequência (nunca só cor, nunca pílula). `short` usa o rótulo curto (matriz), com o completo no título e
 * para leitores de tela. Sem registro mostra "—" na matriz. `value` (ano ou data do item que mostra um valor)
 * substitui o texto, com a cor da situação; a situação segue no título e para leitores de tela.
 */
export function ControlBadge({
  status,
  short,
  value,
  className,
}: {
  status: CellStatus;
  short?: boolean;
  value?: string | null;
  className?: string;
}) {
  const label = cellStatusLabel(status);
  const text =
    value ?? (status === "sem_registro" ? (short ? "—" : label) : short ? statusMatrixLabels[status] : label);
  return (
    <span
      title={label}
      className={cn(
        "text-2xs font-semibold tracking-wide whitespace-nowrap uppercase",
        value && "num",
        TONE_CLASS[statusTone[status]],
        className,
      )}
    >
      {value ? (
        <>
          {value}
          <span className="sr-only"> ({label})</span>
        </>
      ) : text === label ? (
        text
      ) : (
        <>
          <span aria-hidden>{text}</span>
          <span className="sr-only">{label}</span>
        </>
      )}
    </span>
  );
}
