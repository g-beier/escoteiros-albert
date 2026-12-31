---
paths:
  - "apps/institucional/**"
---

# institucional

- Blog posts in `src/content/post/` (schema `src/content.config.ts`); site config in `src/config.yaml`, exposed by the `astrowind` integration (`src/integration/`) as `astrowind:config`; menus in `src/navigation.js`. Aliases: `~` → `src`, `@components`, `@layouts`. Store routes exist but are disabled.
- **Consentimento**: nothing goes to Google Analytics before the acceptance in `Cookies.astro` (`Analytics.astro` only defines the loader); two answers of equal weight, never ad consent. What the site loads from third parties is listed in `pages/politica-de-privacidade.astro`: change both together.
- **Audience**: new and current families. The Gestão link is for volunteers only: small text in the header and footer, never a button.
- **Transparência**: the browser reads Gestão's public API (`src/utils/gestao-api.ts`; `PUBLIC_GESTAO_URL` overrides; dev uses `localhost:3000`); the build never touches the database. `Contas.astro` renders HTML strings: every API text goes through `esc`. When nothing is published, on error or after 8 s it falls back to the Google Sheets iframe.
