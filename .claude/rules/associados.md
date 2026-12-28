---
paths:
  - "apps/gestao/app/*/associados/**"
  - "apps/gestao/app/*/rapido/associado/**"
  - "apps/gestao/app/*/financeiro/mensalidades/**"
  - "apps/gestao/components/associates/**"
  - "apps/gestao/lib/associates/**"
  - "apps/gestao/lib/server/associates/**"
  - "apps/gestao/lib/finance/fees*"
  - "apps/gestao/lib/server/finance/fees.ts"
  - "apps/gestao/scripts/associates/**"
  - "apps/gestao/scripts/scout-life/**"
  - "apps/gestao/docs/associados/**"
  - "apps/gestao/docs/mensalidades.md"
  - "apps/gestao/db/tests/associates*"
  - "apps/gestao/db/tests/control_*"
  - "apps/gestao/db/tests/sections*"
  - "apps/gestao/e2e/associates*"
  - "apps/gestao/e2e/fees.e2e.ts"
---

# gestao › associados

Model and decisions: `apps/gestao/docs/associados/modelo.md`. Owns the people registry (`associates`, the same table the Financeiro reads). Contacts, documents and health data stay in Paxtu: the app keeps only names, dates, links and where each piece of data is.

- **Access** (`lib/associates/access.ts`, SQL `has_permission`): groups, users, sections and patrols are open to every member. `associados:ver-lista` gives rows, not records: `associate_rows`/`associate_profile_rows` run as owner, filter rows by permission and blank birth, promise, notes and review without `ver-fichas` (entry, exit and transition also show with `frequencia:ver`). `review_status` null = no record (`hasRecord`); a new sensitive column must be masked there. The table `associates` is readable only with `ver-fichas` or for the own section: read the views unless the screen needs the record.
- `associados:ver-minha-secao` = list and records of the youth where the person is an active `escotista`, through the adult linked to their access (`memberships.associate_id`, `my_section_associate_ids`), read-only; attendance and control need their own permission. Without any of it, a chefe still sees on Início birthdays, promises, transitions and stars of those youth (security-definer `associates_section_*_rows`).
- **`active` is derived** from `associate_movements` by trigger; every exit marks accesses "a remover".
- **Filhote** is behind `FILHOTES_ENABLED`: use `SCOUT_BRANCHES` in lists and validation (drops it while off), `ALL_SCOUT_BRANCHES` only for DB values.
- **Registration** `provisorio | definitivo`. Provisório lasts 30 days from the entry, stored as the control item "Validade do registro" (triggers `registration_provisional_controls`, `registration_renew`). Never derive it from `created_at`, which a reimport changes. States in `provisionalState` (`lib/associates/alerts.ts`); provisional youth are left out of the control matrix.
- **Functions** are for adults only; `escotista` requires a section and counts in its headcount. An adult with an active function cannot leave the Adulto branch.
- **Passagem** (`associates_move`): youth only, next branch only, recorded. Correcting branch/section/patrol is on the edit form (audit only, no history).
- **Relatives**: listed in `guardianOrder` (legal guardians, mãe/pai, outro). One who is not an associate appears once in lists, under the home youth (`relativeHomes`); one who is an active associate is controlled as the adult.
- **Responsável financeiro**: exactly one per youth with relatives (unique index + triggers; unmarking passes it on).
- **Fees**: same rules in SQL `fee_month_cents` and TS `siblingPrices` / `chargedMonths` (`lib/finance/fees.ts`): change both.
  - Siblings = active, non-exempt youth with the same financial relative, oldest first; an individual price beats the discount.
  - Adults are exempt unless in `fee_adult_payers`. A provisório owes nothing; months before `definitive_on` are not charged, nor that month when it came after the due date.
- **Transition** (`transition_started_on`) is cleared by trigger on branch change or exit; rules in `TRANSITIONS`, period in `transitionWindow`.
- **Deleting a section** (`section_delete`): with links it requires an active target of the same branch, which receives everything; on conflict the target's mark wins. New tables that point to a section must be handled there and in `section_delete_preview`.
- **List `/associados`**: one flat table, never grouped by structure; pure `listRows`/`sortListRows` (`lib/associates/list.ts`); search covers name, nickname, branch, section, patrol and function (`rowSearchText`).
- **Controle de dados**: one matrix person × item; Jovens and Adultos are views with different columns, not a filter; collapsed directorates go in `ocultar=` (also used by Início and PDFs), and pendências count only the open ones.
- **Control items**: one per Doc 22 column, ordered by dragging (`control_item_place`), per audience. Statuses follow the audience: removing an audience deletes its statuses (except `a_remover`), adding one writes the initial status. A status belongs to an associate **or** a relative.
- **Vida escoteira** (counting is pure TS in `lib/associates/scout-life.ts`): starts at the promise, gaps pause it; star N = promise + N years shifted by gaps; star branch = most days in that activity year, January/February excluded. Delivering star N settles the earlier ones. Only the open period follows the cadastro (`life_follow_*`); past ones are manual.
- **Deletion with quarantine** (60 days): refused with `entry_splits`, `debts` or a linked access. RLS hides the person and their child rows, so queries need no filter, but every new child table's SELECT policy must exclude quarantined associates. `associates_purge_due()` runs daily by pg_cron in Azure, locally `npm run db:purge`.
