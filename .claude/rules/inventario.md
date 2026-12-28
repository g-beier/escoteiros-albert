---
paths:
  - "apps/gestao/app/*/inventario/**"
  - "apps/gestao/app/*/rapido/inventario/**"
  - "apps/gestao/components/inventory/**"
  - "apps/gestao/lib/inventory/**"
  - "apps/gestao/lib/server/inventory/**"
  - "apps/gestao/scripts/inventory/**"
  - "apps/gestao/docs/inventario/**"
  - "apps/gestao/content/ajuda/inventario/**"
  - "apps/gestao/db/tests/inventory*"
  - "apps/gestao/e2e/inventory*"
  - "apps/gestao/e2e/lojinha.e2e.ts"
---

# gestao › inventario

Model and vocabulary: `apps/gestao/docs/inventario/modelo.md`. Not built: loans/returns (BACKLOG).

- Reads and writes only through `lib/server/inventory/*`; writes are the audited `inventory_*` functions. Lists read `inventory_material_rows`, `inventory_stock_by_location`, `inventory_location_paths`.
- **Permissions** (`lib/inventory/access.ts`, `docs/permissoes.md`): never a level. `inventario:movimentar` (stock), `editar-materiais` (record, family, convert to units), `revisar-movimentacoes`, `configurar` (divisions, families, order, merge, variant order), `lojinha:definir-precos` (sale and price, independent of the others). Correcting or refusing a movement needs review **and** move.
- **Review**: movements by whoever lacks `inventario:revisar-movimentacoes`, and every movement from the quick screens (even a reviewer's), start `para_revisar`; reviewers review, also their own. Three answers (`lib/inventory/review.ts`, shared by Movimentações and the material history): accept, correct (`inventory_correct_movement`: applies only the difference over the current stock, never rewrites the original) and refuse (`inventory_undo_review`: the stock or record goes back). Both write new movements, need a reason and mark the original (`details.outcome`; the new ones carry `details.answers`). Lojinha sales are only changed through their Financeiro entry. The row action is "Recusar", never "Cancelar" (that closes dialogs).
- **Lot key** = material + division + condition + expiry + `variant` + for-sale mark and price. Adding, transferring or changing condition merges into the matching lot (`inventory_matching_lot`, weighted average value) instead of creating another.
- **Stock out is a write-off, not an adjustment**: "Consumir"/"Dar baixa" is the primary action; "Corrigir contagem…" is last, only for wrong records.
- **Lojinha**: what is for sale is the lot, set by whoever has `lojinha:definir-precos` (`inventory_set_lot_sale`; a partial quantity splits into its own lot). Sales are booked in the Financeiro and arrive as `baixa` reason `venda`: never offer `venda` in the inventory screens (`MANUAL_WRITE_OFF_LABELS`). Variant order and prices: `inventory_save_variants`, which changes only the rows the user touched (`lib/inventory/variants.ts`).
- **Materiais list** (`lib/inventory/material-list.ts`): filters and sort in the query, columns in a cookie. Search is unaccented and every word must match (`inventory_search_normalize`, mirrored in `lib/inventory/search.ts`).
  - Rows are plain `<tr>`/`<td>` styled once by data attributes in `MAT_BODY`; clicks, right-click and selection use delegated listeners that read the `<tr>` data (`StockEditor`, `bulk.tsx`). The name is a plain `<a>` (not `Link`) because the click opens the sheet. Not virtualized on purpose: browser Ctrl+F must work.
  - The material sheet (`MaterialSheet`) and the material page share `MaterialStock`. Right-click actions must also exist in the sheet (touch, keyboard).
- **Bulk** (`inventory_bulk`, one transaction): `transferir`/`condicao`/`baixa` act on every lot and unit of the material in that division; `familia`/`consumivel` change the material in all divisions.
- **Order is chosen by whoever configures, never alphabetical**: divisions by `sort_key` (`treeOrder`), materials per division by `inventory_material_positions` (`posicao` is the default sort; unplaced last, by name).
- **Merging materials** (`inventory_merge_materials`, `inventario:configurar`): same tracking only; everything of `drop` moves to `keep` as is (lots are not joined), `keep`'s record is unchanged, `drop` is deleted. Saving a name that already exists returns `duplicate` without saving. Always confirmed.
- **Division color** comes from the shared `FILL_COLORS`; null inherits from the nearest ancestor (`locationColor`).
- **Count sheet PDF**: content in `lib/inventory/report.ts`, on the shared `ReportDocument`.
- **CSV load** replaces the whole inventory, and only while every movement came from an import. Converter `npm run inventory:csv` (tree read from the spreadsheet formatting). The CSVs are group data: never commit them.
