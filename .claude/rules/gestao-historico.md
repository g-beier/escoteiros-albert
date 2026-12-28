---
paths:
  - "apps/gestao/lib/audit*"
  - "apps/gestao/lib/server/audit.ts"
  - "apps/gestao/components/shell/*audit*"
  - "apps/gestao/app/**/historico/**"
  - "apps/gestao/db/tests/audit*"
  - "apps/gestao/e2e/audit.e2e.ts"
---

# gestao › Histórico de alterações

- Configurações › Histórico of each module (`historico:ver` + reviewing or configuring that module + seeing every kind of data its history shows: `can_read_audit`, mirrored in `lib/<module>/access.ts`) reads `audit_events` through `audit_log` / `audit_actors` (security definer with `can_read_audit`), never the table directly.
- The module of an event comes from its **action** (`audit_module`), not from the record: `fee.*` is Financeiro even on an associate; "geral" is for `usuarios:gerenciar`. A new action prefix must be mapped there and get its text in `lib/audit.ts` (entries: `lib/finance/entry-history.ts`).
- UI in `components/shell/{module-audit,audit-log,audit-filters}.tsx`; filters in the URL.
