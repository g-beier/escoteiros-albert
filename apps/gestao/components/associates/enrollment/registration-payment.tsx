"use client";

import { useState, useTransition, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@geas/ui/components/alert";
import { Button } from "@geas/ui/components/button";
import { Input } from "@geas/ui/components/input";
import { Label } from "@geas/ui/components/label";
import { Link } from "@geas/ui/components/link";
import { MoneyInput } from "@geas/ui/components/money-input";
import { OptionSelect } from "@geas/ui/components/option-controls";
import { registrationPayment } from "@/app/(associados)/associados/inscricao/actions";
import type { ActionResult } from "@geas/ui/lib/use-action-toast";
import { useToday } from "@/components/shell/use-today";
import { dateBR, formatCents } from "@/lib/format";
import { formatInputCents as centsToInput } from "@/lib/money";
import type { RegistrationLaunch } from "@/lib/server/associates/enrollment";

/** O que o passo Pagamento sabe do Financeiro (vazio para quem não lança nele). */
export type EnrollmentFinance = {
  canWrite: boolean;
  /** Vê quem deve: pode anotar o que ficou devendo. */
  canOwe: boolean;
  /** Quem lança no Financeiro, para quem não lança. */
  contacts: string[];
  methods: { id: string; name: string }[];
  /** Valor do registro desta etapa (Configurações › Mensalidades). */
  priceCents: number | null;
  /** Rubrica de receita do registro escolhida. */
  configured: boolean;
  launches: RegistrationLaunch[];
};

/**
 * Pagamento do registro anotado no próprio passo: data, quanto a família pagou (e como) e quanto ficou devendo. Vira
 * lançamento de receita para revisar e dívida em Devedores, na rubrica do registro; não sai do assistente.
 */
export function RegistrationPayment({
  enrollmentId,
  checkKey,
  finance,
  today: serverToday,
  submitAction = registrationPayment,
  idField = "enrollmentId",
}: {
  enrollmentId: string;
  /** Quem grava: a inscrição de jovens (POP 01) ou a de voluntários (POP 03), com o nome do campo do id. */
  submitAction?: (previous: ActionResult, data: FormData) => Promise<ActionResult>;
  idField?: "enrollmentId" | "volunteerId";
  /** Item do passo que o lançamento assinala (com o resumo como acordo). */
  checkKey: string | null;
  finance: EnrollmentFinance;
  today: string;
}) {
  const today = useToday(serverToday);
  const price = finance.priceCents ?? 0;
  const [date, setDate] = useState(today);
  const [paid, setPaid] = useState(price ? centsToInput(price) : "");
  const [paidCents, setPaidCents] = useState<number | null>(price || null);
  const [owed, setOwed] = useState("");
  // a dívida acompanha o que falta para o preço até ser digitada
  const [owedTyped, setOwedTyped] = useState(false);
  const [method, setMethod] = useState(finance.methods.length === 1 ? finance.methods[0].id : "");
  const [busy, startTransition] = useTransition();

  if (!finance.canWrite)
    return (
      <p className="m-0 text-sm text-muted-foreground">
        Quem anota o pagamento do registro no Financeiro é{" "}
        {finance.contacts.length ? finance.contacts.join(", ") : "a tesouraria"}. Combinados ficam no item ao lado.
      </p>
    );

  if (!finance.configured)
    return (
      <Alert>
        <AlertDescription>
          Falta escolher a rubrica de receita do registro em{" "}
          <Link href="/financeiro/configuracoes/mensalidades" className="font-semibold text-primary underline">
            Financeiro › Configurações › Mensalidades
          </Link>
          . Sem ela, o pagamento não tem onde ser lançado.
        </AlertDescription>
      </Alert>
    );

  const changePaid = (text: string, cents: number | null) => {
    setPaid(text);
    setPaidCents(cents);
    if (finance.canOwe && !owedTyped && price) {
      const rest = Math.max(price - (cents ?? 0), 0);
      setOwed(rest ? centsToInput(rest) : "");
    }
  };

  const submit = () =>
    startTransition(async () => {
      const data = new FormData();
      data.set(idField, enrollmentId);
      data.set("date", date);
      data.set("paid", paid);
      data.set("owed", finance.canOwe ? owed : "");
      data.set("paymentMethodId", method);
      if (checkKey) data.set("checkKey", checkKey);
      const result = await submitAction({}, data);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      if (result.success) toast.success(result.success);
      // lançado: os valores saem para um segundo clique não lançar de novo (o que foi fica em "Já anotado")
      setPaid("");
      setPaidCents(null);
      setOwed("");
      setOwedTyped(false);
    });

  // os campos estão dentro do formulário do passo: Enter lança aqui, não avança o passo
  const onEnter = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (!busy) submit();
  };

  return (
    <section aria-labelledby="reg-pay-title" className="grid gap-3 rounded-md border p-3">
      <header className="grid gap-0.5">
        <h3 id="reg-pay-title" className="m-0 text-sm font-semibold">
          Pagamento do registro
        </h3>
        <p className="m-0 text-xs text-muted-foreground">
          {finance.priceCents ? <>Valor configurado: {formatCents(finance.priceCents)}. </> : null}O pago vai ao
          Financeiro para revisar; o que faltar fica em Devedores.
        </p>
      </header>
      <div className="grid items-start gap-x-2 gap-y-3 sm:grid-cols-2 xl:grid-cols-4" onKeyDown={onEnter}>
        <div className="grid gap-1.5">
          <Label htmlFor="reg-pay-date">Data</Label>
          <Input
            id="reg-pay-date"
            type="date"
            max={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="reg-pay-paid">Valor pago</Label>
          <MoneyInput id="reg-pay-paid" value={paid} onValueChange={changePaid} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="reg-pay-method">Forma de pagamento</Label>
          <OptionSelect
            id="reg-pay-method"
            value={method}
            onValueChange={setMethod}
            options={finance.methods.map((m) => ({ value: m.id, label: m.name }))}
            disabled={!paidCents}
          />
        </div>
        {finance.canOwe && (
          <div className="grid gap-1.5">
            <Label htmlFor="reg-pay-owed">Fica devendo</Label>
            <MoneyInput
              id="reg-pay-owed"
              value={owed}
              onValueChange={(text) => {
                setOwed(text);
                setOwedTyped(true);
              }}
            />
          </div>
        )}
      </div>
      <div>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={submit}>
          {busy ? "Lançando…" : "Lançar para revisar"}
        </Button>
      </div>
      {finance.launches.length > 0 && (
        <div className="grid gap-1 border-t pt-2">
          <p className="m-0 text-xs font-semibold text-muted-foreground uppercase">Já anotado</p>
          <ul className="m-0 grid list-none gap-1 p-0 text-sm">
            {finance.launches.map((launch) => (
              <li key={`${launch.kind}-${launch.id}`} className="flex flex-wrap items-baseline gap-x-2">
                <span className="num">{dateBR(launch.date)}</span>
                {launch.kind === "pago" ? (
                  <>
                    <strong className="num">{formatCents(launch.amountCents)} pagos</strong>
                    {launch.toReview && <span className="text-xs text-muted-foreground">para revisar</span>}
                    <Link
                      href={`/financeiro/lancamentos/${launch.id}`}
                      className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                    >
                      Ver lançamento
                    </Link>
                  </>
                ) : (
                  <>
                    <strong className="num">{formatCents(launch.amountCents)} em dívida</strong>
                    <span className="text-xs text-muted-foreground">
                      {launch.openCents ? `falta ${formatCents(launch.openCents)}` : "quitada"}
                    </span>
                    <Link
                      href="/financeiro/mensalidades/devedores"
                      className="text-xs font-semibold text-primary underline-offset-2 hover:underline"
                    >
                      Ver em Devedores
                    </Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
