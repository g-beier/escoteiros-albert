---
paths:
  - "apps/gestao/app/*/rapido/**"
  - "apps/gestao/app/manifest.ts"
  - "apps/gestao/public/sw.js"
  - "apps/gestao/public/offline.html"
  - "apps/gestao/lib/offline-queue*"
  - "apps/gestao/lib/quick.ts"
  - "apps/gestao/lib/associates/swipe*"
  - "apps/gestao/lib/server/submissions.ts"
  - "apps/gestao/lib/server/inventory/quick.ts"
  - "apps/gestao/components/**/*quick*"
  - "apps/gestao/components/shell/offline-queue.tsx"
  - "apps/gestao/components/shell/service-worker.tsx"
  - "apps/gestao/components/shell/use-today.ts"
  - "apps/gestao/e2e/offline-queue.e2e.ts"
  - "apps/gestao/e2e/quick*"
---

# gestao › Registro rápido, app instalável e fila sem sinal

## Registro rápido (`/rapido`)

- Phone screens shared by the modules: `PageBody width="compact"`, forms with `QUICK_FIELDS` (44px fields, 16px text). Each module's contributors see their actions; youth attendance needs `frequencia:lancar`.
- Everything enters for real and stays `para_revisar`; each module reviews in its own list.
- Quick entry has no rubrica: booked on root `1`/`2` by the sign, classified by the reviewer. Inventory writes only through `inventory_quick`.
- Quick attendance: gesture thresholds in `lib/associates/swipe.ts`; `saveRollCall` writes only changes with each cell's `base` and refuses with `conflict` when the grid changed meanwhile.

## Service worker (`public/sw.js`)

- Registered only in production, versioned by build id (a new version deletes the old caches). In dev `NEXT_PUBLIC_PWA=on` does not cache screens; test offline with `npm run pwa --workspace=@geas/gestao`.
- **Cached pages are only** the quick screens and up to `MAX_MONTHS` Ações month pages, clean URL, network-first, device-only. They hold group data, so they are deleted whenever `/login` or `/auth/*` is requested. Everything else goes to the network.
- A cached screen carries the day it was stored: forms take today from the browser (`useToday`).

## Offline queue (`lib/offline-queue.ts`, IndexedDB)

- Kinds: `lancamento | retirada | material | associado | marca | formacao | frequencia`. Always try to send and enqueue only when the call fails (`isConnectionError`), never by checking `navigator.onLine` first: Chrome may report false with the network up, and then nothing was sent, not even the queue; Next errors with `digest` never. Receipts never go through the queue.
- Creations always send `clientKey` (same uuid online and queued), checked in `client_submissions`: a resend returns the record already created.
- Marks send `base` (what the screen showed): equal to the wanted value = done, equal to `base` = write, else `conflict` and the user may send over it (`force`). Rules in `replayDecision` (`lib/tasks/checks.ts`).
- Shows and sends only the signed-in user's items, oldest first; stops at the first network failure; a server refusal stays with `error` until retried or discarded.
- A new kind needs: payload, replay action, permission in `client_submission_allowed` (for creations) and e2e in `offline-queue.e2e.ts`.
