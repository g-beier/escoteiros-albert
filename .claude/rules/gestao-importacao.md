---
paths:
  - "apps/gestao/app/*/importar/**"
  - "apps/gestao/lib/import/**"
  - "apps/gestao/lib/server/import.ts"
  - "apps/gestao/lib/csv-reader*"
  - "apps/gestao/components/shell/import-*"
  - "apps/gestao/docs/importacao*.md"
  - "apps/gestao/scripts/export-check.ts"
  - "apps/gestao/scripts/import-doc.ts"
  - "apps/gestao/scripts/*/*-para-csv.ts"
  - "apps/gestao/db/tests/import*"
  - "apps/gestao/e2e/import.e2e.ts"
---

# gestao › importação e exportação CSV

Contract: `apps/gestao/docs/importacao.md`. Its column tables are generated from `lib/import/contract.ts`, the single source for reading, templates and exports: after changing it run `npm run import:doc --workspace=@geas/gestao`.

- `/importar` serves every module; each file needs `dados:importar` plus the permissions of its module (Financeiro: `canImportFinance`; Inventário: `canImportInventory`; Associados: `canImportAssociates`; Ações: `IMPORT_TASKS`). Flow: `read.ts` → `plan*.ts` (preview) → the action reads and plans **again** on the server and sends only new/changed rows to `import_batch`, one transaction; errors carry file and line.
- Empty cell = no change. People match by `id`, else name + birth, else unique name. `lancamentos` only creates, never updates. Inventory files replace the whole inventory; `movimentacoes` and each kind of `vida-escoteira` replace per person.
- **Round trip**: exporting and reimporting gives everything "igual"; export → import into an empty database gives the same CSVs, ids included (`presetId`, GUC `geas.import_id.<table>`). `geas.importing` lets old data through newer rules. Export order never depends on `created_at` or on ids that are not preserved.
- **A new table** must be classified in `lib/import/coverage.ts` (`exportado | fora | pendente`) or `full-export.test.ts` fails. `npm run export:check` runs the round trip on the local database; use `--tabela`/`--detalhes` only when needed, since they print personal data.
- A file may need more than its module (`FileSpec.needs`, `canImportFile`/`canExportFile`): training, forecast, sold items. The SQL checks the same.
- `lojinha-vendas` never writes off stock (the exported balance is already without the sold items) and recreates a sold-out lot with balance 0; `formacao` and `formacao-necessidades` replace per person.
- Left out on purpose: users, OFX/reconciliation, receipts, attachments, review status, history.
- Spreadsheet converters: `associates:csv`, `attendance:csv`, `inventory:csv`, `finance:csv`, `tasks:csv` (checked with the same read + plan). Names are printed only with `--detalhes`. Input and output are personal/group data: never commit them.
