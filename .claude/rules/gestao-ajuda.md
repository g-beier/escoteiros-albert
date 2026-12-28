---
paths:
  - "apps/gestao/content/**"
  - "apps/gestao/app/*/ajuda/**"
  - "apps/gestao/components/wiki/**"
  - "apps/gestao/lib/pops*"
  - "apps/gestao/lib/ajuda.ts"
  - "apps/gestao/lib/server/pops.ts"
---

# gestao › Ajuda e POPs

- Official POPs: `apps/gestao/content/pops/<slug>.md` with a `code` ("POP 01"); start from `_modelo.md`. Module guides: `content/ajuda/<module>/<slug>.md`, with matching `module` and no `code`. Guides to the common screens (Início, `/rapido`, `/espacos`, `/presenca`, `/usuarios`, `/importar`) go in `geral`, even when a module holds their data.
- Relative Markdown links between source files (the renderer resolves destination and anchor). `draft: true` hides an article. `wizard:` in a POP links its assistant.
- `lib/pops.ts` renders without raw HTML; `lib/server/pops.ts` reads files shipped through `outputFileTracingIncludes`, which must list every route that reads them (`/ajuda`, `/busca`), or they are missing only in production. `lib/pops.test.ts` validates content and links.
- `content/ajuda/geral/o-que-cada-permissao-permite.md` explains every permission: a new or changed one in `lib/permissions.ts` / `lib/permission-labels.ts` needs its row there (`lib/permissions.test.ts` compares section, label, (P) and requirements).
