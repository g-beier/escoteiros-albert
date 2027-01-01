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

- `lib/server/session.ts` is the only file that reads `memberships`. `Member.can("escopo:acao")` is the only access check. Every page, action and route starts with a guard: `pageMember`, `requireModule`, `permissionOrError("escopo:acao")`…
- **Permissions per person** (`docs/permissoes.md`): catalog in `lib/permissions.ts`, mirrored in table `permissions` (a test compares; change both). Check with `member.can("escopo:acao")` in TS and `has_permission(group, 'escopo:acao')` in SQL; no roles or levels. Every list goes through `checked_permissions` (known codes, with the required ones) or the same check in `admin_set_permissions`. Nobody removes themselves nor drops their own `usuarios:gerenciar`, so a group always keeps someone who can adjust.
- **Presets** (`permission_presets`, `/usuarios/modelos`) belong to the group: they only fill a list. Never link a person to a preset. `seed_permission_presets` runs once per group; a new permission does not enter existing presets by itself, so its change file decides who and which presets get it.
- In SQL tests, people are assembled with `tests.join`/`tests.level` (`db/tests/_levels.psql`): the levels there are only shortcuts for lists. In e2e, `joinGroup(email, [permissions])`.
- A session dies after `SESSION_DAYS` unused or `SESSION_MAX_DAYS` in total; "Encerrar sessões" (`/usuarios/[id]`) ends all of a person's.
- Never log request headers, cookies or full URLs, nor turn on `AppServiceHTTPLogs`: it stores the whole session cookie.
- `/login?erro=` carries a code of `lib/login-errors.ts`, never text.
- `proxy.ts` rate-limits in production (`lib/rate-limit.ts`, in memory: valid while there is one instance). Limits per IP stay generous: everyone at the group's headquarters shares one. A new route that generates a file goes in `HEAVY`.
- A route that hands out group data as CSV/XLSX/ZIP calls `recordExport` before answering (`data.exported` in `audit_events`).
- Google OIDC only for e-mails registered in `/usuarios`. The cookie holds a random token and the database only its sha-256. `proxy.ts` only checks that the cookie exists and renews it: never queries. `/auth/e2e` works only with `E2E_LOGIN=1` on `next dev`.

## Error messages

- SQL never carries user-facing text: `raise exception 'chave'`, or `raise exception '%', public.err('chave', jsonb_build_array(a, b))`. The text lives in `lib/db-errors.json` (`{1}`, `{2}`); a new key goes in both (a test checks). pgTAP asserts keys, not text. Error text stored as data is a key too.
- What Postgres itself writes (English, table and constraint names) goes to the log; `dbErrorText` answers with a general sentence by SQLSTATE. Text saved or nested in another message goes through `savedErrorText`.
- Only `InputError` and `DataError` carry text for people, so a `DataError` never names a function, a variable or a setting. Anything else: `actionError(error)` in actions, `errorText(error)` in reads, never `error.message` (`lib/error-leaks.test.ts`). `runAction` catches unexpected errors too, so the form keeps what was typed.
- zod without a message of its own answers in English: read issues with `firstIssue`/`zodFailure`/`zodInputError`, never `issues[0].message`.

## Schema

- `db/init/` = `roles.sql` + `schema.sql` (the complete current schema); no migration system. A change edits `schema.sql` **and** adds `db/changes/AAAA-MM-DD-N-assunto.sql`: idempotent, own begin/commit, applied in name order (local `psql -f`; Azure `node scripts/maintenance.mjs apply <file>` over SSH, by the user). `db:init` works only on an empty database.
- Numbers in parentheses in old notes and comments (049, 065…) are historical feature tags, not files.
- SQL tests in `db/tests/*.sql` run in a rolled-back transaction; pgTAP lives in schema `extensions`, only in local/CI.

## Fuso horário das conexões

- Garantias: `scripts/db.mjs init` faz `alter database … set timezone to 'America/Sao_Paulo'` (idempotente, roda também em banco já inicializado), `lib/server/pg/client.ts` manda `TimeZone` em toda conexão do app, `psql` dos e2e (`e2e/support/db.ts`) e `pg_prove` (`db.mjs test`) passam `PGOPTIONS=-c timezone=America/Sao_Paulo`.

## Tests must pass on any day

- "Today" is São Paulo's: `today()`/`currentYear()` (`e2e/support/dates.ts`) or `current_date` in `psql()`; ESLint refuses `new Date()` in e2e.
- A fixed date is fine only when nothing compares it with today: validities expire, and lists open on the current year (`?de=tudo`, `?ano=` in the test URL). Otherwise derive it from `current_date`.
- Dates derived from today must hold at the end of December, in January (cards and grids that read one year), on the 29th–31st and on Feb 29. A test that moves something to another date must not land on the date it already has.

## Tests must pass on a slow machine

- The CI is slower than any local run: a race passes here and fails there. To reproduce one, slow the page with CDP `Emulation.setCPUThrottlingRate`.
- A page that scrolls by itself on opening moves the target between aim and click, and the click lands on a neighbour without any error. The Calendário opens only through `openCalendar()` (`e2e/support/calendar.ts`; ESLint refuses the direct `goto`).
- After an optimistic save (forecast, attendance, bookings) the screen changes before the database: read it with `expect.poll(() => psql(…))`. A plain `expect(psql(…))` only after a message the server's answer brings.

## RLS performance

- Policies compare `group_id = ANY ((SELECT public.my_group_ids('read_<módulo>'))::uuid[])`, never `can_read_*(group_id)` per row (security definer costs ~25 µs per call; the subselect runs once per query). The same in functions: wrap an expensive constant call in `(select …)`.
- Functions in a view's `FROM` need a realistic `ROWS`. An SQL function with `SET search_path` is never inlined: simple ones used in views (`entry_bank_moment`, `inventory_search_normalize`) go without it on purpose. Per-row aggregates become `LEFT JOIN LATERAL` or a `*_rows()` function.
