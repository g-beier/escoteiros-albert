import { encodeCategorySelection } from "@/lib/finance/categories";
import type { Db } from "@/lib/server/db";
import { rows, run } from "@/lib/server/pg/db";

export type RevenueInvoiceTotal = {
  scopeId: string;
  invoiceGroupId: string | null;
  categoryId: string | null;
  label: string;
  month: string;
  cashCents: number;
  issuedCents: number;
  pendingCents: number;
  categoryTokens: string[];
};

export async function invoiceTotals(db: Db, groupId: string, year: number): Promise<RevenueInvoiceTotal[]> {
  const [totals, categories, members] = await Promise.all([
    rows<Omit<RevenueInvoiceTotal, "categoryTokens">>(
      db,
      (sql) => sql`
      select coalesce(g.id, c.id) as "scopeId", g.id as "invoiceGroupId", c.id as "categoryId",
        coalesce(g.name, concat_ws(' ', c.code, c.name)) as label,
        t.reference_month::text as month, t.cash_cents::float8 as "cashCents",
        t.issued_cents::float8 as "issuedCents", t.pending_cents::float8 as "pendingCents"
      from public.revenue_invoice_group_totals t
      left join public.categories c on c.id = t.category_id
      left join public.revenue_invoice_groups g on g.id = t.invoice_group_id
      where t.group_id = ${groupId} and t.reference_month >= ${`${year}-01-01`}::date
        and t.reference_month < ${`${year + 1}-01-01`}::date
      order by t.reference_month desc, g.name nulls last, c.code, c.name`,
    ),
    rows<{ id: string; parent_id: string | null }>(
      db,
      (sql) => sql`
      select id, parent_id from public.categories where group_id = ${groupId}`,
    ),
    rows<{ groupId: string; ids: string[] }>(
      db,
      (sql) => sql`
      select m.invoice_group_id as "groupId", array_agg(m.category_id) as ids
      from public.revenue_invoice_group_categories m join public.revenue_invoice_groups g on g.id = m.invoice_group_id
      join public.revenue_invoice_eligible_categories c on c.id = m.category_id
      where g.group_id = ${groupId} group by m.invoice_group_id`,
    ),
  ]);
  const byGroup = new Map(members.map(({ groupId: id, ids }) => [id, ids]));
  const tokens = new Map<string, string[]>();
  return totals.map((total) => {
    if (!tokens.has(total.scopeId)) {
      const ids = total.categoryId ? [total.categoryId] : (byGroup.get(total.scopeId) ?? []);
      tokens.set(total.scopeId, encodeCategorySelection(ids, categories));
    }
    return { ...total, categoryTokens: tokens.get(total.scopeId) ?? [] };
  });
}

export async function invoiceYears(db: Db, groupId: string): Promise<number[]> {
  const result = await rows<{ year: number }>(
    db,
    (sql) => sql`
    select distinct extract(year from reference_month)::int as year
    from public.revenue_invoice_group_totals where group_id = ${groupId}`,
  );
  return result.map((row) => row.year);
}

export async function registerInvoice(
  db: Db,
  groupId: string,
  input: {
    invoiceGroupId: string | null;
    categoryId: string | null;
    month: string;
    number: string;
    issuedOn: string;
    amountCents: number;
  },
) {
  await run(
    db,
    (sql) => sql`
    select public.revenue_invoice_register_for_scope(${groupId}::uuid, ${input.invoiceGroupId}::uuid, ${input.categoryId}::uuid,
      ${input.month}::date, ${input.number}, ${input.issuedOn}::date, ${input.amountCents}::bigint)`,
  );
}

export function invoicesForYear(db: Db, groupId: string, year: number) {
  return rows<{
    id: string;
    label: string;
    month: string;
    number: string;
    issuedOn: string;
    amountCents: number;
  }>(
    db,
    (sql) => sql`
    select i.id, coalesce(g.name, concat_ws(' ', c.code, c.name)) as label, i.reference_month::text as month,
      i.number, i.issued_on::text as "issuedOn", i.amount_cents::float8 as "amountCents"
    from public.revenue_invoices i
    left join public.categories c on c.id = i.category_id
    left join public.revenue_invoice_groups g on g.id = i.invoice_group_id
    where i.group_id = ${groupId} and i.reference_month >= ${`${year}-01-01`}::date
      and i.reference_month < ${`${year + 1}-01-01`}::date
    order by i.issued_on desc, i.created_at desc`,
  );
}

export type InvoiceGroup = { id: string; name: string; categoryIds: string[] };
export type InvoiceCategory = { id: string; name: string; active: boolean };

export async function invoiceGroupSettings(db: Db, groupId: string) {
  const [groups, categories] = await Promise.all([
    rows<InvoiceGroup>(
      db,
      (sql) => sql`
      select g.id, g.name, array(
        select m.category_id from public.revenue_invoice_group_categories m
        where m.invoice_group_id = g.id order by m.category_id
      ) as "categoryIds"
      from public.revenue_invoice_groups g where g.group_id = ${groupId} order by lower(g.name), g.id`,
    ),
    rows<InvoiceCategory>(
      db,
      (sql) => sql`
      select id, concat_ws(' ', code, name) as name, active
      from public.revenue_invoice_eligible_categories where group_id = ${groupId} order by code, name`,
    ),
  ]);
  return { groups, categories };
}

export async function saveInvoiceGroup(
  db: Db,
  groupId: string,
  input: {
    id: string | null;
    name: string;
    categories: string[];
  },
) {
  await run(
    db,
    (sql) => sql`
    select public.revenue_invoice_group_save(${groupId}::uuid, ${input.id}::uuid,
      ${input.name}, ${input.categories}::uuid[])`,
  );
}
