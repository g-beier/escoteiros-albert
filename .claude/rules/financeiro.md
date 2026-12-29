---
paths:
  - "apps/gestao/app/*/financeiro/**"
  - "apps/gestao/app/*/rapido/lancamento/**"
  - "apps/gestao/components/finance/**"
  - "apps/gestao/lib/finance/**"
  - "apps/gestao/lib/server/finance/**"
  - "apps/gestao/lib/money*"
  - "apps/gestao/lib/features.ts"
  - "apps/gestao/scripts/finance/**"
  - "apps/gestao/docs/*.md"
  - "apps/gestao/db/tests/finance_*"
  - "apps/gestao/db/tests/debts*"
  - "apps/gestao/db/tests/*receipts*"
  - "apps/gestao/db/tests/entries.sql"
  - "apps/gestao/db/tests/entry_attachments.sql"
  - "apps/gestao/db/tests/fees.sql"
  - "apps/gestao/db/tests/categories.sql"
  - "apps/gestao/db/tests/reconciliation.sql"
  - "apps/gestao/db/tests/account*"
  - "apps/gestao/db/tests/revenue_*"
  - "apps/gestao/e2e/debts.e2e.ts"
  - "apps/gestao/e2e/entries.e2e.ts"
  - "apps/gestao/e2e/fees.e2e.ts"
  - "apps/gestao/e2e/categories.e2e.ts"
  - "apps/gestao/e2e/lojinha.e2e.ts"
  - "apps/gestao/e2e/receipts.e2e.ts"
  - "apps/gestao/e2e/realizado.e2e.ts"
  - "apps/gestao/e2e/exports.e2e.ts"
---

# gestao › financeiro

Glossary and model: `apps/gestao/docs/modelo.md`; fees: `docs/mensalidades.md`; accounting: `docs/contabilidade.md`. Paths under `lib/` below are in `lib/finance/`.

- **Access** is by permission only (`financeiro:*`, `extrato:conciliar`, `recibos:*`, `mensalidades:*`, `dividas:*`, `site:publicar-contas`; `docs/permissoes.md`), never by level: which sections, tabs and combined rules a person gets is in `access.ts`, mirrored in SQL (`can_open_finance`, `can_create_debts`, `can_import_finance`, `can_read_audit`).
- **People in Finance**: names come from `finance_associate_rows` (name, branch, section, active), never from `associates`, which a treasurer may not read. Who owes, and whose fee row it is, needs `dividas:ver-nomes` (`debt_rows` and `fee_year_data` hide it; the `fee_*` tables are closed without it, and ids of people and payments come scrambled), also to write an entry that pays or creates a debt (`entry_touches_debts`). Statement CPF only through `entry_statement_lines`, which masks it. Without `mensalidades:ver`, `fee_year_data` returns shuffled ids and no names, good only for counting.
- **Money** is integer cents. Writes only through audited SQL functions; lists read `ledger_entry_rows` / `entry_split_rows`.
- **Model**: `ledger_entries` = entry (`name` = "Nome do lançamento", brief as in the bank statement; detail goes in the split description; exports/CSV keep the word "histórico"), `entry_splits` = per-category split, `statement_lines` = OFX lines (`external_id` = FITID) linked by `reconciliation_links`.
- **Rubricas**: `categories.code` is derived by `renumber_categories`: never write or hard-code it (except roots `1`/`2`); reference by id. The screen is a client draft (`category-draft.ts`) saved in one `save_category_tree`. `transfer` ("Simples transferência"): at most one per root, direct child, always first, coded `.0`. `sells_items` and `donation` are inherited by children, income only. `ledger_code` mask is mirrored in `ledger-code.ts`.
- **Routes**: module / menu item / tab (`/financeiro/lancamentos/movimentacoes`); query string only for filters and display. Movimentações and Detalhamento share `lancamentos/entries-screen.tsx`. `rubrica` filter: `id` = subtree, `-id` = excluded (`encodeCategorySelection`).
- **Way back to a list** is remembered per tab in `sessionStorage` (`RememberList`, `LastListLink`; `components/shell/last-list.tsx`), never in the URL. A new list filter must be added to the accepted keys of its validator (`listHref`, `materialsBackHref`, `associatesListHref`, `tasksListHref`). `?voltar=` exists only on `/financeiro/lancamentos/novo` opened from Conciliar or the enrollment wizard.
- **Columns** (`entry-columns.ts`, `components/finance/entries/columns.tsx`): hidden ids per view in a cookie; text widths come from the container width (`useTableWidth`), never from the table, or widths feed back; `useVisibleColumns` stays memoized for the virtualized rows; filters on hidden columns still apply.
- **Bulk actions**: `financeiro:editar-em-lote` only, max 500, splits updated in place so fee links survive. Deletion in bulk returns what failed and records the reasons in the audit (`removeMany`). Deliberately not bulk: date, value, name. Fee-linked splits only move to fee categories; associate change is refused for fee-linked and debt-paying splits.
- **Group/ungroup** (`merge_ledger_entries`, `split_ledger_entry_splits`): split ids are kept; refused for reconciled entries, and splitting also for debt-paying ones. Afterwards the client list refetches page 0 (`reloadList`).
- **Review**: whoever has `financeiro:lancar` sends a reviewed entry back with a required reason (`flag_ledger_entries_for_review`, `review_note`); reviewing clears the note, which stays in the audit. Without `financeiro:revisar-lancamentos` one deletes only entries never reviewed nor flagged.
- **Debts (Devedores)**: one receivable account per associate; each `debts` row is a line in an income rubrica (`origin` manual | lancamento | venda | mensalidade), paid **only** by splits linked to it (`entry_splits.debt_id`: same rubrica and associate, never above what is open); partial payments are free; the agreement belongs to the account.
  - Debt lines inside an entry (`p_splits` `kind: "divida"`) are outside the cash total and live and die with the entry (`origin_entry_id`).
  - A fee marked "Não pago" creates its line; once paid by linked splits the month becomes Pago, and goes back if the payment goes. Fee lines are not deleted or re-valued in Devedores.
  - `delete_debt` refuses lines with payments and returns sold items.
- **Lojinha (sale)**: a split in a rubrica that sells carries items, each a **lot** (`finance_sale_lots`). Items balance **per rubrica**, with no associate matching: items = cash splits + debt lines of that rubrica (`saleBalance`, `sales.ts`). `sync_sales` writes off exactly that lot (reason `venda`) or returns the difference; deleting an entry with draws only through `delete_ledger_entry`. Sold on credit: stock is written off at once.
- **Entry form, splits**: with two or more rows (splits + debt lines) only the selected one is mounted on the right; the browser cannot validate the others, so the list says what is missing in each and `submit`/`showError` open the row with the problem. Anything that adds a row must select it when it still needs filling in. The actions that add rows (`SplitListAction`) sit at the foot of the list, each with a line saying when to use it, never as loose buttons in the header. The rubrica field shows the name first (never the path first: it cut the name). No `@container` inside this form: within a `<fieldset>` Chromium drops the layout of the content when a value changes on its own.
- **Statement import** is OFX only. The generic CSV reader (`lib/csv-reader.ts`) serves only `/importar`; do not bring back CSV statements. Export columns: `export/columns.ts`.
- **Receipts** (`donation_receipts`, `kind` doacao | pagamento; `receipts.ts`):
  - Numbered per group, kind and year (`003/2027`), never reused; wrong ones are canceled with a reason. An entry with a valid receipt cannot be deleted or merged.
  - Donor CPF/CNPJ is stored on purpose (exception to "documents stay in Paxtu"): the receipt must be reissued identical. For the same reason each change of the president's signature is a new `donation_signatures` row.
  - Doação only from income; pagamento only from expense, signed by hand, and appends its line to the entry notes. Amount never exceeds the entry total.
  - Every donation needs a receipt, except a company's (`donation_receipt_waivers`); receipt and waiver exclude each other. Pending ones: `donation_pending_rows`.
  - Receipts keep `entry_id` after the entry is gone (no foreign key, on purpose); the entry URL then shows "Lançamento excluído" from the audit.
- **Attachments** are off by a build-time toggle (`ATTACHMENTS_ENABLED`, `lib/features.ts`): keep tables, container and code. SAS URLs are issued only after `can_*_attachment_object`; size and type are read from the blob by the server.
