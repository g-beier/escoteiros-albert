import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionCount, SectionHeader } from "@geas/ui/components/section-card";
import { upperCaseName } from "@geas/ui/lib/text";
import { cn } from "@geas/ui/lib/utils";
import { IconArrowRight } from "@tabler/icons-react";
import { FeeMark } from "@/components/finance/fees/fee-cell";
import { dateBR, formatCents } from "@/lib/format";
import { FEE_MONTH_NAMES, type CellState, type FeeRow } from "@/lib/finance/fees";

/** Palavra curta sob cada mês da régua (na ficha, sem a legenda da grade). */
const MONTH_WORD: Record<CellState, string> = {
  pago: "pago",
  atencao: "atenção",
  nao_pago: "não pago",
  isento: "isento",
  atrasado: "atrasado",
  sugestao: "a confirmar",
  vazio: "a vencer",
  fora: "",
};

const short = (month: number) => FEE_MONTH_NAMES[month]!.slice(0, 3);

/** "mar.–nov." ou "jun." para uma sequência de meses. */
function span(months: number[]) {
  if (!months.length) return "";
  const first = short(months[0]!);
  const last = short(months[months.length - 1]!);
  return months.length === 1 ? `${first}.` : `${first}.–${last}.`;
}

export type FeeSummary = {
  year: number;
  row: FeeRow | null;
  /** Mensalidade do mês para este associado (individual > desconto de irmão > valor do ano). */
  monthlyCents: number | null;
  /** Por que o valor difere do ano: "desconto de irmão", motivo do valor individual. */
  monthlyNote: string | null;
  payer: string | null;
};

/**
 * Mensalidades do ano na ficha do associado, só para ver (quem lê o Financeiro): quanto está em aberto, quantos meses
 * pagos, o valor do mês e quem paga; abaixo, a régua de março a dezembro com a marca da grade e uma palavra por mês.
 */
export function FeeSummaryCard({ year, row, monthlyCents, monthlyNote, payer }: FeeSummary) {
  const section = row?.associate.section;
  const href = `/financeiro/mensalidades/controle${section ? `?secao=${encodeURIComponent(section)}` : ""}`;
  const definitiveOn = row?.associate.definitiveOn?.slice(0, 10) ?? null;
  const hiddenText = !row
    ? "Sem mensalidade neste ano."
    : row.hidden === "provisorio"
      ? "Registro provisório: não paga mensalidade até o registro definitivo."
      : row.hidden === "definitivo"
        ? `Registro definitivo em ${dateBR(definitiveOn!)}, depois do último vencimento do ano: a mensalidade começa em ${year + 1}.`
        : row.hidden === "isento"
          ? `Isento em ${year}${row.exemption?.reason ? `: ${row.exemption.reason}` : ""}.`
          : row.hidden === "fora"
            ? `Fora do grupo em ${year}.`
            : null;
  const charged = row ? row.cells.filter((c) => c.state !== "fora") : [];
  const skipped = row ? row.cells.filter((c) => c.state === "fora").map((c) => c.month) : [];
  const firstCharged = charged[0]?.month;
  const beforeDefinitive =
    definitiveOn && Number(definitiveOn.slice(0, 4)) === year && firstCharged
      ? skipped.filter((month) => month < firstCharged)
      : [];
  const outside = skipped.filter((month) => !beforeDefinitive.includes(month));
  const overdue = row?.overdue ?? 0;

  return (
    <SectionCard aria-labelledby="fee-summary-title">
      <SectionHeader
        title={`Mensalidades ${year}`}
        titleId="fee-summary-title"
        description="Março a dezembro, como na grade do Financeiro. Só para consulta: os pagamentos se registram lá."
      >
        {row && !row.hidden && (
          <SectionCount>
            {overdue ? `${overdue} ${overdue === 1 ? "mês atrasado" : "meses atrasados"}` : "em dia"}
          </SectionCount>
        )}
        <Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
          Abrir em Mensalidades <IconArrowRight className="size-3.5" aria-hidden />
        </Link>
      </SectionHeader>

      <div className="grid gap-5 px-4 py-4">
        {hiddenText ? (
          <p className="m-0 text-sm">{hiddenText}</p>
        ) : (
          row && (
            <dl className="m-0 flex flex-wrap gap-x-10 gap-y-3 text-sm">
              <Fact label="Em aberto">
                <span className={cn("num text-base font-semibold", overdue > 0 && "text-destructive")}>
                  {overdue === 0
                    ? "Nada"
                    : monthlyCents != null
                      ? formatCents(overdue * monthlyCents)
                      : `${overdue} ${overdue === 1 ? "mês" : "meses"}`}
                </span>
              </Fact>
              <Fact label="Pagos">
                <span className="num text-base font-semibold">
                  {row.paid} de {charged.length}
                </span>
              </Fact>
              <Fact label="Mensalidade">
                {monthlyCents != null ? (
                  <span className="num text-base font-semibold">{formatCents(monthlyCents)}</span>
                ) : (
                  <span className="text-base text-muted-foreground">sem valor no ano</span>
                )}
                {monthlyNote && <span className="ml-1.5 text-xs text-muted-foreground">{monthlyNote}</span>}
              </Fact>
              <Fact label="Responsável financeiro">
                <span className="text-base font-medium">{payer ? upperCaseName(payer) : "—"}</span>
              </Fact>
            </dl>
          )
        )}

        {row && !row.hidden && (
          <div className="grid gap-2">
            <ol
              className="m-0 grid list-none grid-cols-5 gap-x-2 gap-y-4 p-0 sm:grid-cols-10"
              aria-label={`Meses de ${year}`}
            >
              {row.cells.map((cell) => (
                <li key={cell.month} className="grid justify-items-center gap-1 text-center">
                  <span className="text-xs font-semibold text-muted-foreground uppercase" aria-hidden>
                    {short(cell.month)}
                  </span>
                  <FeeMark state={cell.state} className="size-8" />
                  <span
                    className={cn(
                      "text-xs",
                      cell.state === "atrasado" || cell.state === "nao_pago"
                        ? "font-semibold text-destructive"
                        : cell.state === "pago"
                          ? "text-success"
                          : "text-muted-foreground",
                    )}
                  >
                    <span className="sr-only">{FEE_MONTH_NAMES[cell.month]}: </span>
                    {cell.state === "fora" ? <span className="sr-only">não cobrado</span> : MONTH_WORD[cell.state]}
                  </span>
                </li>
              ))}
            </ol>
            {skipped.length > 0 && (
              <p className="m-0 text-xs text-muted-foreground">
                Não cobrados:{" "}
                {[
                  beforeDefinitive.length > 0 &&
                    `${span(beforeDefinitive)} antes do registro definitivo (${dateBR(definitiveOn!)})`,
                  outside.length > 0 && `${outside.map((m) => `${short(m)}.`).join(", ")} fora do grupo`,
                ]
                  .filter(Boolean)
                  .join("; ")}
                .
              </p>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="m-0">{children}</dd>
    </div>
  );
}
