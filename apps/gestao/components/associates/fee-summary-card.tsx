import { Link } from "@geas/ui/components/link";
import { buttonVariants } from "@geas/ui/components/button";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { IconArrowRight } from "@tabler/icons-react";
import { FeeMark, STATE_LABELS } from "@/components/finance/fees/fee-cell";
import { FEE_MONTH_NAMES, type FeeRow } from "@/lib/finance/fees";

/**
 * Mensalidades do ano na ficha do associado, só para ver (quem lê o Financeiro): os meses de março a dezembro com a
 * mesma marca da grade, quantos pagos e atrasados, e o link para a grade de Mensalidades, onde se registra.
 */
export function FeeSummaryCard({ year, row, section }: { year: number; row: FeeRow | null; section: string | null }) {
  const href = `/financeiro/mensalidades/controle${section ? `?secao=${encodeURIComponent(section)}` : ""}`;
  const status = !row
    ? "Sem mensalidade neste ano."
    : row.hidden === "provisorio"
      ? "Registro provisório: sem mensalidade até o registro definitivo."
      : row.hidden === "isento" || row.exemption
        ? `Isento${row.exemption?.reason ? `: ${row.exemption.reason}` : ""}.`
        : row.hidden === "fora"
          ? "Fora do grupo no ano."
          : `${row.paid} ${row.paid === 1 ? "mês pago" : "meses pagos"}${
              row.overdue ? ` · ${row.overdue} ${row.overdue === 1 ? "atrasado" : "atrasados"}` : ""
            }`;
  return (
    <SectionCard aria-labelledby="fee-summary-title">
      <SectionHeader title={`Mensalidades ${year}`} titleId="fee-summary-title">
        <Link href={href} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Abrir em Mensalidades <IconArrowRight data-icon="inline-end" />
        </Link>
      </SectionHeader>
      <div className="grid gap-3 p-4">
        <p className={row && row.overdue > 0 && !row.hidden ? "m-0 text-sm text-destructive" : "m-0 text-sm"}>
          {status}
        </p>
        {row && !row.hidden && (
          <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={`Meses de ${year}`}>
            {row.cells.map((cell) => (
              <li
                key={cell.month}
                className="grid justify-items-center gap-1"
                title={`${FEE_MONTH_NAMES[cell.month]}: ${STATE_LABELS[cell.state]}`}
              >
                <FeeMark state={cell.state} />
                <span className="text-[11px] text-muted-foreground">{FEE_MONTH_NAMES[cell.month]!.slice(0, 3)}</span>
                <span className="sr-only">{STATE_LABELS[cell.state]}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </SectionCard>
  );
}
