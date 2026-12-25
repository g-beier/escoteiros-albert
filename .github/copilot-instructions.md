# Copilot instructions

## Repository shape

This is an npm-workspaces monorepo. Install dependencies from the repository root; do not run `npm install` inside an app.

- `apps/institucional` is the public Astro 7 static site.
- `apps/gestao` is the internal Next.js 16 App Router app. Its modules are Financeiro, Inventário, Associados, and Ações.
- `packages/ui` (`@geas/ui`) is the shared UI package, consumed as TypeScript source without a build step.

For route maps, data flows, and module-specific behavior, consult `docs/CODEBASE_MAP.md` and the relevant `apps/gestao/docs/` documents. `CLAUDE.md` contains the general project conventions and `.claude/rules/*.md` the detailed ones per module: read the rule of the module you change. Follow any closer-scoped `AGENTS.md`; in particular, before changing Next.js code, read the matching guides in `apps/gestao/node_modules/next/dist/docs/` because this installed Next version has breaking changes.

## Commands

Run commands from the repository root unless noted:

| Purpose | Command | Notes |
| --- | --- | --- |
| Start both apps | `npm run dev` | Gestão also needs `npm run infra:start`. |
| Start one app | `npm run dev:gestao` or `npm run dev:institucional` | |
| Lint | `npm run lint` | Runs each workspace's linter. |
| Type-check | `npm run typecheck` | Includes Next type generation and Astro checks. |
| Unit tests | `npm test` | Vitest tests live in `apps/gestao/lib/`. |
| One unit test | `npm run test --workspace=@geas/gestao -- lib/money.test.ts` | Replace with a test path relative to `apps/gestao`. |
| Database tests | `npm run infra:start && npm run test:db` | Runs pgTAP/SQL tests against local Postgres. |
| One database test | `docker compose -f apps/gestao/db/compose.yaml exec -T -w /tests -e PGOPTIONS='-c search_path=public,extensions' db pg_prove -U postgres -d geas /tests/<file>.test.sql` | Start the local infrastructure first. |
| E2E tests | `npm run infra:start && npm run test:e2e` | Playwright starts its own `next dev` on port 3210 and uses test login. |
| One E2E spec | `npm run test:e2e --workspace=@geas/gestao -- e2e/<spec>.e2e.ts --project=chromium` | Add `--grep '<test title>'` to select a case. Requires local infrastructure. |
| Build | `npm run build` | Builds every app; no database needed. |

`npm run infra:reset` recreates and wipes the **local** database; use only when that reset is intended. See `README.md` for local setup, environment variables, and secrets.

## Architecture and data flow

The public Astro site and the internal Next.js app are separate applications; the latter shares visual components and tokens through `@geas/ui`. Gestão has separate route groups/layouts for modules; crossing modules is a full page load.

In Gestão, keep domain rules pure in `apps/gestao/lib/{finance,inventory,associates,tasks}` and UI in the corresponding `components/` areas. Routes load data through use cases in `lib/server/<module>/`; pages and Server Actions must not build database queries themselves. Server Actions parse and validate input, run the appropriate member/role guard, call a server use case, and handle revalidation/redirects. Use `runAction` for the established action-result/error pattern.

`lib/server/` is the only application data-access layer. Reads use bound SQL through `lib/server/pg/db.ts` in the authenticated member context; writes go through audited SQL functions via `rpc()`. PostgreSQL RLS and those functions enforce group and role boundaries. Do not bypass this path or use owner-level database access in app code. `lib/server/session.ts` owns membership/session interpretation; authentication flows belong in `lib/server/auth.ts`.

The checked-in database definition is `apps/gestao/db/init/schema.sql`. For schema changes, update it, regenerate `lib/server/pg/schema.ts` with `npm run db:types --workspace=@geas/gestao`, and run the relevant SQL tests. Keep pure rules and input/output types outside `lib/server/`; client components should not import runtime values from `lib/server/`.

## Repository-specific conventions

- Use `@geas/ui` for shared primitives, shell, theme, and tables; do not create app-local copies of shared UI. In Gestão, use `Link` from `@geas/ui/components/link`, not `next/link`. Follow existing Base UI patterns rather than Radix APIs.
- Follow the installed `apps/gestao/AGENTS.md` guidance for Next.js. The generated guidance in that file is maintained by Next; do not remove or rewrite its generated block.
- Use `ActionForm` for forms with typed fields; plain `<form action>` is reserved for hidden-field submissions. Use existing confirmation and action-toast components instead of browser dialogs or custom result handling.
- Money is stored and passed through domain/data layers as integer cents. Use the shared `MoneyInput` for currency fields and the existing money helpers for parsing and formatting.
- Database reads and UI filters should follow established URL/query and data-layer patterns. A Server Action that calls `revalidatePath` does not need a client `router.refresh()`.
- CSV import contracts are centralized in `apps/gestao/lib/import/contract.ts`; keep readers, templates, exports, docs, and validation aligned with that source.
- Keep real group data out of source, tests, and examples. In particular, the source spreadsheets contain minors' personal data; use fictitious test fixtures only.
- The site reads transparency data in the browser from Gestão's public API (`/publico/*`), which only returns what an administrator published. Never add names, entries or descriptions to it.

## Pull requests and checks

Commit messages and PR titles use Conventional Commits in English; allowed scopes and PR checks are documented in `CONTRIBUTING.md`. CI runs lint, typecheck, unit tests, build, SQL tests, and E2E tests. Run the targeted checks for the changed area; schema changes need SQL tests, and changed user flows should run their relevant E2E coverage when feasible.
