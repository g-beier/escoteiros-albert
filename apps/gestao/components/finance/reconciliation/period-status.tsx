"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconAlertTriangle, IconArrowRight, IconCircleCheck, IconInfoCircle, IconUpload } from "@tabler/icons-react";
import { buttonVariants } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import { reconciliationHref, type Closing, type MonthStatus } from "@/lib/finance/reconciliation";
import { dateBR } from "@/lib/format";
import { brl, plural } from "./parts";
import { useLineView } from "./use-line-view";

const ACCOUNTS_HREF = "/financeiro/configuracoes/contas";

/** Os meses em volta do período, com o que falta em cada um; o clique abre o mês. */
export function MonthStrip({ months, accountId }: { months: MonthStatus[]; accountId: string }) {
  const [view] = useLineView();
  const strip = useRef<HTMLElement>(null);
  // no celular os seis meses não cabem: a faixa abre com o mês atual à vista, sem rolar a página
  useEffect(() => {
    const box = strip.current;
    const month = box?.querySelector<HTMLElement>("[aria-current]")?.closest("li");
    if (box && month) box.scrollLeft += month.getBoundingClientRect().right - box.getBoundingClientRect().right;
  }, [months]);
  return (
    <nav ref={strip} aria-label="Meses" className="overflow-x-auto surface">
      <ul className="m-0 flex list-none divide-x p-0">
        {months.map((month) => (
          <li key={month.month} className="min-w-28 flex-1">
            <Link
              href={reconciliationHref({ conta: accountId, de: month.from, ate: month.to, mostrar: view })}
              aria-current={month.current ? "true" : undefined}
              className="block h-full px-3 py-2 text-sm font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-brand-purple-soft"
            >
              {month.label}
              <span
                className={cn(
                  "block num text-xs font-normal",
                  month.open ? "text-warning" : month.lines ? "text-success" : "text-muted-foreground",
                )}
              >
                {month.open ? plural(month.open, "pendente", "pendentes") : month.lines ? "Resolvido" : "Sem linhas"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Balance({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("m-0 num text-sm", strong && "font-semibold")}>{children}</dd>
    </div>
  );
}

/** A resposta da tela: o período fecha com o extrato? Quanto falta e o próximo passo. */
export function PeriodStatus({
  accountName,
  hasImports,
  lines,
  pending,
  closing,
  elsewhere,
}: {
  accountName: string;
  hasImports: boolean;
  /** Linhas do extrato no período. */
  lines: number;
  /** Linhas do extrato ainda abertas no período. */
  pending: number;
  closing: Closing;
  /** Linhas abertas da conta fora do período mostrado: quantas e o link para o mês da mais antiga. */
  elsewhere: { count: number; label: string; href: string } | null;
}) {
  // sem linha nem saldo, o provável é que o extrato do período não tenha entrado: não é "nada pendente"
  const missing = hasImports && !lines && !closing.ok;
  const closes = closing.ok && closing.differenceCents === 0;
  const [Icon, tone, headline] = !hasImports
    ? [IconUpload, "text-muted-foreground", `Nenhum extrato importado em ${accountName}.`]
    : pending
      ? [IconAlertTriangle, "text-warning", `${plural(pending, "linha", "linhas")} para resolver neste período`]
      : missing
        ? [IconInfoCircle, "text-muted-foreground", "Nenhuma linha do extrato neste período."]
        : closes
          ? [IconCircleCheck, "text-success", "O período fecha com o extrato."]
          : closing.ok
            ? [IconAlertTriangle, "text-warning", "Nada pendente, mas o saldo não fecha com o do extrato."]
            : [IconInfoCircle, "text-muted-foreground", "Nada pendente neste período."];
  return (
    <section
      aria-label="Situação do período"
      className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 surface px-4 py-3"
    >
      <div className="grid min-w-0 gap-1">
        <p className="m-0 flex items-start gap-2 text-base font-semibold text-pretty">
          <Icon className={cn("mt-0.5 size-5 shrink-0", tone)} aria-hidden /> {headline}
        </p>
        <div className="grid justify-items-start gap-1.5 pl-7 text-sm text-pretty text-muted-foreground empty:hidden">
          {missing && <p className="m-0">Se o banco já fechou estes dias, use Importar extrato, no alto da tela.</p>}
          {hasImports && !missing && !closing.ok && (
            <p className="m-0">Ainda não dá para conferir o saldo. {closing.reason}</p>
          )}
          {!hasImports && <p className="m-0">Use Importar extrato, no alto da tela, para trazer o OFX da conta.</p>}
          {elsewhere && (
            <Link
              href={elsewhere.href}
              className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
            >
              {plural(elsewhere.count, "linha aberta", "linhas abertas")} em outros meses, a partir de {elsewhere.label}
              <IconArrowRight className="size-3.5" aria-hidden />
            </Link>
          )}
          {hasImports && !missing && !closing.ok && closing.missing === "inicial" && (
            <Link href={ACCOUNTS_HREF} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Cadastrar o saldo inicial da conta
            </Link>
          )}
        </div>
      </div>
      {closing.ok && (
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-2">
          <Balance label={`Saldo inicial em ${dateBR(closing.openingDate)}`}>{brl(closing.openingCents)}</Balance>
          <Balance label="Calculado no Gestão">{brl(closing.openingCents + closing.movementsCents)}</Balance>
          <Balance label={`Extrato em ${dateBR(closing.closingDate)}`}>{brl(closing.closingCents)}</Balance>
          <Balance label="Diferença" strong>
            <span className={closes ? "text-success" : "text-destructive"}>{brl(closing.differenceCents)}</span>
          </Balance>
        </dl>
      )}
    </section>
  );
}
