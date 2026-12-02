import type { Db } from "@/lib/server/db";
import { count, one, rows, rpc, type Tx } from "@/lib/server/pg/db";
import type {
  DonationReceipt,
  PaymentKind,
  PendingDonation,
  ReceiptSignature,
  ReceiptWaiver,
} from "@/lib/finance/receipts";

// Recibos de doação (046): emissão e cancelamento pelas funções auditadas; a assinatura do presidente fica no banco
// (uma versão por troca), lida só para montar o PDF.

const RECEIPT_COLUMNS = (sql: Tx) => sql`
  id, year, number, entry_id as "entryId", donor_name as "donorName", donor_document as "donorDocument",
  amount_cents::int as "amountCents", received_on::text as "receivedOn", payment_kind as "paymentKind",
  payment_other as "paymentOther", entry_reference as "entryReference", to_json(issued_at) #>> '{}' as "issuedAt",
  to_json(canceled_at) #>> '{}' as "canceledAt", cancel_reason as "cancelReason"`;

export async function listForEntry(db: Db, entryId: string): Promise<DonationReceipt[]> {
  return rows<DonationReceipt>(
    db,
    (sql) => sql`select ${RECEIPT_COLUMNS(sql)} from public.donation_receipts where entry_id = ${entryId}
      order by year, number`,
  );
}

/** Recibos de um ano, do mais recente ao mais antigo. */
export async function listForYear(db: Db, groupId: string, year: number): Promise<DonationReceipt[]> {
  return rows<DonationReceipt>(
    db,
    (
      sql,
    ) => sql`select ${RECEIPT_COLUMNS(sql)} from public.donation_receipts where group_id = ${groupId} and year = ${year}
      order by number desc`,
  );
}

/** Anos com recibo (para o seletor), mais recente primeiro. */
export async function years(db: Db, groupId: string): Promise<number[]> {
  const list = await rows<{ year: number }>(
    db,
    (sql) => sql`select distinct year from public.donation_receipts where group_id = ${groupId} order by year desc`,
  );
  return list.map((row) => row.year);
}

export async function currentSignature(db: Db, groupId: string): Promise<ReceiptSignature | null> {
  return one<ReceiptSignature>(
    db,
    (
      sql,
    ) => sql`select id, president_name as "presidentName", president_cpf as "presidentCpf", to_json(created_at) #>> '{}' as "createdAt"
      from public.donation_signatures where group_id = ${groupId} order by created_at desc, id desc limit 1`,
  );
}

/** Nova versão da assinatura; sem `png`, mantém a imagem atual. */
export async function setSignature(
  db: Db,
  groupId: string,
  input: { presidentName: string; presidentCpf: string; png: Uint8Array | null },
): Promise<void> {
  await rpc(db, "donation_signature_set", {
    p_group_id: groupId,
    p_president_name: input.presidentName,
    p_president_cpf: input.presidentCpf,
    p_png: input.png && Buffer.from(input.png),
  });
}

export type IssueInput = {
  entryId: string;
  donorName: string;
  /** CPF ou CNPJ, só dígitos. */
  donorDocument: string;
  amountCents: number;
  receivedOn: string;
  paymentKind: PaymentKind;
  paymentOther: string | null;
};

export async function issue(db: Db, input: IssueInput): Promise<string> {
  return rpc(db, "donation_receipt_issue", {
    p_entry_id: input.entryId,
    p_donor_name: input.donorName,
    p_donor_document: input.donorDocument,
    p_amount_cents: input.amountCents,
    p_received_on: input.receivedOn,
    p_payment_kind: input.paymentKind,
    p_payment_other: input.paymentOther,
  });
}

/** Dispensa de recibo do lançamento (doação de empresa), ou nulo. */
export async function waiverForEntry(db: Db, entryId: string): Promise<ReceiptWaiver | null> {
  return one<ReceiptWaiver>(
    db,
    (
      sql,
    ) => sql`select donor_name as "donorName", donor_cnpj as "donorCnpj", to_json(created_at) #>> '{}' as "createdAt"
      from public.donation_receipt_waivers where entry_id = ${entryId}`,
  );
}

/** Dispensa o recibo: a doação veio de uma empresa (CNPJ só com dígitos). */
export async function waive(db: Db, entryId: string, input: { donorName: string; donorCnpj: string }): Promise<void> {
  await rpc(db, "donation_waiver_set", {
    p_entry_id: entryId,
    p_donor_name: input.donorName,
    p_donor_cnpj: input.donorCnpj,
  });
}

export async function removeWaiver(db: Db, entryId: string): Promise<void> {
  await rpc(db, "donation_waiver_remove", { p_entry_id: entryId });
}

/** Doações (rateio em rubrica de doação) sem recibo válido nem dispensa, das mais antigas às mais novas. */
export async function pending(db: Db, groupId: string): Promise<PendingDonation[]> {
  return rows<PendingDonation>(
    db,
    (sql) => sql`select entry_id as "entryId", entry_date::text as date, name, donation_cents::int as "donationCents",
        receipted_cents::int as "receiptedCents"
      from public.donation_pending_rows where group_id = ${groupId} order by entry_date, name`,
  );
}

/** O lançamento, se for doação ainda sem recibo nem dispensa. */
export async function pendingForEntry(db: Db, entryId: string): Promise<PendingDonation | null> {
  return one<PendingDonation>(
    db,
    (sql) => sql`select entry_id as "entryId", entry_date::text as date, name, donation_cents::int as "donationCents",
        receipted_cents::int as "receiptedCents"
      from public.donation_pending_rows where entry_id = ${entryId}`,
  );
}

/** Quantas doações de meses já fechados (antes de `monthStart`) estão sem recibo. */
export async function pendingBefore(db: Db, groupId: string, monthStart: string): Promise<number> {
  return count(
    db,
    (sql) => sql`select count(*) from public.donation_pending_rows
      where group_id = ${groupId} and entry_date < ${monthStart}`,
  );
}

export async function cancel(db: Db, receiptId: string, reason: string): Promise<void> {
  await rpc(db, "donation_receipt_cancel", { p_receipt_id: receiptId, p_reason: reason });
}

/** Tudo o que o PDF precisa: o recibo, a versão da assinatura usada na emissão e a imagem. */
export async function forPdf(
  db: Db,
  receiptId: string,
): Promise<{ receipt: DonationReceipt; presidentName: string; presidentCpf: string; signature: Buffer } | null> {
  const row = await one<
    DonationReceipt & { signature_id: string; presidentName: string; presidentCpf: string; png: Buffer }
  >(
    db,
    (sql) => sql`select r.*, s.president_name as "presidentName", s.president_cpf as "presidentCpf", s.png
      from (select ${RECEIPT_COLUMNS(sql)}, signature_id from public.donation_receipts where id = ${receiptId}) r
      join public.donation_signatures s on s.id = r.signature_id`,
  );
  if (!row) return null;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- só para tirar do recibo
  const { signature_id, presidentName, presidentCpf, png, ...receipt } = row;
  return { receipt, presidentName, presidentCpf, signature: png };
}

/** Imagem (PNG) da versão atual da assinatura. */
export async function signatureImage(db: Db, groupId: string): Promise<Buffer | null> {
  const row = await one<{ png: Buffer }>(
    db,
    (sql) => sql`select png from public.donation_signatures where group_id = ${groupId}
      order by created_at desc, id desc limit 1`,
  );
  return row?.png ?? null;
}
