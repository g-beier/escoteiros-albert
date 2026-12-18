import type { RegistrationSettings } from "@/lib/finance/registration";
import type { Db } from "@/lib/server/db";
import { one, rows } from "@/lib/server/pg/db";

export async function fetchRegistrationSettings(db: Db, groupId: string): Promise<RegistrationSettings> {
  return (
    (await one<RegistrationSettings>(
      db,
      (sql) => sql`select amount_cents as "amountCents", provisional_amount_cents as "provisionalAmountCents",
        expense_category_id as "expenseCategoryId",
        income_category_id as "incomeCategoryId"
      from public.registration_settings where group_id = ${groupId}`,
    )) ?? { amountCents: null, provisionalAmountCents: null, expenseCategoryId: null, incomeCategoryId: null }
  );
}

/** Formas de pagamento ativas (pagamento do registro anotado na inscrição). */
export async function activePaymentMethods(db: Db, groupId: string): Promise<{ id: string; name: string }[]> {
  return rows<{ id: string; name: string }>(
    db,
    (sql) => sql`select id, name from public.payment_methods where group_id = ${groupId} and active order by name`,
  );
}
