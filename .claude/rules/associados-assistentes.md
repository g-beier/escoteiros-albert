---
paths:
  - "apps/gestao/app/*/associados/desligamento/**"
  - "apps/gestao/app/*/associados/inscricao/**"
  - "apps/gestao/components/associates/**/*leave*"
  - "apps/gestao/components/associates/**/*enrollment*"
  - "apps/gestao/lib/associates/leaving*"
  - "apps/gestao/lib/associates/enrollment*"
  - "apps/gestao/lib/server/associates/leaving.ts"
  - "apps/gestao/lib/server/associates/enrollment.ts"
  - "apps/gestao/db/tests/enrollment*"
  - "apps/gestao/e2e/associates-leave.e2e.ts"
  - "apps/gestao/e2e/enrollment.e2e.ts"
  - "apps/gestao/e2e/support/leave.ts"
---

# gestao › associados › assistentes

Both use the shared `@geas/ui/components/wizard`; the screen keeps the step.

## Desligamento (`/associados/desligamento?id=…`)

- Up to `MAX_LEAVING` people, ids in the URL. `?pendentes=1` redirects to the `?id=` list so that marking never removes anyone from the open screen.
- Steps: Data e motivo → Financeiro → Confirmar → Remover acessos. Financeiro needs "Ciente" but never blocks, and is skipped (fixed at mount) when a reader has nothing pending.
- One person = `associates_leave`, `associados:movimentar`; several = `associates_bulk_edit`, also `associados:revisar-cadastro`. Date errors return `field: "date"` and reopen step 1.
- "Removido" (`controle:editar`; whoever has only that opens the wizard for people who already left) is dated today and keeps the note; undoing goes back to `a_remover` dated the exit. Resumable: with everyone already inactive it opens at Remover acessos.
- `removalGroups` (`lib/associates/leaving.ts`) mirrors the `associates_sync_active` trigger: change both. Relatives leave too, unless they follow another active youth or are active associates; `removido` counts only if dated on or after the exit.

## Inscrição de jovens (`/associados/inscricao/nova`, POP 01)

- Rules in `docs/associados/modelo.md`; pure steps, speech and checks in `lib/associates/enrollment.ts`; data in `lib/server/associates/enrollment.ts`.
- Flows `inscricao` and `efetivacao`. In the UI they are "Inscrição" and "Registro definitivo": never "efetivação".
- Steps before "Gravar a inscrição" live only in the client; then `enroll` writes everything in one transaction. A visitante saves nothing. An inactive match by name + birth offers retorno.
- `associate_enrollments`: one open per associate and flow. Concluding a provisório inscription opens the efetivação.
- Control statuses are written only when the user has `controle:editar`; registration payment only for Financeiro writers (entry `para_revisar` and/or debt line). The UEB renewal goes through the Financeiro form.
- `SECTION_CAPACITY` (`lib/associates/model.ts`): a full section needs a Diretoria authorization note.
