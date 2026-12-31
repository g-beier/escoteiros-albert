---
paths:
  - "packages/ui/**"
  - "apps/gestao/components/**/*.tsx"
  - "apps/gestao/app/**/*.tsx"
  - "apps/gestao/app/globals.css"
  - "apps/gestao/lib/theme-contrast.test.ts"
  - "apps/gestao/lib/ui-showcase.test.ts"
---

# Shared UI (`packages/ui`, `@geas/ui`) e telas

Build screens from `@geas/ui`: no hand-rolled CSS classes, no app-local copies of primitives. Live examples: `npm run dev:ui`. A new component needs a demo in `showcase/demos/` (or `WITHOUT_VISUAL` with the reason; a test checks), with fictitious names. The package has no database code; inside it import `@geas/ui/...`, never `@/`. shadcn is `base-mira` on **Base UI, not Radix**: `npx shadcn@latest add <name>` inside `packages/ui`.

## Screen layout

- One order everywhere: breadcrumbs › title with `SectionTabs` beside it › `actions` (period selector, outline secondaries, one primary last) › `notices` › description › `FilterBar` › content.
- Every header uses `PageHeader` inside `PageBody`; never a hand-made `<h1>` row nor a "Voltar" link. Every page except Início passes `crumbs`. The Financeiro has its own wrapper (`components/finance/nav/page-header.tsx`).
- **Filters** live in `FilterBar` (search first; `end` only for what rearranges, like "Agrupar por"), never in `SectionTabs` nor `notices`. Special views with a count are `AttentionLink` badges in the bar, one at a time, hidden at 0. Prefer one search that also matches the person's links over more selects. Groups of rows/columns are hidden on their own band, not with chips above. Never put "Novo" in the filter row.
- `SectionTabs` = views with different content, not cuts. A single-choice cut in the URL (Ano / 1º semestre) = `QueryChoice`.
- **Browser tab title**: every page exports `metadata.title` with its own name only; the module layout adds "· GEAS <módulo>" (`moduleTitle`). The page of one record (material, entry, task, associate, enrollment) uses its name (`generateMetadata`, sharing the page's read through `cache`), with the view after it: "Ana Silva: vida escoteira".
- Numbers above a screen: one `StatStrip`, never a card per number.
- **URL, cookie or state**: what changes _which data_ appears, or is worth sending as a link, lives in the query string (filters, search, period, sort, tabs); changing the year keeps the other filters. How each person likes to _see_ it and should last (group by, folded rows, hidden columns) is a cookie read by the server, through `lib/view-cookies.ts`, never person ids or names in it. Passing state stays in the component. A grouping in the URL (a link) wins over the cookie until the person picks another. Controle de dados' `ocultar` stays in the URL: it changes the count and the PDF. One-off notices (`?feito=`) render `ClearParams`.
- **Keys**: unique among siblings by construction. Different kinds in one array (`flatMap` with a band and its rows) take a prefix per kind, since the same id can be both; never a key from text, date or file line that the data allows to repeat. `vitest.setup.ts` fails any test that renders a repeated key.
- Empty lists: `EmptyState`, with a different title when filters hide everything. `art` (brand pieces) only when the empty list is the main content of the screen: `start` or, with filters, `filtered`; never in small cards, dialogs or secondary lists. Badges mark only what differs from the usual; the ordinary state is plain text or nothing.
- Settings cards: `SectionHeader` + `SectionCount` + create button. Wizards: `@geas/ui/components/wizard`.
- `AppHeader` controls must fit from 320px (`header-mobile.e2e.ts`). Anything opened from the header bar is a `HeaderPanel`.
- The Menu, the second header line and the screen search all read `apps/gestao/lib/navigation.ts`: a new area, tab or settings page goes there with its permission, never in a header component. Counts in the Menu come from `/menu/pendencias` when it opens, never from the page render.

## Components

- **Links**: always `@geas/ui/components/link` (no prefetch; ESLint blocks `next/link`). Images and icons are imported files, never `/images/...` URLs.
- **Tables**: `@geas/ui/components/table` owns the look; pass only widths, alignment and exceptions. Legacy CSS gives every `td` a `border-top`: tables with their own grid reset it (`border-0`). Sideways scroll: `scroll-x-reserved`.
- **Money color** (same rule as the site): `income` green, `expense` orange, `*-fill` for bars, `amountTone(cents)` in the Financeiro; `destructive` is only lateness, error or deletion: an open amount still within its due date is plain text.
- **Money**: always `MoneyInput`, never a plain `Input`; labels without "(R$)".
- **Cards**: the `surface` utility, never `rounded-lg border bg-card`.
- **Toggle vs checkbox**: one-click filter/mode = `Toggle variant="outline"`; choice applied at once = `ToggleGroup`; checkbox only for bulk selection, multi-select lists and boolean form fields. Overriding the pressed background also requires the pressed text color.
- **Row actions**: described once in `row-actions.tsx`, shown in ⋯ and on right-click. A context menu is never the only path. Big grids use one `DelegatedContextMenu`.
- **Status in a grid** (Frequência, Previsão, Controle de dados): colored uppercase text, never a pill.
- **Grid cells**: "para revisar" = `ReviewDot` (cell `relative`), note = `NoteMark`; lists with room use the "Revisar" badge.
- **Touch**: a link or button drawn smaller than 44px takes `touch-target` (invisible area, only on touch), never a bigger drawing; not in dense grids, where the areas would overlap.
- **Drag to order**: `useTreeDrag` + `DragHandle` (keyboard included); no visible up/down arrows.
- **Names** (`@geas/ui/lib/text`): stored as typed, cased only on display. Full name = `upperCaseName` everywhere, never the CSS `uppercase`; short name = `shortPersonName`; breadcrumb = `titleCasePt`.
- **Copiable text**: the app is `user-select: none`; mark with `data-copy` (on a link also `draggable={false}`), never on grids with drag selection.
- **Verbs**: "Excluir" a record, "Remover" a link or access, "Limpar" a mark or filter; "Apagar" is never a button.
- **Confirmations**: `confirmAction`/`confirmSubmit`, never `window.confirm`; two reds with one meaning each: `destructive` (soft) only opens a deletion that still asks; `destructive-solid` is the click that deletes (confirmation dialogs, last step of a wizard). No deletion without a confirmation; removing a row of an unsaved draft is neutral (`ghost`).

## Forms and keyboard

- Typed fields use `ActionForm`, never `<form action>`: React 19 resets uncontrolled fields even on error. Plain `<form action>` only for hidden-field forms.
- **Required vs optional**: a form marks only the minority, never both. Few required fields among many optional ones: `required` on those labels (purple asterisk, never red) plus one `RequiredNote`. Mostly required: end the optional labels with " (opcional)" (`Label` softens it).
- **Validation while typing** (`ActionForm`, `packages/ui/src/lib/live-validation.ts`): no native bubbles; `maxLength` becomes a soft limit (nothing is cut; counter only near the limit). Contradictions and excess show after a typing pause; missing or malformed values after leaving a field the person changed, or on submit, all at once. Rules between fields go in `validate` as a pure function that the Server Action also runs (`lib/tasks/validation.ts`); a server `InputError` about a field always names it. Repeated rows take `data-issue-row`.
- Every field has a visible `<Label htmlFor>`; placeholders only show examples. Exceptions: search with the magnifier (`aria-label`), and editable table rows (column header + `sr-only` label per row). In two-column grids use `items-start`.
- **Dates and months**: `DateInput` (typed in the native `type="date"`, our calendar with a mouse, the system picker on touch), `DateRangeInput` (either side may be empty), `MonthInput`, `MonthRangeInput`, `MonthsToggle` (months without a year); `MonthPicker` only navigates (links). Never `type="month"` (desktop Firefox and Safari have no picker). Months are `AAAA-MM`, and the screen converts to what the action expects. A calendar with its own rules (loose dates) uses `Calendar`, always with `today`, and custom day components defined outside the render: a new component per render remounts it and loses keyboard focus.
- Full-page forms end in `FormFooter` (Cancelar, then the primary, right-aligned, `lg`); dialogs in `DialogFooter`. A select backed by a hidden input needs `validate` on the `ActionForm`: `required` does not reach it.
- The primary submit is the **first** `type="submit"` in the DOM, because Enter triggers it; reorder visually with `flex-row-reverse`. Dialogs with fields are forms, never an `onClick` primary. Ctrl/⌘+Enter submits from anywhere (`data-ctrl-enter` outside a form).
- `Dialog` asks before dropping typed input; turn `confirmDiscard` off only for autosaving or filter dialogs.
- Autosave: debounce 300 ms for marks, 800 ms for text; closing flushes; "Salvando…" only while the request runs.

## Performance

- Never `router.refresh()` after an action that calls `revalidatePath`. Never cache pages or group data in shared/HTTP caches (the only device cache is the service worker's, `gestao-rapido-offline.md`).
- Long read-only tables are client components fed with compact data (`MaterialRows`, `ControlMatrix`): server-rendered rows travel twice (HTML + RSC). What depends on "today" is computed on the server.
- Markup repeated hundreds of times: class list once as an `@utility` in `app/globals.css`; popovers and menus per cell mount on first use; `Intl.*Format` as module constants.
- `instrumentation.ts` + `lib/server/response-compression.ts` work around Next's per-chunk gzip flush: check navigation sizes when upgrading Next.
- `NavigationProgress` covers slow navigation; there is no `loading.tsx`. Links that open a dialog in place need `aria-haspopup`.
- **Page scrollbar**: the window always shows its own (`theme.css`). A page that scrolls in its own element (Calendário) marks it `data-page-scroller`, or two scrollbar strips appear. If it also isolates its layers, the element that isolates gets `data-scrim-root`: the header scrim is drawn there, otherwise it covers the menu.

## Theme

- `text-2xs` (11px) only in dense grids, badges and shortcut keys; reading text starts at `text-xs`.

- `packages/ui/theme.css`: brand scale (copied from the site) → status → roles. Same palette in every module; `data-app` on `<html>` only identifies it.
- ESLint refuses raw hex, Tailwind palette classes and `[var(--brand)]` in `app/` and `components/`. Brand colors only as shapes (`bg-brand-*`), never text. `theme-contrast.test.ts` checks contrast and the match with the site.
- Selectable fills: `FILL_COLORS` with `ColorSwatches`.
