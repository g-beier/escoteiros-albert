---
paths:
  - "apps/gestao/lib/server/**"
  - "apps/gestao/lib/action.ts"
  - "apps/gestao/lib/auth.ts"
  - "apps/gestao/lib/db-errors*"
  - "apps/gestao/db/**"
  - "apps/gestao/scripts/**"
  - "apps/gestao/proxy.ts"
  - "apps/gestao/app/**/actions.ts"
  - "apps/gestao/app/**/route.ts"
  - "apps/gestao/app/*/auth/**"
  - "apps/gestao/app/*/login/**"
  - "apps/gestao/app/*/usuarios/**"
  - "apps/gestao/e2e/**"
---

# gestao › dados, sessão e banco

Infrastructure, roles and Azure runbook: `apps/gestao/db/README.md`.

## Data layer

- Only `lib/server/**` imports `postgres` and `@azure/*`; only `lib/server/pg/**` builds the connection (ESLint). Screens and actions call use-case functions in `lib/server/<module>/*.ts` with `member.db`; never build queries in pages. Client components import types and constants from `lib/<module>`, never values from `lib/server`.
- Data modules take typed input, return domain types, throw `DataError` and don't import `next/*`. Validation (`InputError`), `revalidatePath` and `redirect` stay in the action; `runAction(guard, work)` turns errors into `ActionResult`.
- Reads: SQL with bound parameters through `rows`/`one`/`count`/`run` (short transaction as role `authenticated`, so RLS and `auth.uid()` apply). Writes: audited SQL functions through `rpc()`, checked against the generated `lib/server/pg/schema.ts` (`npm run db:types` after a schema change).
- No key bypasses RLS; `ownerDb()` only in scripts.

## Session and login

- `lib/server/session.ts` is the only file that reads `memberships`. `Member` has `finance`/`inventory`/`associates`/`tasks` as `ModulePermissions` (`canRead`, `canWrite` contributor+, `canReview` editor+, `canAdmin`). Every page, action and route starts with a guard: `pageMember`, `requireModule`, `permissionOrError("escopo:acao")` in converted scopes; in the others `<module>WriterOrError`, `<module>EditorOrError`, `<module>ReaderOrError`…
- **Permissions per person** (`docs/permissoes.md`, being introduced in stages): catalog in `lib/permissions.ts`, mirrored in table `permissions` (a test compares; change both). Check with `member.can("escopo:acao")` in TS and `has_permission(group, 'escopo:acao')` in SQL. Until the roles go away, a role change applies only the difference between the two levels (`membership_permissions_sync`), so per-person adjustments (`admin_set_permissions`, screen `/usuarios/<id>`) survive. Only `ADJUSTABLE_PERMISSIONS` (mirrored in `adjustable_permissions()`) can be adjusted: add a code there when its scope stops using levels. Converted scopes (Ações, espaços, presença, Financeiro with extrato/recibos/mensalidades/dívidas, Controle de dados, exportar/importar) check only permissions: never add a level check to them (`member.tasks` and `member.finance` survive just for the role label and `/usuarios`).
- Google OIDC only for e-mails registered in `/usuarios`. The cookie holds a random token and the database only its sha-256. `proxy.ts` only checks that the cookie exists and renews it: never queries. `/auth/e2e` works only with `E2E_LOGIN=1` on `next dev`.

## Error messages

- SQL never carries user-facing text: `raise exception 'chave'`, or `raise exception '%', public.err('chave', jsonb_build_array(a, b))`. The text lives in `lib/db-errors.json` (`{1}`, `{2}`); a new key goes in both (a test checks). pgTAP asserts keys, not text. Error text stored as data is a key too.

## Schema

- `db/init/` = `roles.sql` + `schema.sql` (the complete current schema); no migration system. A change edits `schema.sql` **and** adds `db/changes/AAAA-MM-DD-N-assunto.sql`: idempotent, own begin/commit, applied in name order (local `psql -f`; Azure `node scripts/maintenance.mjs apply <file>` over SSH, by the user). `db:init` works only on an empty database.
- Numbers in parentheses in old notes and comments (049, 065…) are historical feature tags, not files.
- SQL tests in `db/tests/*.sql` run in a rolled-back transaction; pgTAP lives in schema `extensions`, only in local/CI.

## Tests must pass on any day

- "Today" is São Paulo's: `today()`/`currentYear()` (`e2e/support/dates.ts`) or `current_date` in `psql()`; ESLint refuses `new Date()` in e2e.
- A fixed date is fine only when nothing compares it with today: validities expire, and lists open on the current year (`?de=tudo`, `?ano=` in the test URL). Otherwise derive it from `current_date`.
- Dates derived from today must hold at the end of December, in January (cards and grids that read one year), on the 29th–31st and on Feb 29. A test that moves something to another date must not land on the date it already has.

## RLS performance

- Policies compare `group_id = ANY ((SELECT public.my_group_ids('read_<módulo>'))::uuid[])`, never `can_read_*(group_id)` per row (security definer costs ~25 µs per call; the subselect runs once per query). The same in functions: wrap an expensive constant call in `(select …)`.
- Functions in a view's `FROM` need a realistic `ROWS`. An SQL function with `SET search_path` is never inlined: simple ones used in views (`entry_bank_moment`, `inventory_search_normalize`) go without it on purpose. Per-row aggregates become `LEFT JOIN LATERAL` or a `*_rows()` function.
