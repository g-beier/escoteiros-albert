import type { Db } from "@/lib/server/db";
import { one, rows, run } from "@/lib/server/pg/db";

export type RegistrationReview = {
  id: string;
  entryId: string | null;
  beforeValidity: string | null;
  validity: string;
  beforeYear: number | null;
  year: number;
};

export function pendingRegistrationReview(db: Db, associateId: string) {
  return one<RegistrationReview>(
    db,
    (sql) => sql`
    select id, entry_id as "entryId", previous_validity->>'valid_until' as "beforeValidity",
      next_validity->>'valid_until' as validity, (previous_year->>'value_year')::int as "beforeYear",
      (next_year->>'value_year')::int as year
    from public.registration_renewal_reviews where associate_id = ${associateId} and decision is null`,
  );
}

export function pendingRegistrationReviews(db: Db, groupId: string) {
  return rows<{ associateId: string; name: string }>(
    db,
    (sql) => sql`
    select r.associate_id as "associateId", a.name
    from public.registration_renewal_reviews r join public.associates a on a.id = r.associate_id
    where r.group_id = ${groupId} and r.decision is null
      and (a.branch = 'adulto' or a.registration = 'definitivo')
    order by r.created_at, r.id`,
  );
}

export async function reviewRegistration(
  db: Db,
  input: {
    id: string;
    decision: string;
    validity: string | null;
    year: number | null;
    reason: string | null;
  },
) {
  await run(
    db,
    (sql) => sql`
    select public.registration_renewal_review(${input.id}::uuid, ${input.decision},
      ${input.validity}::date, ${input.year}::int, ${input.reason})`,
  );
}
