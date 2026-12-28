---
paths:
  - "apps/gestao/app/publico/**"
  - "apps/gestao/app/**/configuracoes/site/**"
  - "apps/gestao/lib/public-api.ts"
  - "apps/gestao/lib/server/site.ts"
  - "apps/gestao/lib/finance/export/transparency*"
  - "apps/gestao/db/tests/site_publication*"
  - "apps/gestao/e2e/site-publication.e2e.ts"
  - "apps/institucional/src/utils/gestao-api.ts"
  - "apps/institucional/src/utils/financial-reports*"
  - "apps/institucional/src/components/transparencia/**"
---

# gestao › API pública do site

- `/publico/transparencia` and `/publico/associados`: no login, CORS `*`. **Only aggregates that someone published** in Configurações › Site (`site:publicar-contas`, only up to a closed month; `site:publicar-contagem`). Never names, entries, descriptions or accounts.
- `publicDb()` runs as role `anon`, which can execute only `public_finance` and `public_associates`. Every new SQL function needs `REVOKE ... FROM PUBLIC` (`site_publication.test.sql` checks).
- `lib/server/site.ts` keeps the answer 1 h in memory (cleared on publish; last good value on database error): the only exception to "no group data in caches".
- The format is shared: `lib/finance/export/transparency.ts` ↔ site `src/utils/financial-reports.ts`; change both.
