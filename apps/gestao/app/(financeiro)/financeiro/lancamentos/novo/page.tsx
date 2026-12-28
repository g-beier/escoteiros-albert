import { upperCaseName } from "@geas/ui/lib/text";
import { Link } from "@geas/ui/components/link";
import { notFound } from "next/navigation";
import { SectionCard } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/finance/app-header";
import { PageBody, PageHeader } from "@/components/finance/nav/page-header";
import {
  EntryForm,
  type DebtReceivePrefill,
  type RegistrationEntryPrefill,
  type StatementLinePrefill,
} from "@/components/finance/entries/entry-form";
import { LastListLink } from "@/components/shell/last-list";
import { listHref, registrationBackHref } from "@/lib/finance/entries";
import { dateBR, money } from "@/lib/format";
import { guessPaymentMethod, safeReconciliationHref, suggestedEntryName } from "@/lib/finance/reconciliation";
import { statementLine, type StatementLine } from "@/lib/server/finance/statements";
import { receivable } from "@/lib/server/finance/debts";
import { registrationDraft } from "@/lib/finance/registration";
import { fetchRegistrationSettings } from "@/lib/server/finance/registration";
import { canReceiveDebts } from "@/lib/finance/access";
import { loadEntryContext } from "../context";

export const metadata = { title: "Novo lançamento · GEAS Financeiro" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DEBTS_HREF = "/financeiro/mensalidades/devedores";

export default async function NewEntryPage({
  searchParams,
}: {
  searchParams: Promise<{
    voltar?: string;
    linha?: string;
    receber?: string;
    divida?: string;
    registro?: string;
    direcao?: string;
  }>;
}) {
  const { voltar, linha, receber, divida, registro, direcao } = await searchParams;
  const { member, db, canEdit, catalogs } = await loadEntryContext();
  if (!canEdit) notFound();

  // "Criar lançamento" na conciliação: a linha do extrato preenche data, histórico, valor, conta e forma provável
  let line: StatementLine | null = null;
  if (linha && UUID.test(linha)) {
    line = await statementLine(db, linha);
    if (!line || !member.can("extrato:conciliar")) notFound();
  }
  // "Receber" em Devedores (024): `receber` = associado; um rateio ligado a cada linha em aberto (ou só a `divida`).
  let receive: DebtReceivePrefill | undefined;
  if (receber && UUID.test(receber) && !line) {
    if (!canReceiveDebts(member)) notFound();
    receive =
      (await receivable(db, member.groupId, receber, divida && UUID.test(divida) ? divida : undefined)) ?? undefined;
    if (!receive) notFound();
  }
  let registration: RegistrationEntryPrefill | undefined;
  if (registro && !line && !receive) {
    if (!UUID.test(registro) || (direcao !== "entrada" && direcao !== "saida")) notFound();
    const associate = catalogs.associates.find((person) => person.id === registro && person.active);
    if (!associate) notFound();
    const settings = await fetchRegistrationSettings(db, member.groupId);
    const draft = registrationDraft(registro, direcao, settings, catalogs.categories);
    registration = {
      ...draft,
      direction: direcao,
      name: `${draft.description} — ${upperCaseName(associate.name)}`.slice(0, 200),
    };
  }
  const title = receive
    ? "Receber dívida"
    : registration
      ? registration.direction === "saida"
        ? "Registrar renovação"
        : "Receber pagamento"
      : "Novo lançamento";
  const rememberList = !line && !receive && !registration;
  const backHref = line
    ? safeReconciliationHref(voltar)
    : receive
      ? DEBTS_HREF
      : registration
        ? registrationBackHref(voltar)
        : listHref(voltar);
  const fromLine: StatementLinePrefill | undefined = line
    ? {
        id: line.id,
        date: line.line_date,
        name: suggestedEntryName(line),
        totalCents: Number(line.amount_cents),
        accountId: line.account_id,
        paymentMethodId: guessPaymentMethod({ ...line, trnType: line.trn_type }, catalogs.paymentMethods) ?? "",
      }
    : undefined;

  return (
    <div className="shell">
      <AppHeader member={member} current="/financeiro/lancamentos/novo" />
      <PageBody>
        <PageHeader
          title={title}
          crumbs={
            line
              ? [
                  { label: "Extrato", href: "/financeiro/extrato/conciliar" },
                  { label: "Conciliar", href: backHref },
                  { label: "Novo lançamento" },
                ]
              : receive
                ? [
                    { label: "Mensalidades", href: "/financeiro/mensalidades" },
                    { label: "Devedores", href: DEBTS_HREF },
                    { label: "Receber dívida" },
                  ]
                : [
                    rememberList
                      ? { label: "Lançamentos", render: <LastListLink scope="lancamentos">Lançamentos</LastListLink> }
                      : {
                          label: registration ? (backHref === "/" ? "Início" : "Inscrição") : "Lançamentos",
                          href: backHref,
                        },
                    { label: title },
                  ]
          }
          description={
            receive ? (
              <>
                {upperCaseName(receive.associateName)}:{" "}
                <span className="num">{money(receive.lines.reduce((sum, l) => sum + l.openCents, 0) / 100)}</span> em
                aberto ({receive.lines.length} {receive.lines.length === 1 ? "dívida" : "dívidas"}). Recebeu menos?
                Diminua o valor dos rateios (ou remova algum) e o total; cada rateio abate a dívida ligada a ele.
                Confira a forma de pagamento e a conta.
              </>
            ) : line ? (
              <>
                A partir do extrato: <strong>{line.description}</strong> em{" "}
                <span className="num">{dateBR(line.line_date)}</span>,{" "}
                <span className="num">{money(Number(line.amount_cents) / 100)}</span>. Valor e conta vêm da linha;
                distribua o valor entre as rubricas. Ao salvar, o lançamento já fica conciliado.
              </>
            ) : registration ? (
              <>
                Confira o valor e a rubrica do registro. Informe a conta e a forma de pagamento.
                {(registration.amountCents === null || !registration.categoryId) &&
                  " Preencha os campos em branco. Os padrões ficam em Configurações › Mensalidades."}
              </>
            ) : (
              "Informe o nome do lançamento, a conta e a forma de pagamento e distribua o valor total entre as rubricas, cada uma com sua descrição."
            )
          }
        />
        {line && line.status !== "aberta" ? (
          <SectionCard className="p-5">
            <p className="m-0">
              Esta linha do extrato já foi {line.status === "conciliada" ? "conciliada" : "ignorada"}.{" "}
              <Link href={backHref} className="font-semibold underline">
                Voltar à conciliação
              </Link>
            </p>
          </SectionCard>
        ) : (
          <SectionCard className="p-5">
            <EntryForm
              canOwe={canReceiveDebts(member)}
              entry={null}
              catalogs={catalogs}
              canEdit
              backHref={backHref}
              rememberScope={rememberList ? "lancamentos" : undefined}
              fromLine={fromLine}
              receive={receive}
              registration={registration}
              key={registration && `${registration.associateId}:${registration.direction}`}
            />
          </SectionCard>
        )}
      </PageBody>
    </div>
  );
}
