---
paths:
  - "apps/gestao/components/reports/**"
  - "apps/gestao/components/*/reports/**"
  - "apps/gestao/components/associates/reports-dialog.tsx"
  - "apps/gestao/components/finance/receipts/receipt-pdf.tsx"
  - "apps/gestao/app/**/relatorios/**"
  - "apps/gestao/lib/server/reports.ts"
  - "apps/gestao/lib/server/pdf-worker.tsx"
  - "apps/gestao/lib/server/*/reports.ts"
  - "apps/gestao/lib/associates/doc1*"
  - "apps/gestao/lib/associates/reports*"
  - "apps/gestao/lib/associates/control-re*"
  - "apps/gestao/scripts/build-pdf-worker.mjs"
  - "apps/gestao/e2e/associates-reports.e2e.ts"
---

# gestao › relatórios em PDF

Content per document: `apps/gestao/docs/associados/modelo.md` (Relatórios em PDF).

- Each report = pure content builder with tests (`lib/associates/doc*.ts`, `control-reports.ts`, `lib/inventory/report.ts`…) + data in `lib/server/` + PDF component on the shared `ReportDocument` and `components/reports/blocks.tsx`. Catalog in `lib/associates/reports.ts`.
- **Worker**: in production `renderReport` runs in a worker thread, one PDF at a time. A new PDF component must be registered in `components/reports/pdf-documents.ts` and take only plain data as props (no functions), else it renders on the main thread and stalls the server. Dev, tests and `PDF_WORKER=off` render inline.
- **Pagination**: react-pdf's new engine through the `layout` page template, which also draws the footer (absolute `fixed` elements do not repeat in it). `PDF_PAGINATION=classic` goes back; the classic engine's cost grows with the square of the pages.
- Node count drives the cost: `Cell` reuses style objects, paints no white background and puts no `Text` in empty cells.
- A block never splits across pages unless it is taller than one (`PAGE_BODY_HEIGHT`). Lists for handwriting keep blank rows.
- **One reports dialog**, the same list on every Associados screen; a screen only adds its `context` (query + note). Permission decides what is listed.
- **Person colors**: `personColor` (`lib/associates/reports.ts`) is the one rule for screens and PDFs; tones only in `@geas/ui/lib/fill-colors`, never a repeated hex. Relatives never get a color; users without Associados access see none on adults, except as first responsible of an action (`taskFill`, `acoes.md`).
- Doc 10 relatives: blue = also an active associate, `*` = not the legal guardian, "Ver X" = the relative's home youth, red = `para_revisar`.
- Font: Outfit from `apps/gestao/assets/fonts/outfit/`; receipts use Caladea.
- Never real names in examples, fixtures or tests.
