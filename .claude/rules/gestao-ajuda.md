---
paths:
  - "apps/gestao/content/**"
  - "apps/gestao/app/*/ajuda/**"
  - "apps/gestao/components/wiki/**"
  - "apps/gestao/lib/pops*"
  - "apps/gestao/lib/ajuda.ts"
  - "apps/gestao/lib/server/pops.ts"
  - "apps/gestao/help-images/**"
---

# gestao › Ajuda e POPs

- Official POPs: `apps/gestao/content/pops/<slug>.md` with a `code` ("POP 01"); start from `_modelo.md`. Module guides: `content/ajuda/<module>/<slug>.md`, with matching `module` and no `code`. Guides to the common screens (Início, `/rapido`, `/espacos`, `/presenca`, `/usuarios`, `/importar`) go in `geral`, even when a module holds their data.
- Relative Markdown links between source files (the renderer resolves destination and anchor). `draft: true` hides an article. `wizard:` in a POP links its assistant.
- `lib/pops.ts` renders without raw HTML; `lib/server/pops.ts` reads files shipped through `outputFileTracingIncludes`, which must list every route that reads them (`/ajuda`, `/busca`), or they are missing only in production. `lib/pops.test.ts` validates content and links.
- `content/ajuda/geral/o-que-cada-permissao-permite.md` explains every permission: a new or changed one in `lib/permissions.ts` / `lib/permission-labels.ts` needs its row there (`lib/permissions.test.ts` compares section, label, (P) and requirements).

## Images

- `content/ajuda/<module>/imagens/*.webp` are generated, never drawn or pasted: `npm run ajuda:imagens [-- <slug>]` (from `apps/gestao`, infra running). It uses its own database (`geas_ajuda`, dropped afterwards), server and fixed date, so it never touches `geas` nor the open dev server. Run by hand; never in CI.
- People and data come only from `help-images/seed.sql` (people, Ações, spaces) and `seed-modulos.sql` (other modules), all fictitious. The stock count sheet is a PDF and needs `pdftoppm` (poppler). Never photograph the real database.
- In Markdown, alone in its paragraph: `![description](imagens/x.webp "Caption.")`. The numbers drawn by `shoot` are explained in the caption. The steps must stay complete without the image. POPs take no images.
- One capture test per article, titled with its slug. `sources` lists the files whose change makes the pre-commit warn (it never blocks). Look at every regenerated image before committing.
- `/ajuda/imagens/...` checks the session itself, because `proxy.ts` skips image extensions.
