"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconArrowRight, IconChevronDown, IconSchool } from "@tabler/icons-react";
import { Button } from "@geas/ui/components/button";
import { Link } from "@geas/ui/components/link";
import { cn } from "@geas/ui/lib/utils";
import type { MonthRows, PlanRow } from "@/lib/associates/training";
import { monthTitle } from "@/lib/tasks/dates";
import { PlanTable, type PlanGroup } from "./plan-table";

/**
 * "Plano de formação" na página do mês das Ações, sempre a última linha do grupo do DME: as mesmas linhas da Formação,
 * com o que ficou em aberto de meses anteriores. Marca quem edita a Formação; planejar e atualizar abrem lá.
 */
export function TrainingMonthCard({
  rows,
  month,
  canMark,
  canOpenTraining,
  userId,
}: {
  rows: MonthRows;
  month: string;
  canMark: boolean;
  /** Lê o Associados. */
  canOpenTraining: boolean;
  userId: string;
}) {
  const router = useRouter();
  const [history, setHistory] = useState(false);
  const year = Number(month.slice(0, 4));
  const groups: PlanGroup[] = [
    { key: "carried", title: "Em aberto de meses anteriores", rows: rows.carried },
    { key: "current", title: monthTitle(month), rows: rows.current },
    ...(history ? [{ key: "history", title: "Resolvidos em meses anteriores", rows: rows.history }] : []),
  ].filter((group) => group.rows.length > 0);
  const forecast = (row: PlanRow, param: "planejar" | "atualizar") =>
    `/associados/formacao/previsao?ano=${row.month?.slice(0, 4) ?? year}&${param}=${encodeURIComponent(param === "planejar" ? row.key : row.associateId)}`;
  return (
    // o foco por teclado para abaixo das três faixas grudadas
    <section aria-labelledby="training-month-title" className="[&_:is(a,button,[role=checkbox])]:scroll-mt-20">
      {/* gruda logo abaixo da faixa do responsável (12px + h-9 = top-12); o cabeçalho da tabela, abaixo dela (+ h-11) */}
      <div
        className="z-10 flex h-11 items-center gap-3 border-b bg-card px-3 [@media(min-height:30rem)]:sticky [@media(min-height:30rem)]:top-12"
        data-training-title
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <IconSchool className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <h3 id="training-month-title" className="m-0 truncate text-base leading-snug font-semibold text-primary">
            Plano de formação
          </h3>
        </div>
        {canOpenTraining && (
          <Link
            href={`/associados/formacao/previsao?ano=${year}`}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            <span>
              Abrir<span className="max-sm:sr-only"> em Formação</span>
            </span>{" "}
            <IconArrowRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>
      {groups.length > 0 && (
        <PlanTable
          caption={`Plano de formação, ${monthTitle(month)}`}
          groups={groups}
          year={year}
          canMark={canMark}
          canOpenEvent
          headClassName="z-10 shadow-[0_1px_0_var(--border)] [@media(min-height:30rem)]:sticky [@media(min-height:30rem)]:top-23 [&_tr]:border-b-0"
          userId={userId}
          since={month}
          onPlan={(row) => router.push(forecast(row, "planejar"))}
          onUpdate={(row) => router.push(forecast(row, "atualizar"))}
        />
      )}
      {rows.history.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="m-2"
          aria-expanded={history}
          onClick={() => setHistory((open) => !open)}
        >
          <IconChevronDown className={cn("transition-transform", history && "rotate-180")} aria-hidden />
          {rows.history.length} {rows.history.length === 1 ? "resolvido" : "resolvidos"} em meses anteriores
        </Button>
      )}
    </section>
  );
}
