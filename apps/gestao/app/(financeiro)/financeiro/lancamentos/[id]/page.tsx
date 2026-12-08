import { Link } from "@geas/ui/components/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppHeader } from "@/components/finance/app-header";
import { PageBody, PageHeader } from "@/components/finance/nav/page-header";
import { EntryForm } from "@/components/finance/entries/entry-form";
import { listHref } from "@/lib/finance/entries";
import * as attachmentsData from "@/lib/server/finance/attachments";
import {
  fetchEntry,
  history as entryHistory,
  linkedStatementLines,
  type LinkedLine,
} from "@/lib/server/finance/entries";
import { dateBR, money } from "@/lib/format";
import { loadEntryContext } from "../context";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@geas/ui/components/table";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { EntryAttachments } from "@/components/finance/entries/entry-attachments";
import { FlagReviewButton, ReviewEntryNotice } from "@/components/finance/entries/review-entry";
import { ATTACHMENTS_ENABLED } from "@/lib/features";
import { EntryReceipts } from "@/components/finance/receipts/receipts";
import { receiptDefaults, receiptKindOf } from "@/lib/finance/receipts";
import * as receiptsData from "@/lib/server/finance/receipts";
import { deletedEntry, describeHistory, type HistoryItem, type HistoryNames } from "@/lib/finance/entry-history";
import { DeletedEntryDetails } from "@/components/finance/entries/deleted-entry";
import { ReceiptsTable } from "@/components/finance/receipts/receipts";
import type { Catalogs } from "@/components/finance/entries/entry-form";

/** Linhas do extrato (OFX) vinculadas: o "fato" do banco por trás deste lançamento. */
function StatementLines({ lines }: { lines: LinkedLine[] }) {
  const unique = [...new Map(lines.map((line) => [line.statement_line_id, line])).values()];
  return (
    <SectionCard aria-labelledby="statement-lines-title">
      <SectionHeader
        title="Extrato"
        titleId="statement-lines-title"
        description="Movimentação do banco conciliada com este lançamento. Clique no ID OFX para ver todos os lançamentos desta movimentação."
      />
      <Table>
        <TableCaption className="sr-only">Linhas do extrato vinculadas</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Data</TableHead>
            <TableHead>Histórico do banco</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>ID OFX</TableHead>
            <TableHead className="text-right">Valor</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {unique.map((line) => (
            <TableRow key={line.statement_line_id}>
              <TableCell className="num">{dateBR(line.line_date)}</TableCell>
              <TableCell className="whitespace-normal">
                {line.line_counterparty ?? line.line_description}
                {line.line_counterparty && <div className="text-xs text-muted-foreground">{line.line_description}</div>}
              </TableCell>
              <TableCell>{[line.line_kind, line.line_trn_type].filter(Boolean).join(" · ") || "—"}</TableCell>
              <TableCell className="num text-xs">
                {line.line_external_id ? (
                  <Link
                    href={`/financeiro/lancamentos/movimentacoes?${new URLSearchParams({ de: "tudo", ofx: line.line_external_id })}`}
                    className="text-primary hover:underline"
                    title="Todos os lançamentos desta movimentação"
                  >
                    {line.line_external_id}
                  </Link>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell
                className={`px-3 py-1.5 text-right num font-semibold ${line.line_amount_cents < 0 ? "text-destructive" : ""}`}
              >
                {money(line.line_amount_cents / 100)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SectionCard>
  );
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

export const metadata = { title: "Lançamento · GEAS Financeiro" };

export default async function EntryDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ voltar?: string }>;
}) {
  const [{ id }, { voltar }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const { member, db, canEdit, catalogs } = await loadEntryContext();
  const [entry, statementLines, attachments, auditRows, receipts, signature, waiver, pendingDonation] =
    await Promise.all([
      fetchEntry(db, id),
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
    const backHref = listHref(voltar);
    return (
      <div className="shell">
        <AppHeader member={member} current={`/financeiro/lancamentos/${id}`} />
        <PageBody>
          <PageHeader
            title={title}
            crumbs={[{ label: "Lançamentos", href: backHref }, { label: title }]}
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
  const paymentMethodName = catalogs.paymentMethods.find((m) => m.id === entry.paymentMethodId)?.name ?? "";
  const backHref = listHref(voltar);
  const history = describeHistory(auditRows, historyNames(catalogs));
  const edited = entry.updatedAt.slice(0, 19) !== entry.createdAt.slice(0, 19);

  return (
    <div className="shell">
      <AppHeader member={member} current={`/financeiro/lancamentos/${id}`} />
      <PageBody>
        <PageHeader
          title={entry.name}
          crumbs={[{ label: "Lançamentos", href: backHref }, { label: entry.name }]}
          actions={!entry.toReview && member.finance.canWrite ? <FlagReviewButton entryId={id} /> : undefined}
          description={
            <>
              <span className="num">{dateBR(entry.date)}</span> ·{" "}
              <span
                className={
                  entry.totalCents < 0 ? "num font-semibold text-destructive" : "num font-semibold text-foreground"
                }
              >
                {money(entry.totalCents / 100)}
              </span>
              {" · "}
              {entry.splits.length} {entry.splits.length === 1 ? "rubrica" : "rubricas"}
              {" · "}criado em {dateTime.format(new Date(entry.createdAt))}
              {edited && <> · alterado em {dateTime.format(new Date(entry.updatedAt))}</>}
              {!canEdit && " · somente consulta"}
            </>
          }
        />
        {entry.toReview && (
          <ReviewEntryNotice entryId={id} note={entry.reviewNote} canEdit={member.finance.canReview} />
        )}
        {statementLines.length > 0 && <StatementLines lines={statementLines} />}
        <SectionCard id="corrigir-lancamento" className="p-5">
          {/* recibo de pagamento escreve na observação: a chave traz o formulário de volta ao que está gravado */}
          <EntryForm key={entry.updatedAt} entry={entry} catalogs={catalogs} canEdit={canEdit} backHref={backHref} />
        </SectionCard>
        <EntryReceipts
          entryId={id}
          kind={receiptKindOf(entry.totalCents)}
          receipts={receipts}
          canEdit={member.finance.canReview}
          defaults={receiptDefaults(entry, paymentMethodName, receipts)}
          signatureReady={signature !== null}
          canSetSignature={member.finance.canAdmin}
          waiver={waiver}
          pending={pendingDonation}
        />
        {ATTACHMENTS_ENABLED && <EntryAttachments entryId={id} attachments={attachments} canEdit={canEdit} />}
        <History items={history} />
      </PageBody>
    </div>
  );
}
