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

- Configurações › Histórico of each module (`historico:ver` + seeing any part of that module: `can_read_audit`, mirrored in `lib/<module>/access.ts`; never a review/configure permission) reads `audit_events` through `audit_log` / `audit_actors` (security definer with `can_read_audit`), never the table directly.
- The module of an event comes from its **action** (`audit_module`), not from the record: `fee.*` is Financeiro even on an associate; "geral" is for `usuarios:gerenciar`. A new action prefix must be mapped there and get its text in `lib/audit.ts` (entries: `lib/finance/entry-history.ts`).
- UI in `components/shell/{module-audit,audit-log,audit-filters}.tsx`; filters in the URL.
- **What each event shows is decided per event in SQL** (`audit_visibility`: `inteiro`, `parcial`, `sem_nome` or null = not listed; `audit_details` strips the fields). A nameless event carries no record id, link or `registro` filter match, and its details are an **allowlist**: a new `fee.*`/`debt*` field stays out until added there. A new event with someone's name, CPF or a debt amount must be classified in `audit_visibility` and tested in `db/tests/audit_visibility.test.sql`.
- Direct reads of `audit_events` (RLS) only return events the person sees whole. `ledger_entry_history` (entry page) hides the receipt's name without `recibos:ver`.
