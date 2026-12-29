"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@geas/ui/components/link";
import { IconAlertTriangle, IconCircleCheck, IconLoader2, IconMinus } from "@tabler/icons-react";
import { accountBalanceBefore } from "@/app/(financeiro)/financeiro/extrato/importar/actions";
import { dateBR, money } from "@/lib/format";
import { fileOpeningBalance, openingDifference } from "@/lib/finance/import-flow";
import type { AccountBalance } from "@/lib/finance/import-schema";
import type { ParsedStatement } from "@/lib/finance/statement-import";
import { cn } from "@geas/ui/lib/utils";

const brl = (cents: number) => money(cents / 100);
const ACCOUNTS_HREF = "/financeiro/configuracoes/contas";

type Tone = "ok" | "none" | "differs" | "loading";

const TONE_ICON = {
  ok: <IconCircleCheck className="size-4 text-success" aria-hidden />,
  none: <IconMinus className="size-4 text-muted-foreground" aria-hidden />,
  differs: <IconAlertTriangle className="size-4 text-warning" aria-hidden />,
  loading: <IconLoader2 className="size-4 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />,
} satisfies Record<Tone, ReactNode>;

const TONE_TEXT = { ok: "confere", none: "sem dados para conferir", differs: "diferente", loading: "calculando" };

function Check({ label, tone, children }: { label: string; tone: Tone; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 sm:grid-cols-[1rem_11rem_minmax(0,1fr)]">
      <span className="pt-0.5">{TONE_ICON[tone]}</span>
      <dt className="font-medium">
        {label}
        <span className="sr-only">: {TONE_TEXT[tone]}</span>
      </dt>
      <dd
        className={cn(
          "m-0 text-pretty text-muted-foreground max-sm:col-start-2",
          tone === "differs" && "text-foreground",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/**
 * Os dois testes de saldo da conferência, num bloco só e com nome: a sequência do próprio arquivo (saldo inicial +
 * movimentos = saldo final) e o encaixe com o sistema (saldo inicial do arquivo × saldo da conta na primeira data do
 * arquivo). Nenhum dos dois impede a importação: diferença é aviso (âmbar), nunca erro.
 */
export function BalanceChecks({
  accountId,
  date,
  statement,
}: {
  accountId?: string;
  date?: string;
  statement: ParsedStatement;
}) {
  return (
    <section aria-labelledby="balance-checks-title" className="grid gap-2 text-xs">
      <h3 id="balance-checks-title" className="m-0 text-sm font-semibold">
        Saldos
      </h3>
      <dl className="m-0 grid gap-2">
        <FileSequence statement={statement} />
        {accountId && date ? (
          <SystemFit accountId={accountId} date={date} statement={statement} />
        ) : (
          <Check label="Encaixe com a conta" tone="none">
            Escolha a conta para comparar com o saldo dela no sistema.
          </Check>
        )}
      </dl>
    </section>
  );
}

function FileSequence({ statement }: { statement: ParsedStatement }) {
  const { balanceCheck, openingBalanceCents, closingBalanceCents } = statement;
  const balances = [
    openingBalanceCents !== undefined && `inicial ${brl(openingBalanceCents)}`,
    closingBalanceCents !== undefined && `final ${brl(closingBalanceCents)}`,
  ]
    .filter(Boolean)
    .join(", ");
  if (!balanceCheck)
    return (
      <Check label="Sequência do arquivo" tone="none">
        O arquivo não traz saldo inicial e final para conferir com os movimentos
        {balances ? <span className="num"> (saldo {balances})</span> : null}.
      </Check>
    );
  if (balanceCheck.ok)
    return (
      <Check label="Sequência do arquivo" tone="ok">
        Saldo inicial + movimentos = saldo final <span className="num">({balances})</span>.
      </Check>
    );
  return (
    <Check label="Sequência do arquivo" tone="differs">
      Os movimentos não levam do saldo inicial ao final <span className="num">({balances})</span>. Pode haver linha de
      saldo misturada aos movimentos: confira “Ignorar linhas com” nos ajustes de leitura.
    </Check>
  );
}

function SystemFit({ accountId, date, statement }: { accountId: string; date: string; statement: ParsedStatement }) {
  const key = `${accountId}|${date}`;
  const [result, setResult] = useState<{ key: string; data?: AccountBalance; error?: string } | null>(null);
  useEffect(() => {
    let current = true;
    accountBalanceBefore({ accountId, date }).then((response) => {
      if (current) setResult({ key: `${accountId}|${date}`, data: response.data, error: response.error });
    });
    return () => {
      current = false;
    };
  }, [accountId, date]);

  const label = "Encaixe com a conta";
  const file = fileOpeningBalance(statement);
  const loaded = result?.key === key ? result : null;
  const system = loaded?.data;

  if (!loaded)
    return (
      <Check label={label} tone="loading">
        Calculando o saldo da conta no sistema…
      </Check>
    );
  if (loaded.error || !system)
    return (
      <Check label={label} tone="none">
        Não deu para calcular o saldo da conta ({loaded.error ?? "resposta inválida"}). A importação não depende disso.
      </Check>
    );
  if (!file)
    return (
      <Check label={label} tone="none">
        O arquivo não traz saldo para comparar
        {system.balanceCents !== null && (
          <>
            {" "}
            (a conta tem <span className="num">{brl(system.balanceCents)}</span> em{" "}
            <span className="num">{dateBR(date)}</span>)
          </>
        )}
        .
      </Check>
    );
  if (system.beforeOpening || system.balanceCents === null)
    return (
      <Check label={label} tone="none">
        O arquivo começa antes do saldo inicial cadastrado na conta (
        <span className="num">{system.openingDate ? dateBR(system.openingDate) : "sem data"}</span>), então não há saldo
        para comparar.{" "}
        <Link href={ACCOUNTS_HREF} className="text-primary underline underline-offset-4">
          Ajustar a conta
        </Link>
      </Check>
    );

  const difference = openingDifference(file.cents, system.balanceCents)!;
  if (difference === 0)
    return (
      <Check label={label} tone="ok">
        O arquivo começa com <span className="num">{brl(file.cents)}</span> em{" "}
        <span className="num">{dateBR(date)}</span>, o mesmo saldo da conta no sistema.
      </Check>
    );

  // Conta sem saldo inicial nem lançamentos antes: é a primeira importação, não um erro.
  const blankAccount = system.openingBalanceCents === 0 && !system.entryCount && !system.openingDate;
  if (blankAccount)
    return (
      <Check label={label} tone="differs">
        O arquivo começa com <span className="num">{brl(file.cents)}</span> em{" "}
        <span className="num">{dateBR(date)}</span>, mas a conta não tem saldo inicial cadastrado (o sistema conta{" "}
        <span className="num">R$ 0,00</span>). É o normal na primeira importação de uma conta.{" "}
        <Link href={ACCOUNTS_HREF} className="text-primary underline underline-offset-4">
          Cadastrar o saldo inicial da conta
        </Link>
      </Check>
    );
  return (
    <Check label={label} tone="differs">
      O arquivo começa com <span className="num">{brl(file.cents)}</span> em <span className="num">{dateBR(date)}</span>
      ; no sistema a conta tem <span className="num">{brl(system.balanceCents)}</span> (saldo inicial{" "}
      <span className="num">{brl(system.openingBalanceCents)}</span> +{" "}
      <span className="num">{system.entryCount ?? 0}</span> {system.entryCount === 1 ? "lançamento" : "lançamentos"}{" "}
      antes). Diferença de <strong className="num whitespace-nowrap">{brl(difference)}</strong>: pode faltar importar o
      extrato anterior, conciliar ou lançar algo antes desta data. A importação continua possível.
    </Check>
  );
}
