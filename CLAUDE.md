# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Codebase Overview

Monorepo of Grupo Escoteiro Albert Schweitzer: a public static site and an internal management app (Financeiro + Inventário + Associados + Ações) on PostgreSQL (Azure in production), sharing a UI package.

**Stack**: Astro 7 + Tailwind v4 (site); Next.js 16 App Router + Server Actions, PostgreSQL 17 via the `postgres` driver (RLS, audited SQL functions), Google login (OIDC) with own sessions, Azure Blob Storage, shadcn/ui on Base UI (internal app); Vitest, pgTAP, Playwright.
**Structure**: `apps/institucional`, `apps/gestao` (`app/` routes, `components/`, `lib/{finance,inventory,associates,tasks,server}`, `db/`), `packages/ui`.

For detailed architecture (route table, data layer, database setup, data flows, gotchas), see [docs/CODEBASE_MAP.md](docs/CODEBASE_MAP.md).

## Monorepo

npm workspaces (`apps/*`, `packages/*`) with a single root `package-lock.json`. Always run `npm install` from the root, never inside an app.

- `apps/institucional` (`@geas/institucional`) — public static site, Astro 7 + Tailwind CSS v4, `escoteirosalbert.com.br`.
- `apps/gestao` (`@geas/gestao`) — internal app "Gestão", Next.js (App Router, Server Actions) + PostgreSQL, with one module per route prefix: Financeiro (`/financeiro/...`), Inventário (`/inventario/...`), Associados (`/associados/...`) and Ações (`/acoes/...`). Needs a Node server; cannot be deployed as static files. Consolidation plan and phases: `docs/consolidacao-gestao.md`.
- `packages/ui` (`@geas/ui`) — shared UI of the internal app, consumed as TS source (no build step).

## Commands (from root)

```bash
npm run dev                 # gestao + site in one terminal (concurrently); gestao needs infra:start
npm run dev:institucional   # Astro dev server at localhost:4321
npm run dev:gestao          # Next dev server at localhost:3000
npm run dev:ui              # @geas/ui showcase (tokens and components) at localhost:4330
npm run build               # build all apps
npm run lint                # lint all apps
npm test                    # vitest (gestao)
npm run test:db             # pgTAP + SQL scripts (pg_prove inside the local db container)
npm run test:e2e            # Playwright, desktop Chromium, own next dev on :3210 (E2E_PORT=3000 reuses a running dev server)
npm run typecheck
npm run infra:reset         # recreate the LOCAL database (wipes data), initialize schema, bootstrap "Grupo Escoteiro Albert Schweitzer" with diretoria@escoteirosalbert.com.br as admin of every module (BOOTSTRAP_ADMIN_EMAIL / BOOTSTRAP_GROUP_NAME override)
npm run infra:start         # local Postgres + Azurite (Docker Compose, apps/gestao/db/compose.yaml), initializes only an empty database, rewrites the generated block of apps/gestao/.env.local (lines below it, e.g. GOOGLE_* secrets, are kept; template apps/gestao/.env.example, guide in README "Ambiente local e segredos")
npm run db:types --workspace=@geas/gestao   # regenerate lib/server/pg/schema.ts after a schema change
npm run db:init --workspace=@geas/gestao    # initialize an empty DATABASE_ADMIN_URL without resetting
npm run db:purge --workspace=@geas/gestao   # delete associates whose 60-day quarantine ended (Azure: scheduled job)
```

Per app: `npm run <script> --workspace=@geas/<app>`.

## Module rules (`.claude/rules/`)

Detailed rules live in one file per module and load by themselves when a file matching their `paths` is read. Before planning, answering about or changing a module without having opened its files (or when working only in `db/init/schema.sql`), read its rule first. New module rules go in that file, not here; this file keeps only what every task needs. Write rules there as invariants, prohibitions, counter-intuitive decisions and pointers to files; what the code shows (sizes, labels, component lists) and history stay out.

- `institucional.md`: Site público (Astro)
- `gestao-dados.md`: camada `lib/server`, sessão e login, erros do banco, schema e `db/changes`, RLS, testes SQL
- `gestao-inicio.md`: Início `/`, busca geral, layouts raiz, telas de status (404/500/sem acesso)
- `gestao-importacao.md`: `/importar`, contrato CSV, exportar tudo, conversores de planilha
- `gestao-ajuda.md`: `/ajuda`, POPs e guias em Markdown
- `gestao-rapido-offline.md`: `/rapido`, service worker, fila offline
- `gestao-historico.md`: Configurações › Histórico, `audit_events`
- `gestao-api-publica.md`: `/publico/*`, publicação no site (Transparência)
- `financeiro.md`: lançamentos, rubricas, extrato OFX, Devedores, venda da Lojinha, recibos, comprovantes
- `inventario.md`: materiais, lotes, peças, divisões, movimentações, Lojinha (estoque)
- `associados.md`: cadastro, registro, funções, familiares e responsável financeiro (mensalidades), seções, controle de dados, vida escoteira, exclusão
- `associados-assistentes.md`: desligamento e inscrição de jovens (POP 01)
- `associados-frequencia.md`: `/associados/frequencia`, `/presenca`
- `associados-formacao.md`: `/associados/formacao`, Doc 19
- `relatorios.md`: `ReportDocument`, worker de PDF, cores de pessoas, Docs 10/13/14/22
- `acoes.md`: ações, eventos, calendário, acompanhamento, `/espacos` (reserva de espaços; código `tasks`)
- `ui.md`: componentes, layout de tela, formulários, tabelas, teclado, tema, parâmetros de URL

## gestao

- **⚠ "Hoje" é sempre America/Sao_Paulo, no app e no banco (bug recorrente).** Servidores (CI, Azure) rodam em UTC: entre 21h e 0h de Brasília, o UTC já está no dia seguinte, e qualquer "hoje" calculado em UTC (`current_date`, `now()::date`, `new Date().toISOString().slice(0, 10)`, `new Date()` sem `timeZone`) diverge do app e quebra comparações de data (função que "ainda não começou", data "no futuro", aniversário "amanhã"). Garantias: `scripts/db.mjs init` faz `alter database … set timezone to 'America/Sao_Paulo'` (idempotente, roda também em banco já inicializado), `lib/server/pg/client.ts` manda `TimeZone` em toda conexão do app, `psql` dos e2e (`e2e/support/db.ts`) e `pg_prove` (`db.mjs test`) passam `PGOPTIONS=-c timezone=America/Sao_Paulo`. Regras: no TS, "hoje" vem de `todayISO()` (`lib/associates/model.ts`) ou `useToday()` no cliente, nunca de `toISOString()`; datas de `timestamptz` viram dia com `at time zone 'America/Sao_Paulo'`; uma conexão nova (script, job, ferramenta) também precisa do fuso. Teste que passa de dia e falha à noite = suspeite disto primeiro.
- Code per module: pure domain in `lib/finance/`, `lib/inventory/` and `lib/associates/`, components in `components/finance/`, `components/inventory/` and `components/associates/`; shared at the root (`lib/money.ts` (`parseMoneyToCents` reads `1.234,56`, `R$`; `allowNegative`), `lib/format.ts` (`money` takes reais, `formatCents` cents), `lib/auth.ts`, `lib/action.ts`, `components/shell/`).
- Roles (003, 031, `docs/plano-go-live.md` §1): the same five levels in every module, enum `module_role` in `memberships.finance_role` / `inventory_role` / `associates_role` / `tasks_role`, ordered `none` (Sem acesso: module hidden, RLS blocks reading) < `viewer` (Consulta) < `contributor` (Colaborador: day-to-day work, i.e. entries, associates (functions, moves, control statuses, relatives) and materials/movements, and whatever they write is set `para_revisar` by triggers) < `editor` (Editor: also reviews, settings, imports, reconciliation, fees) < `admin` (Administrador: also manages that module's users). Labels/help in `@geas/ui/lib/roles` (`MODULE_ROLES`, `MODULE_ROLE_LABELS`, `roleAtLeast`). No group admin: `/usuarios` is for anyone who administers some module (`is_any_module_admin`), who sets only the columns of the modules they administer (`admin_add_member`, `admin_set_module_role`, `admin_remove_member`; someone left `none` everywhere leaves the group); linking access ↔ associate is for the Associados admin. Ações, espaços and Financeiro already check permissions per person (`has_permission`, `member.can`; `docs/permissoes.md`), not levels. SQL checks of the others: `can_read_associates`/`can_write_associates`/`can_manage_associates`, `can_read_inventory`/`can_edit_inventory` (contributor)/`can_manage_inventory` (editor).
- The real spreadsheets (Docs 10, 13, 14, 19, 22) hold minors' personal data: never copy them, or names from them, into the repo or tests.
- Data access in one line (details in `gestao-dados.md`): only `lib/server/**` talks to the database; writes only through audited SQL functions; a schema change updates `db/init/schema.sql` and adds an idempotent `db/changes/` file.

## Commits and GitHub rules

Full rules in `CONTRIBUTING.md`. Conventional Commits in English, checked by commitlint (`commitlint.config.mjs`; scopes `gestao`, `financeiro`, `inventario`, `ui`, `institucional`, `db`, `e2e`, `deps`, or none) through the husky `commit-msg` hook and the `Commit messages` check. PRs are squash-only (PR title = commit on `main`). Rulesets on `main`: "main: integridade" (no deletion, no force-push, linear history, no bypass) and "main: PR e checks" (PR + required checks, admin bypass). Required check names are the job `name`s in `ci.yml` and `commits.yml`: renaming one means updating the ruleset.

## CI/CD

`.github/workflows/ci.yml` runs on push to `main` and on PRs: job `checks` (lint, typecheck incl. `astro check`, vitest, build) and job `db-e2e` (`npm run infra:start` = Docker Compose Postgres + Azurite, `npm run test:db`, Playwright). `.github/workflows/commits.yml` runs commitlint on PR titles and on commits pushed to `main`. No CD for the site: it is deployed by manual FTP to a host we don't own; don't add deploy steps or rely on host config files like `_redirects`.

Production: `apps/gestao` is live on Azure since 2026-12 at `app.escoteirosalbert.com.br` (App Service B3 Linux + PostgreSQL Flexible Server B1ms in a private VNet + Blob Storage), still with fictitious data; the switch to real data, starting from an empty database, is planned for 2027 (step 5 of `.azure/deployment-plan.md`). The only deploy path is `.github/workflows/deploy.yml` ("Deploy Gestão"): manual, on `main`, with green CI and approval in the GitHub environment `producao`. Never add automatic deploys (push/schedule), infrastructure (`azd provision`) or database changes to CI: a deploy never changes the schema, and `db/changes/` files are applied by hand with `scripts/maintenance.mjs` over the App Service SSH, with the admin credential pasted into the session and never stored. Infrastructure is `infra/*.bicep` + `azure.yaml`. Runbook: `apps/gestao/db/README.md`.
