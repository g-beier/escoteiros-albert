---
paths:
  - "apps/gestao/app/*/page.tsx"
  - "apps/gestao/app/*/layout.tsx"
  - "apps/gestao/app/*/busca/**"
  - "apps/gestao/app/global-not-found.tsx"
  - "apps/gestao/app/**/not-found.tsx"
  - "apps/gestao/app/**/error.tsx"
  - "apps/gestao/components/shell/global-search.tsx"
  - "apps/gestao/components/shell/home-list.tsx"
  - "apps/gestao/components/shell/gestao-header.tsx"
  - "apps/gestao/components/shell/root-layout.tsx"
  - "apps/gestao/components/shell/status-page.tsx"
  - "apps/gestao/components/shell/brand-mosaic.tsx"
  - "apps/gestao/components/shell/error-screen.tsx"
  - "apps/gestao/components/shell/setup-needed.tsx"
  - "apps/gestao/lib/useful-links.ts"
  - "apps/gestao/lib/server/search.ts"
  - "apps/gestao/lib/server/**/home.ts"
  - "apps/gestao/lib/server/inventory/overview.ts"
  - "apps/gestao/lib/associates/alerts.ts"
  - "apps/gestao/e2e/home.e2e.ts"
  - "apps/gestao/e2e/search.e2e.ts"
---

# gestao › Início e layout

- One route group per module (`app/(financeiro)/financeiro/...`), each with its own root layout (`RootHtml`, sets `data-app`): crossing modules is a full page load. Common screens are in `app/(gestao)`.
- **Início** in reading order: search + shortcuts; "Precisa de atenção" beside deadlines and birthdays; people to follow up; module figures; "Links úteis" footer. Each fact appears **once**: what has its own list on the page is not repeated as an alert. Alerts are grouped by subject (`ALERT_GROUPS`) and toned by urgency: red = overdue, amber = to do, gray = volume.
- Lists use `HomeList`; empty ones collapse into one "Sem novidades" line. Data in `lib/server/{finance,associates,tasks}/home.ts` and `lib/server/inventory/overview.ts`; people alerts in `lib/associates/alerts.ts`.
- An escotista sees by default only the youth of their sections (`scouterSections`; `?avisos=grupo` = everyone); control pendencies and registration expiries stay group-wide.
- **Search** (`GET /busca`): `searchAll` (`lib/server/search.ts`), shared with `/rapido`; each result type respects the module's read permission.
- **Status screens** share `StatusPage`; every module has `not-found.tsx` and `error.tsx`. `notFound()` also answers screens the role does not open, so the text covers both. `error.tsx` uses Next's `retry`, not `reset`, so the server is asked again.
- `requireModule` redirects to `/?sem-acesso=<module>`; `SetupNeeded` = signed in without any module.
- Pre-consolidation finance URLs redirect in `next.config.ts`.
