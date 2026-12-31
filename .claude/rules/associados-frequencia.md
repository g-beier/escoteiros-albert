---
paths:
  - "apps/gestao/app/*/associados/frequencia/**"
  - "apps/gestao/app/*/associados/configuracoes/frequencia/**"
  - "apps/gestao/app/*/presenca/**"
  - "apps/gestao/app/*/rapido/frequencia/**"
  - "apps/gestao/app/*/rapido/presenca/**"
  - "apps/gestao/components/associates/attendance/**"
  - "apps/gestao/components/associates/**/*attendance*"
  - "apps/gestao/lib/associates/attendance*"
  - "apps/gestao/lib/server/associates/attendance*"
  - "apps/gestao/scripts/associates/frequencia-para-csv.ts"
  - "apps/gestao/db/tests/attendance*"
  - "apps/gestao/e2e/forecast.e2e.ts"
  - "apps/gestao/e2e/quick-attendance.e2e.ts"
---

# gestao › associados › frequência e previsão de presença

Rules: `apps/gestao/docs/associados/modelo.md` (Frequência); what is left: `apps/gestao/TODO.md`. Pure rules `lib/associates/attendance.ts`, view model `attendance-grid.ts`, alerts `attendance-alerts.ts`, data `lib/server/associates/attendance*.ts`.

## Frequência

- Only `frequencia:lancar` writes (`attendance_*`; period and highlight, `frequencia:configurar`). One client grid for both audiences (`attendance-grid.tsx`), edited like a spreadsheet: marks save at once **without** revalidating; structural changes revalidate. Totals come from the marks on screen.
- **Youth** (`ok|f|fj|averiguar|na`, key associate + section + Saturday): the section on the date comes from `associate_moves`; in transition the youth shows in both sections; after a passage the new row carries the earlier section's cells. Saturdays without activity are per section.
- **Adults** (`sim|nao|na`, blank = a confirmar): rows are sessions, several per date, labels always uppercase (field, action and SQL). Columns follow the function that holds on the year's last session day (`currentFunction`), then the order set in Ações › Áreas.
- `–` (`na`) is not an absence; it is also how "not in the group/section on that day" looks. Presence = OK/(OK+F) or SIM/(SIM+NÃO).
- Marks outside the year's activity period are kept, only not shown.
- **Alerts**: 3 unjustified absences in a row or 5 in the year; OK breaks the streak, FJ/?/blank neither count nor break. The OK of who has `frequencia:lancar` (`attendance_absence_ack`) stops counting up to that day. Chefes without `frequencia:ver` read through the security-definer `attendance_section_data`.
- **Sessions linked to an Ações event** (`event_id`): trigger `attendance_event_sync` keeps the day equal to the event's, null while pending (then no marks). Changing a date keeps marks and answers; linked = moves the event, so whoever may edit the event; events with parts, alternative dates or a change of year go through the event dialog.
- **CSV** writes marks and never deletes. Converter `npm run attendance:csv` reads the local DB to match people.
- **PDFs** (Docs 12 and 45, `lib/associates/attendance-report.ts`) use the same `youthGrid`/`adultGrid`.
- On phones the cell bar sits below the grid so its height never moves rows, and touch never starts a drag selection.

## Previsão de presença (`/presenca`, `/rapido/presenca`)

- Common screen in `app/(gestao)`, for every group user. Same sessions and grid as the adults' Frequência, but answers live in `attendance_adult_forecasts` and are **never** copied to the real attendance, nor the other way: `–` (`na`) there is ambiguous (often just a blank day), so in the forecast it is always chosen by hand (`sim|nao|na`).
- Each access answers its own column; `presenca:responder-por-outros` answers for anyone and in past sessions. Reads and writes only through `attendance_forecast_*` (security definer).
- A date change bumps `date_revision` and sets answers `para_revisar`; the set function refuses an outdated revision. Saving is optimistic (`useForecastAnswers`). Not in the offline queue. In CSV, `frequencia-previsao.csv` also carries the sessions' link to events, so it comes after `acoes-eventos.csv`.
