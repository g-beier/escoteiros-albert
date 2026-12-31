import { ATTACHMENT_KINDS, COMMON_ATTACHMENT, type AttachmentKind } from "@/lib/finance/attachments";
import { upperCaseName } from "@geas/ui/lib/text";
import { savedErrorText } from "@/lib/db-errors";
import { dateBR, money } from "@/lib/format";
import { receiptNumber } from "./receipts";

/** Linha devolvida por `ledger_entry_history` (023). */
export type AuditRow = {
  id: number;
  created_at: string;
  action: string;
  actor_email: string | null;
  details: Record<string, unknown> | null;
};

export type HistoryChange = { label: string; before?: string; after?: string };
export type HistoryItem = { id: number; at: string; actor: string; title: string; changes: HistoryChange[] };

/** Nomes para traduzir os ids gravados na auditoria. */
export type HistoryNames = {
  accounts: Map<string, string>;
  paymentMethods: Map<string, string>;
  categories: Map<string, string>;
  associates: Map<string, string>;
};

export type Split = {
  category_id?: string;
  amount_cents?: number;
  description?: string;
  associate_id?: string | null;
  document?: string | null;
  document_filed?: boolean;
};
export type Snapshot = {
  entry_date?: string;
  name?: string;
  account_id?: string;
  payment_method_id?: string;
  document?: string | null;
  document_filed?: boolean;
  total_cents?: number;
  notes?: string | null;
  splits?: Split[];
};

const UNLINK_REASONS: Record<string, string> = {
  desfeito: "desfeita manualmente",
  "lançamento alterado (valor ou conta)": "valor ou conta do lançamento alterados",
  "lançamento excluído": "lançamento excluído",
  "importação desfeita": "importação do extrato desfeita",
};

const name = (map: Map<string, string>, id: unknown) =>
  typeof id === "string" && id ? (map.get(id) ?? "(removido)") : "—";
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : "—");
const cents = (value: unknown) => (typeof value === "number" ? money(value / 100) : "—");
const date = (value: unknown) => (typeof value === "string" && value ? dateBR(value) : "—");
/** "003/2027" a partir do evento de recibo. */
const numberOf = (details: Record<string, unknown>) =>
  typeof details.number === "number"
    ? receiptNumber(details.number, Number(details.year))
    : `${details.number}/${details.year}`;
const filed = (value: unknown) => (value ? "Arquivado" : "Pendente");

function splitText(split: Split, names: HistoryNames) {
  const parts = [name(names.categories, split.category_id), cents(split.amount_cents)];
  if (split.description?.trim()) parts.push(split.description.trim());
  if (split.associate_id) {
    const person = names.associates.get(split.associate_id);
    parts.push(person ? upperCaseName(person) : "(removido)");
  }
  if (split.document) parts.push(split.document);
  if (split.document_filed) parts.push("Arquivado");
  return parts.join(" · ");
}

/** Rateios incluídos e removidos (comparação por conteúdo; reordenar não conta como mudança). */
function splitChanges(before: Split[], after: Split[], names: HistoryNames): HistoryChange[] {
  const key = (split: Split) =>
    JSON.stringify([
      split.category_id,
      split.amount_cents,
      split.description ?? "",
      split.associate_id ?? null,
      split.document ?? null,
      split.document_filed ?? false,
    ]);
  const remaining = new Map<string, number>();
  for (const split of after) remaining.set(key(split), (remaining.get(key(split)) ?? 0) + 1);
  const removed: Split[] = [];
  for (const split of before) {
    const count = remaining.get(key(split)) ?? 0;
    if (count > 0) remaining.set(key(split), count - 1);
    else removed.push(split);
  }
  const added: Split[] = [];
  for (const split of after) {
    const count = remaining.get(key(split)) ?? 0;
    if (count > 0) {
      added.push(split);
      remaining.set(key(split), count - 1);
    }
  }
  return [
    ...removed.map((split) => ({ label: "Rateio removido", before: splitText(split, names) })),
    ...added.map((split) => ({ label: "Rateio incluído", after: splitText(split, names) })),
  ];
}

const FIELDS: { key: keyof Snapshot; label: string; show: (value: unknown, names: HistoryNames) => string }[] = [
  { key: "entry_date", label: "Data", show: date },
  { key: "name", label: "Nome do lançamento", show: text },
  { key: "account_id", label: "Conta", show: (value, names) => name(names.accounts, value) },
  { key: "payment_method_id", label: "Forma de pagamento", show: (value, names) => name(names.paymentMethods, value) },
  { key: "document", label: "Documento", show: text },
  { key: "document_filed", label: "Documentos", show: filed },
  { key: "total_cents", label: "Total", show: cents },
  { key: "notes", label: "Observações", show: text },
];

/** Diferenças campo a campo entre dois retratos do lançamento (`ledger_entry_snapshot`). */
export function snapshotChanges(before: Snapshot, after: Snapshot, names: HistoryNames): HistoryChange[] {
  const changes: HistoryChange[] = [];
  for (const field of FIELDS) {
    const from = field.show(before[field.key], names);
    const to = field.show(after[field.key], names);
    if (from !== to) changes.push({ label: field.label, before: from, after: to });
  }
  return [...changes, ...splitChanges(before.splits ?? [], after.splits ?? [], names)];
}

/** Título e mudanças de um evento do lançamento (ou da conciliação), também usado no histórico do Financeiro. */
export function describeEntryEvent(row: AuditRow, names: HistoryNames): { title: string; changes: HistoryChange[] } {
  const details = (row.details ?? {}) as Record<string, unknown>;
  switch (row.action) {
    case "ledger_entry.created": {
      const changes: HistoryChange[] = [];
      for (const field of FIELDS) {
        if (field.key in details && field.key !== "splits")
          changes.push({ label: field.label, after: field.show(details[field.key], names) });
      }
      return { title: "Lançamento criado", changes };
    }
    case "ledger_entry.updated": {
      const changes = snapshotChanges((details.before ?? {}) as Snapshot, (details.after ?? {}) as Snapshot, names);
      const title =
        details.reason === "agrupado"
          ? "Lançamentos agrupados neste"
          : details.reason === "desagrupado"
            ? "Rateios desagrupados em lançamentos próprios"
            : details.reason === "em lote"
              ? "Lançamento alterado em lote"
              : details.reason === "conciliação"
                ? "Corrigido pelo extrato ao conciliar"
                : details.reason === "conciliação desfeita"
                  ? "Dados de antes da conciliação devolvidos"
                  : "Lançamento alterado";
      return { title: changes.length ? title : "Lançamento salvo sem alterações", changes };
    }
    case "ledger_entry.document_filed":
      return {
        title: `${details.filed ? "Documento arquivado" : "Documento marcado como pendente"}${details.reason === "em lote" ? " em lote" : ""}`,
        changes: [],
      };
    case "ledger_entry.split_document_changed":
      return {
        title: "Documento do rateio atualizado",
        changes: [
          { label: "Número do documento", before: text(details.before), after: text(details.after) },
          ...(details.before_filed !== details.filed
            ? [{ label: "Arquivo", before: filed(details.before_filed), after: filed(details.filed) }]
            : []),
        ],
      };
    case "ledger_entry.outside_statement":
      return {
        title: details.outside_statement ? "Marcado como fora do extrato" : "Desmarcado como fora do extrato",
        changes: [],
      };
    case "ledger_entry.account_changed": {
      const reason =
        details.reason === "conciliação" ? " na conciliação" : details.reason === "em lote" ? " em lote" : "";
      return {
        title: `Conta alterada${reason}`,
        changes: [
          { label: "Conta", before: name(names.accounts, details.from), after: name(names.accounts, details.to) },
        ],
      };
    }
    case "reconciliation.linked": {
      const lines = Array.isArray(details.statement_line_ids) ? details.statement_line_ids.length : 0;
      const entries = Array.isArray(details.ledger_entry_ids) ? details.ledger_entry_ids.length : 0;
      const changes: HistoryChange[] = [{ label: "Linhas do extrato", after: String(lines) }];
      if (entries > 1) changes.push({ label: "Lançamentos no mesmo vínculo", after: String(entries) });
      if (typeof details.amount_cents === "number")
        changes.push({ label: "Valor", after: cents(details.amount_cents) });
      return { title: "Conciliado com o extrato", changes };
    }
    case "reconciliation.unlinked": {
      const reason = typeof details.reason === "string" ? (UNLINK_REASONS[details.reason] ?? details.reason) : null;
      return { title: "Conciliação desfeita", changes: reason ? [{ label: "Motivo", after: reason }] : [] };
    }
    case "ledger_entry.attachment_added":
      return { title: "Anexo adicionado", changes: [{ label: "Arquivo", after: text(details.file_name) }] };
    case "ledger_entry.attachment_updated": {
      const side = (value: unknown) => {
        const item = (value ?? {}) as { kind?: string; split?: string | null };
        return {
          kind: ATTACHMENT_KINDS[item.kind as AttachmentKind] ?? item.kind ?? "—",
          split: item.split ?? COMMON_ATTACHMENT,
        };
      };
      const before = side(details.before);
      const after = side(details.after);
      const changes: HistoryChange[] = [{ label: "Arquivo", after: text(details.file_name) }];
      if (before.kind !== after.kind) changes.push({ label: "Tipo", before: before.kind, after: after.kind });
      if (before.split !== after.split) changes.push({ label: "Comprova", before: before.split, after: after.split });
      return { title: "Anexo alterado", changes };
    }
    case "ledger_entry.attachment_removed":
      return { title: "Anexo removido", changes: [{ label: "Arquivo", before: text(details.file_name) }] };
    case "ledger_entry.category_merged": {
      // rubrica excluída: os nomes vêm gravados no evento (a rubrica de origem não existe mais)
      const label = (value: unknown) => {
        const item = (value ?? {}) as { code?: string | null; name?: string };
        return [item.code, item.name].filter(Boolean).join(" ") || "—";
      };
      const from = Array.isArray(details.from) ? details.from.map(label).join(", ") : "—";
      return {
        title: "Rubrica excluída: rateios movidos",
        changes: [{ label: "Rubrica", before: from, after: label(details.to) }],
      };
    }
    case "ledger_entry.deleted":
      return { title: "Lançamento excluído", changes: [] };
    case "ledger_entry.delete_failed":
      return {
        title: "Tentativa de exclusão em lote falhou",
        changes: [
          ...(typeof details.error === "string" ? [{ label: "Motivo", after: savedErrorText(details.error) }] : []),
          ...(typeof details.note === "string"
            ? [
                {
                  label: details.field === "review_note" ? "Observação de revisão" : "Observações",
                  after: `+ ${details.note}`,
                },
              ]
            : []),
        ],
      };
    case "ledger_entry.merged":
      return { title: "Agrupado em outro lançamento (este deixou de existir)", changes: [] };
    case "ledger_entry.quick":
      return { title: "Registrado pelo registro rápido (para revisar)", changes: [] };
    case "ledger_entry.reviewed":
      return {
        title: "Marcado como revisado",
        changes: typeof details.note === "string" ? [{ label: "Motivo", before: details.note }] : [],
      };
    case "ledger_entry.flagged":
      return {
        title: details.bulk ? "Sinalizado para revisar (em lote)" : "Sinalizado para revisar",
        changes: [
          {
            label: "Motivo",
            ...(typeof details.previous_note === "string" && { before: details.previous_note }),
            after: text(details.reason),
          },
        ],
      };
    case "reconciliation.suggestion_rejected":
      return { title: "Sugestão de conciliação recusada", changes: [] };
    case "ledger_entry.receipt_issued": {
      const payment = details.kind === "pagamento";
      return {
        title: `Recibo de ${payment ? "pagamento" : "doação"} nº ${numberOf(details)} emitido`,
        changes: [
          // sem ver os recibos, o banco não manda o nome
          ...(details.donor_name
            ? [{ label: payment ? "Recebido por" : "Doador", after: upperCaseName(text(details.donor_name)) }]
            : []),
          ...(typeof details.amount_cents === "number" ? [{ label: "Valor", after: cents(details.amount_cents) }] : []),
          ...(typeof details.notes_line === "string"
            ? [{ label: "Observação", after: `+ ${details.notes_line}` }]
            : []),
        ],
      };
    }
    case "ledger_entry.receipt_canceled":
      return {
        title: `Recibo de ${details.kind === "pagamento" ? "pagamento" : "doação"} nº ${numberOf(details)} cancelado`,
        changes: [{ label: "Motivo", after: text(details.reason) }],
      };
    case "ledger_entry.receipt_waived":
      return {
        title: "Recibo de doação dispensado (doação de empresa)",
        changes: details.donor_name ? [{ label: "Empresa", after: upperCaseName(text(details.donor_name)) }] : [],
      };
    case "ledger_entry.receipt_waiver_removed":
      return {
        title: "Dispensa de recibo desfeita",
        changes: details.donor_name ? [{ label: "Empresa", before: upperCaseName(text(details.donor_name)) }] : [],
      };
    default:
      return { title: row.action, changes: [] };
  }
}

/** Eventos de auditoria do lançamento em texto para a página de detalhes (mais recentes primeiro). */
export function describeHistory(rows: AuditRow[], names: HistoryNames): HistoryItem[] {
  return rows.map((row) => ({
    id: row.id,
    at: row.created_at,
    actor: row.actor_email ?? "Sistema",
    ...describeEntryEvent(row, names),
  }));
}

/** Lançamento que não existe mais, como a auditoria o guardou no momento em que saiu (063). */
export type DeletedEntry = {
  /** `excluido` = apagado; `agrupado` = juntado em outro (`into`). */
  reason: "excluido" | "agrupado";
  at: string;
  actor: string;
  into: string | null;
  snapshot: Snapshot;
};

/** O evento mais recente de exclusão ou agrupamento do histórico, ou nulo (o lançamento existe ou nunca existiu). */
export function deletedEntry(rows: AuditRow[]): DeletedEntry | null {
  const row = rows.find((item) => item.action === "ledger_entry.deleted" || item.action === "ledger_entry.merged");
  if (!row) return null;
  const details = (row.details ?? {}) as Record<string, unknown>;
  const merged = row.action === "ledger_entry.merged";
  return {
    reason: merged ? "agrupado" : "excluido",
    at: row.created_at,
    actor: row.actor_email ?? "Sistema",
    into: merged && typeof details.into === "string" ? details.into : null,
    snapshot: ((merged ? details.snapshot : details.before) ?? {}) as Snapshot,
  };
}
