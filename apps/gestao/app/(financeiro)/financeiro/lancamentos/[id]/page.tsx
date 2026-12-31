import { getSession } from "@/lib/server/session";
import type { Metadata } from "next";
import { cache } from "react";
import { Link } from "@geas/ui/components/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { amountTone } from "@/components/finance/amount-tone";
import { AppHeader } from "@/components/finance/app-header";
import { PageBody, PageHeader } from "@/components/finance/nav/page-header";
import { EntryForm } from "@/components/finance/entries/entry-form";
import * as attachmentsData from "@/lib/server/finance/attachments";
import {
  fetchEntry,
  history as entryHistory,
  linkedStatementLines,
  type LinkedLine,
} from "@/lib/server/finance/entries";
import { dateBR, money, shortOfxId, timeBR } from "@/lib/format";
import { statementParty, trnTypeLabel } from "@/lib/finance/statement-party";
import { cn } from "@geas/ui/lib/utils";
import { IconChevronRight } from "@tabler/icons-react";
import { Fragment, type ReactNode } from "react";
import { loadEntryContext } from "../context";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { EntryAttachments } from "@/components/finance/entries/entry-attachments";
import { LastListLink } from "@/components/shell/last-list";
import { FlagReviewButton, ReviewEntryNotice } from "@/components/finance/entries/review-entry";
import { ATTACHMENTS_ENABLED } from "@/lib/features";
import { EntryReceipts, type ReceiptParty } from "@/components/finance/receipts/receipts";
import { receiptDefaults, receiptKindOf } from "@/lib/finance/receipts";
import * as receiptsData from "@/lib/server/finance/receipts";
import { deletedEntry, describeHistory, type HistoryItem, type HistoryNames } from "@/lib/finance/entry-history";
import { DeletedEntryDetails } from "@/components/finance/entries/deleted-entry";
import { ReceiptsTable } from "@/components/finance/receipts/receipts";
import type { Catalogs } from "@/components/finance/entries/entry-form";

/**
 * Linhas do extrato (OFX) vinculadas: o "fato" do banco por trás deste lançamento, recolhido numa linha discreta e,
 * aberto, em texto corrido. Nome e valor
 * primeiro; depois quando e como; depois quem (documento e conta). Só aparece o que o banco informou, e o histórico
 * inteiro fica na dica do nome. Os textos são selecionáveis para copiar.
 */
function StatementLines({ lines }: { lines: LinkedLine[] }) {
  const unique = [...new Map(lines.map((line) => [line.statement_line_id, line])).values()];
  const first = unique[0]!;
  const firstName =
    statementParty({ description: first.line_description, counterparty: first.line_counterparty }).name ??
    first.line_description;
  // recolhido por padrão: o lançamento é o assunto da página; o extrato é a prova, consultada quando precisa
  return (
    <details className="group overflow-clip surface">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm hover:bg-muted [&::-webkit-details-marker]:hidden">
        <IconChevronRight
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          aria-hidden
        />
        <span className="shrink-0 font-semibold">Extrato do banco</span>
        <span className="min-w-0 truncate text-muted-foreground">
          {unique.length > 1 ? `${unique.length} movimentações` : `${firstName} · ${dateBR(first.line_date)}`}
        </span>
      </summary>
      <ul className="m-0 list-none border-t p-0">
        {unique.map((line) => (
          <StatementLineItem key={line.statement_line_id} line={line} />
        ))}
      </ul>
    </details>
  );
}

/**
 * Itens separados por "·"; os vazios saem. A linha inteira é copiável (separadores e rótulos inclusos), senão o
 * navegador cola os pedaços selecionáveis sem nada entre eles.
 */
function Facts({ items }: { items: ReactNode[] }) {
  const shown = items.filter(Boolean);
  if (!shown.length) return null;
  return (
    <p data-copy className="m-0 text-xs text-muted-foreground">
      {shown.map((item, index) => (
        <Fragment key={index}>
          {index > 0 && " · "}
          {item}
        </Fragment>
      ))}
    </p>
  );
}

function StatementLineItem({ line }: { line: LinkedLine }) {
  const party = statementParty({ description: line.line_description, counterparty: line.line_counterparty });
  const kind = line.line_kind ?? trnTypeLabel(line.line_trn_type);
  return (
    <li className="grid gap-1 border-t px-4 py-3 first:border-t-0">
      <div className="flex items-baseline justify-between gap-4">
        <span data-copy className="min-w-0 font-medium break-words" title={line.line_description}>
          {party.name ?? line.line_description}
        </span>
        <span className={cn("shrink-0 num font-semibold", amountTone(line.line_amount_cents))}>
          {money(line.line_amount_cents / 100)}
        </span>
      </div>
      <Facts
        items={[
          <span key="data" className="num">
            {dateBR(line.line_date)}
            {line.line_time && ` às ${timeBR(line.line_time)}`}
          </span>,
          kind && <span key="tipo">{kind}</span>,
          line.line_external_id && (
            <Link
              key="ofx"
              href={`/financeiro/lancamentos/movimentacoes?${new URLSearchParams({ de: "tudo", ofx: line.line_external_id })}`}
              className="num whitespace-nowrap text-primary hover:underline"
              title={`ID OFX ${line.line_external_id}: todos os lançamentos desta movimentação`}
            >
              ID {shortOfxId(line.line_external_id)}
            </Link>
          ),
        ]}
      />
      <Facts
        items={[
          party.document && (
            <span key="doc">
              {party.document.kind === "cnpj" ? "CNPJ" : "CPF"}{" "}
              <span className="num whitespace-nowrap">{party.document.text}</span>
            </span>
          ),
          party.bank && <span key="banco">{party.bank}</span>,
          party.agency && (
            <span key="agencia" className="whitespace-nowrap">
              Agência {party.agency}
            </span>
          ),
          party.account && (
            <span key="conta" className="whitespace-nowrap">
              Conta {party.account}
            </span>
          ),
        ]}
      />
    </li>
  );
}

/**
 * Nome e CPF/CNPJ do extrato para preencher recibo e dispensa: a primeira linha vinculada que traz um documento
 * completo e válido; sem documento, só o nome quando houver uma linha só (com várias, não dá para saber qual).
 */
function receiptParty(lines: LinkedLine[]): ReceiptParty | undefined {
  const parties = lines.map((line) =>
    statementParty({ description: line.line_description, counterparty: line.line_counterparty }),
  );
  const withDocument = parties.find((party) => party.document?.usable);
  if (withDocument)
    return {
      name: withDocument.name,
      document: withDocument.document!.digits,
      documentKind: withDocument.document!.kind,
    };
  const names = new Set(parties.map((party) => party.name).filter(Boolean));
  return names.size === 1 ? { name: [...names][0] } : undefined;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function historyNames(catalogs: Catalogs): HistoryNames {
  const byId = (items: { id: string; name: string }[]) => new Map(items.map((item) => [item.id, item.name]));
  return {
    accounts: byId(catalogs.accounts),
    paymentMethods: byId(catalogs.paymentMethods),
    categories: new Map(
      catalogs.categories.map((category) => [
        category.id,
        category.code ? `${category.code} ${category.name}` : category.name,
      ]),
    ),
    associates: byId(catalogs.associates),
  };
}

/** Auditoria do lançamento e dos rateios: quem, quando e o que mudou (mais recente primeiro). */
function History({ items }: { items: HistoryItem[] }) {
  return (
    <SectionCard aria-labelledby="history-title">
      <SectionHeader
        title="Histórico de alterações"
        titleId="history-title"
        description="Quem mudou o quê neste lançamento, nos rateios e na conciliação."
      />
      {items.length === 0 ? (
        <p className="m-0 px-5 py-4 text-sm text-muted-foreground">Nenhuma alteração registrada.</p>
      ) : (
        <ol className="m-0 list-none divide-y p-0">
          {items.map((item) => (
            <li key={item.id} className="px-5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-sm font-semibold">{item.title}</span>
                <span className="text-xs text-muted-foreground">
                  <time dateTime={item.at} className="num">
                    {dateTime.format(new Date(item.at))}
                  </time>{" "}
                  · {item.actor}
                </span>
              </div>
              {item.changes.length > 0 && (
                <dl className="m-0 mt-1 grid grid-cols-[minmax(8rem,max-content)_1fr] gap-x-3 gap-y-0.5 text-xs">
                  {item.changes.map((change, index) => (
                    <div key={index} className="contents">
                      <dt className="text-muted-foreground">{change.label}</dt>
                      <dd className="m-0 break-words">
                        {change.before !== undefined && (
                          <span className={change.after !== undefined ? "text-muted-foreground line-through" : ""}>
                            {change.before}
                          </span>
                        )}
                        {change.before !== undefined && change.after !== undefined && (
                          <span aria-label="passou a ser"> → </span>
                        )}
                        {change.after !== undefined && <span>{change.after}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
      )}
    </SectionCard>
  );
}

/** Uma leitura por requisição, para o título e a página. */
const loadEntry = cache(fetchEntry);

/** Aba do navegador com o nome do registro: várias abertas ficam identificáveis. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const entry =
    member?.can("financeiro:ver-lancamentos") && z.uuid().safeParse(id).success ? await loadEntry(member.db, id) : null;
  return { title: entry?.name ?? "Lançamento" };
}

export default async function EntryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { member, db, canEdit, catalogs } = await loadEntryContext();
  const [entry, statementLines, attachments, auditRows, receipts, signature, waiver, pendingDonation] =
    await Promise.all([
      loadEntry(db, id),
      linkedStatementLines(db, id),
      ATTACHMENTS_ENABLED ? attachmentsData.listForEntry(db, id) : Promise.resolve([]),
      entryHistory(db, id),
      receiptsData.listForEntry(db, id),
      receiptsData.currentSignature(db, member.groupId),
      receiptsData.waiverForEntry(db, id),
      receiptsData.pendingForEntry(db, id),
    ]);
  if (!entry) {
    // excluído ou agrupado (063): o id ainda vale, por exemplo pelo QR code de um recibo cancelado
    const deleted = deletedEntry(auditRows);
    if (!deleted) notFound();
    const names = historyNames(catalogs);
    const title = deleted.snapshot.name ?? "Lançamento excluído";
    return (
      <div className="shell">
        <AppHeader member={member} current={`/financeiro/lancamentos/${id}`} />
        <PageBody>
          <PageHeader
            title={title}
            crumbs={[
              { label: "Lançamentos", render: <LastListLink scope="lancamentos">Lançamentos</LastListLink> },
              { label: title },
            ]}
            description={deleted.reason === "agrupado" ? "Lançamento agrupado em outro" : "Lançamento excluído"}
          />
          <DeletedEntryDetails deleted={deleted} names={names} />
          {receipts.length > 0 && (
            <SectionCard aria-labelledby="receipts-title">
              <SectionHeader
                title="Recibos"
                titleId="receipts-title"
                description="Recibos emitidos neste lançamento (cancelados antes da exclusão)."
              />
              <ReceiptsTable
                kind={receipts[0].kind}
                receipts={receipts}
                canEdit={false}
                caption="Recibos do lançamento excluído"
              />
            </SectionCard>
          )}
          <History items={describeHistory(auditRows, names)} />
        </PageBody>
      </div>
    );
  }
  // paga ou gera dívida: sem ver quem deve, a pessoa abre o lançamento, mas não o muda (o banco também recusa)
  const canOwe = member.can("dividas:ver-nomes");
  const owes = (entry.debtLines?.length ?? 0) > 0 || entry.splits.some((split) => split.debtId);
  const canChange = canEdit && (canOwe || !owes);
  const paymentMethodName = catalogs.paymentMethods.find((m) => m.id === entry.paymentMethodId)?.name ?? "";
  const history = describeHistory(auditRows, historyNames(catalogs));
  const edited = entry.updatedAt.slice(0, 19) !== entry.createdAt.slice(0, 19);

  return (
    <div className="shell">
      <AppHeader member={member} current={`/financeiro/lancamentos/${id}`} />
      <PageBody>
        <PageHeader
          title={entry.name}
          crumbs={[
            { label: "Lançamentos", render: <LastListLink scope="lancamentos">Lançamentos</LastListLink> },
            { label: entry.name },
          ]}
          actions={!entry.toReview && canEdit ? <FlagReviewButton entryId={id} /> : undefined}
          description={
            <>
              <span className="num">{dateBR(entry.date)}</span> ·{" "}
              <span className={cn("num font-semibold", amountTone(entry.totalCents))}>
                {money(entry.totalCents / 100)}
              </span>
              {" · "}
              {entry.splits.length} {entry.splits.length === 1 ? "rubrica" : "rubricas"}
              {" · "}criado em {dateTime.format(new Date(entry.createdAt))}
              {edited && <> · alterado em {dateTime.format(new Date(entry.updatedAt))}</>}
              {!canEdit && " · você pode ver, mas não alterar"}
              {canEdit && !canChange && " · ligado a dívida: só muda quem pode ver quem deve"}
            </>
          }
        />
        {entry.toReview && (
          <ReviewEntryNotice
            entryId={id}
            note={entry.reviewNote}
            canEdit={member.can("financeiro:revisar-lancamentos")}
          />
        )}
        {statementLines.length > 0 && <StatementLines lines={statementLines} />}
        <SectionCard id="corrigir-lancamento" className="p-5">
          {/* recibo de pagamento escreve na observação: a chave traz o formulário de volta ao que está gravado */}
          <EntryForm
            key={entry.updatedAt}
            entry={entry}
            catalogs={catalogs}
            canEdit={canChange}
            canOwe={canOwe}
            backHref="/financeiro/lancamentos/movimentacoes"
            rememberScope="lancamentos"
          />
        </SectionCard>
        {member.can("recibos:ver") && (
          <EntryReceipts
            entryId={id}
            kind={receiptKindOf(entry.totalCents)}
            receipts={receipts}
            canEdit={member.can("recibos:emitir")}
            defaults={receiptDefaults(entry, paymentMethodName, receipts)}
            signatureReady={signature !== null}
            canSetSignature={member.can("recibos:configurar")}
            waiver={waiver}
            pending={pendingDonation}
            party={receiptParty(statementLines)}
          />
        )}
        {ATTACHMENTS_ENABLED && (
          <EntryAttachments
            entryId={id}
            totalCents={entry.totalCents}
            splits={entry.splits.map(({ id, description, amountCents }) => ({ id, description, amountCents }))}
            attachments={attachments}
            canEdit={canEdit}
          />
        )}
        <History items={history} />
      </PageBody>
    </div>
  );
}
