import type { RegistrationSettings } from "@/lib/finance/registration";
import type { Db } from "@/lib/server/db";
import { one } from "@/lib/server/pg/db";

export async function fetchRegistrationSettings(db: Db, groupId: string): Promise<RegistrationSettings> {
  return (
    (await one<RegistrationSettings>(
      db,
      (sql) => sql`select amount_cents as "amountCents", expense_category_id as "expenseCategoryId",
        income_category_id as "incomeCategoryId"
      from public.registration_settings where group_id = ${groupId}`,
    )) ?? { amountCents: null, expenseCategoryId: null, incomeCategoryId: null }
  );
}
