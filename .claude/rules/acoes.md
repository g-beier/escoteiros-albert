---
paths:
  - "apps/gestao/app/*/acoes/**"
  - "apps/gestao/components/tasks/**"
  - "apps/gestao/lib/tasks/**"
  - "apps/gestao/lib/server/tasks/**"
  - "apps/gestao/lib/import/*task*"
  - "apps/gestao/scripts/tasks/**"
  - "apps/gestao/docs/acoes/**"
  - "apps/gestao/db/tests/task*"
  - "apps/gestao/e2e/acoes*"
  - "apps/gestao/app/*/espacos/**"
  - "apps/gestao/components/bookings/**"
  - "apps/gestao/db/tests/bookings*"
  - "apps/gestao/db/tests/group_plan*"
  - "apps/gestao/e2e/group-plan*"
  - "apps/gestao/e2e/bookings*"
---

# gestao › acoes

Replaces the Doc 04 spreadsheet. Model, vocabulary and screens: `apps/gestao/docs/acoes/modelo.md`. Code and DB name is `tasks`, never `actions` (Server Actions). Pure rules in `lib/tasks/`, data in `lib/server/tasks/`; reads through `task_rows` / `task_event_rows`, writes through audited `task_*`. Adults' names come from `tasks_adults`, so a reader without Associados still sees responsibles.

## Model

- **Plan** = one per year, for actions, events and the Plano de Grupo alike, with a single status changed only by `group_plan_set_status` (menu of the Plano de Grupo screen; Configurações just shows it); `starts_on` may be in the previous year (transição). `context.ts` picks it: `?ano=`, else next year's once its transition started, else the current. Month pages use `planForMonth`. Plans are created only in Configurações (or by the CSV import, as rascunho).
- **`tasks.kind`** (`KIND_RULES` in `model.ts` mirrors trigger `tasks_shape_guard`: change both):
  - `evento`: the one action of an event, created and edited **in the event dialog**; monthly from `starts_on` to the event month. No separate preparation or registration actions.
  - `mes`: once, due in the month.
  - `sem_data`: once; the checked months are the deadline (no `due_on`/`starts_on`); undone, it carries to the following months and is late only after the last checked one.
  - `continua`: month by month (only the months in `months`), or `etapas` with `task_stages`.
- **Tracking** = period (`cadence`, columns) × unit (`unit`, rows: grupo | secao | pessoa). `task_people` are the people tracked, not the responsibles. `done_on` only when typed, never filled automatically.
- **Areas**: section areas and the system areas Diretoria/Escotistas get members from active functions (`members_from`; no manual list, not deletable); the others are manual lists. Current members always from `task_area_people`.
- **"Mine"** (`task_is_mine`) = the linked adult responds directly, through an area, or as scouter of a service section. Access follows permissions only (`lib/tasks/access.ts`, mirrored in `task_check_set`, `task_for_edit`, `task_event_for_edit`), never the level, and on the year's status (`task_year_check`): `rascunho`, as follows; `aprovado`, only `editar-acoes`/`editar-eventos` create, edit or delete (marks go on); `encerrado`, nothing changes, marks included. `acoes:criar` edits what the person created or responds to, `editar-acoes`/`editar-eventos` the others' (the action of an event follows the event), `marcar-minhas`/`marcar-todas` the marks.
- **Responsible "Seção de serviço"** resolves per month (`resolveService`, `labels.ts`): each grid column takes its own month's section.
- **"A definir"** (`pending_fields` on events and tasks; `taskPendingFields` merges): only the undecided field is red, never a badge. `task_save` with null keeps them, so imports never clear them.
- **Origins** (`task_origins`): an indicator or a typed name (`label`). No list, table or settings page of them (refused): the names in use are the suggestions, and one nobody uses is gone. `task_save` keeps one spelling per group. Merged codes (128…133 in 127) are **one** indicator: only the main code is stored (`task_save`, import), and it always shows with all its codes as one unit (`originsLabel`, `indicatorLabel`).
- **Cancelled** (`tasks.outcome`, `closedAs` in `periods.ts`): only with the year `aprovado` (in `rascunho` edit or delete). Out of late, missing months, alerts and marks (`task_check_set` refuses), still in lists, plan and PDFs, in its own months only. Look, the same everywhere: grey, struck, no red "a definir", and last (end of the responsible's group, last lanes of the organizer, end of each group in the Lista and in the indicator card), except in Eventos, always in date order; in the Acompanhamento one compact line without the grid, in the Calendário no preparation band. Grey means only that for an event: `EVENT_COLORS` leaves `cinza` out (SQL too) and `eventFill` turns a grey responsible into azul. The action of an event follows the event (`task_event_outcome_set`, also open to `editar-eventos`). `taskMoves` in `access.ts` mirrors the SQL. Moving to another month or date is a plain edit, seen in Alterações: never a postponement flow, counter or log (refused). No "left for next year" either (refused: without creating next year's action it is just a cancellation).
- **End of the year** (`lib/tasks/year-end.ts`): an action is open while any box of the whole year, future months included, has no answer (a note or an unconfirmed planned date is none). The year closes only with nothing open, checked again in `setPlanStatus`. "Dar por não feita" is NÃO in the empty boxes (`task_checks_settle`), never a new status. `task_year_carry` copies to a later year, once (`continues_id`, on actions and events; not in the plan's versions nor in the diff), links what already exists under the same name, and takes an event's action only with the event. Dates of special events are certain by default: fixed ones keep the day, movable ones are recognized by title (`MOVABLE` in `year-end.ts`), never by falling on a Sunday or a holiday. A new field of an action or event decides there too (`task_event_copy` is shared with duplicating).
- **Alternative dates**: one event; the earliest is the event date and the rest stay alternatives, forcing `data` pending. **Parts** (EAD/Presencial) never combine with alternatives.
- **Repeating events** = `task_event_duplicate`: plain copies in the same year, all or none, unlinked afterwards; never a recurrence rule. A new field of the event or of its action must decide there whether it goes along. It refuses a copy with the same name and date, the key of the CSV reimport.
- **Supersábado** has one source, `task_plan_months.super_saturday` (one per month). An event "do supersábado" is computed from its start; moving the event never changes it.
- **Theme** belongs to the event (CDE included), never to the plan month.

## Review and confirmation (`lib/tasks/review.ts`)

- Tasks, events and marks written by someone without `acoes:revisar-acoes`, and every mark sent by the offline queue, are `para_revisar`. So are the events brought from another year (default in `carriedToReview`, changed per event in `/trazer`) and any event flagged from its menu (`task_event_flag_review`, by who has `acoes:criar`; no reason field: that goes in a comment). Editing one of these offers "Marcar como revisado", on by default (`ReviewedToggle`; `saveEvent`, `saveTask`).
- A mark with a future date is `planned`: `isDone` ignores it and the day after asks whether it happened. NÃO and `-----` refuse future dates. The group's own past events ask Realizado/Cancelado.

## Comments and notices (`lib/tasks/comments.ts`)

- One conversation per action or event; the action of an event has none of its own (`task_comment_add` redirects to the event, `task_comment_counts` counts there). Duplicating an event never copies it, and it is not part of the plan's versions nor of Alterações.
- Body stores mentions as `@[associate id]`, never the name, so leaving the registry removes it; the audit log keeps only the title, never the text (deleting is really deleting). No e-mail or push (decided).
- Writing needs only `acoes:ver`, in `rascunho` and `aprovado`; no permission of its own. Authors edit, authors and the coordination delete; nobody edits someone else's text.
- Notices are written in the same transaction as the comment, one per person with the most direct reason (mention > reply > mine); imports write none. The bell asks `/menu/avisos` after the page opens, never in the page render; opening a conversation marks its notices as read.
- The comment count (`CommentMark`) sits beside the ⋯, in a fixed place, never after the title: titles wrap to several lines (refused).
- `Conversation` loads itself (Server Action), in the tracking dialog and on the action page. Drafts survive closing the dialog, which has no "Descartar?".

## Screens

- `TaskCardView` + `CheckGrid` are shared by month, list, detail and calendar dialog (fetched on click by `loadTrackingCards`: one action, or every action of an event when opened from the event, in Calendário and Eventos alike). Marks autosave with debounce, no success toast.
- Indicators next to the action: the Acompanhamento cards write each question under the title (`questions`, `questionResolver`), always in sight; the dialog and the action page show question beside diagnosis and, below them, the goals at full width (`TaskMotives`; three narrow columns left most of the card empty). No accordion nor a clickable Origem column (refused: too many layers).
- Names on cards: `personShortName`, mirrored in SQL `task_responsibles_json`.
- **Timeline** (`timeline.ts`, own CSS grid, no chart library): one 190px column per Saturday (`WEEK_WIDTH`); each date goes to the nearest one (`saturdayOf`). The event block covers only its start week, one 12px line with ellipsis, all rows the same height: names never wrap nor invade other weeks. Only the PDF (`wideNames`) lets names grow to the left. Commemorative events and external ones without an action are not painted; an event's color = its own, else first responsible, else first section, else azul. A responsible's color (`taskFill`, every screen and PDF): area = its color or its section's branch; scouter = the branch of their active section (`scouterBranches`); other people = azul.
  - Preparation = full-height faded band joined to the block, never a thin line (refused). Its text stays beside the label column and shrinks before the block through `--calendar-seen` (`timeline-scroll.tsx`).
  - The band covers the grid, so it redraws the week and month dividers over its fill (`dividers` in `timeline-bar.tsx`), broken only behind the text. The PDF draws its soft grid (weeks, months, lanes) under the translucent bands.
  - Undecided date = red date on a white label (`EventDays`), never dashed outlines, dots or red straight on the fill. Amber stays for "para revisar".
  - **Holidays**: `task_events.holiday`, a mark on commemorative events (known dates suggested by `isKnownHoliday`, national + RS + Porto Alegre). `holidays.ts` greys only the "Sábado" header cell, never the column: dark for Friday to Monday, light for Tuesday/Thursday, none for Wednesday.
  - The ruler above the grid (`timeline-ruler.tsx`) is a scrollbar: its visible stretch is dragged; the months are labels, never buttons (refused).
  - **Place** of each Saturday (sede, extrassede, adultos): `task_plan_saturdays`, one row per Saturday of the plan.
  - Past weeks stay in the grid; it opens at today with the previous week in sight.
  - **One card for the whole screen** (`timeline-card.tsx`), opened by click only and anchored at the pointer; it closes on outside click, scroll or Esc. Never a popover per event nor open on hover: users ended up with several cards lost on screen.
  - The registration deadline goes in the preparation band, or only in the card when there is no band; never a loose mark on the grid (the old "!" fell on top of other events).
  - An action of the month (`timeline-notes.tsx`, PDF alike) is a cell filled with its own color (`tasks.color`, only kind `mes`), else its first responsible's; saved by `task_color_set`, never by `task_save`, so imports don't clear it. Struck means **done** (`taskState`), never just "the month ended": that is "Atrasada"; or, in grey with the word, cancelled. Done ones go last, then the cancelled, which don't count. Real titles are long sentences without a short name: equal-width cells, title clamped to two lines, never past the month divider.
  - "Ações do mês" has only month dividers, not week ones, and only the month's actions; actions linked to events (with their days) appear just in the PDF, which has no card. `*` means supersábado and nothing else.
  - Below `md` the grid gives way to `TimelineAgenda` (list by month), fed by the same items.
- **Sticky** responsible bands and timeline labels need `overflow-clip` on ancestors, never `hidden`. In Plano de formação the offsets depend on the band's and title's fixed heights.
- Deleting an evento card deletes only its tracking; the event stays. Plano do ano is one client draft saved at once.
- Event outcome, dates and pending fields must read the same in screens and PDFs (`monthly.ts` serves both; timeline PDF is A3).

## Bookings (`/espacos`, common screen)

- Open to every group member, so all reading goes through `task_bookings_data` (security definer), never the RLS tables: whoever books often cannot see the Ações (RLS on `task_spaces`/`task_space_bookings` = `my_group_ids('read_spaces')`).
- `task_booking_can`: a scouter books for the sections of their active functions, a dirigente for the Diretoria area, whoever has `espacos:reservar-para-todos` for everyone. The "Para" list is only sections + Diretoria, for them too (no "Grupo", no other areas; the SQL still accepts them for the CSV import). Seeing or creating Ações alone gives nothing. The permission belongs to the section, not to who created the booking.
- First come, first served: valid at once, except in `needs_request` spaces ("pedir"), which belong to the Comunidade (external): **every** new booking there, starts as `pedido` ("Aguardando confirmação" on screen) and already holds the slot; someone with `espacos:confirmar-reservas` confirms when the Comunidade answers, and changing space, day or time goes back to `pedido`. The request itself is made in a Google Form (`task_spaces.request_url`), linked in the booking form and in the details; booking there requires ticking "Já preenchi o formulário" for that exact space and time (the tick drops when either changes; checked again in the action, not stored). Overlap is refused by the trigger under an advisory lock, never only on screen. No waiting list, dispute or message on a taken slot (considered and refused): sections talk outside the app.
- Saturdays only; past ones are read-only without `espacos:reservar-para-todos`.
- `space_id` null = "Fora da sede": takes no space, so many sections can share the time; only the same section or area cannot repeat it.
- The screen follows Google Agenda: details and form in a popover beside the slot (never a dialog), live preview in the grid, undo after cancelling. Each color has one job: purple = frame and free slots, gold (`caution`) = "(pedir)" spaces, orange = the current time, section color = taken. A booking is a half tint of the section color with a fine outline and a dot (`booking-look.tsx`); full-strength color blocks were refused. A request is untinted and dashed. The date picker lists only Saturdays and sits inside the board (‹ › arrows were refused).
- Copy speaks to the section, not about the app: no roles, access links or "Editor das Ações" on `/espacos` or in its errors (whoever cannot do it is told to talk to the Diretoria). Roles appear only in the last section of the help article.
- The spaces are registered in `/espacos/configuracao` (`espacos:configurar`), under Administração in the account menu with Usuários and Importar, not in the Ações settings.

## CSV (`lib/import/plan-tasks.ts`)

- `import_code` (the spreadsheet's Código) is the reimport key, shared by an event and its action. Tracking marks are not imported.
- The year's status comes from `acoes-plano.csv`; the one repeated in old `plano-de-grupo.csv` files can only approve. A year already closed in the app refuses any change by import.
- Responsibles arrive as text split into pieces, resolved by `task-responsibles.ts`; choices are saved in `task_responsible_aliases`. Converter: `npm run tasks:csv`.

## Plano de Grupo (Doc 02)

- It is part of the year (`task_plans`; a year without `group_plan_indicators` has no Plano de Grupo yet); goals carry `verification` but no due year of their own: all are for the plan's third year (`goalYear`, year + 2; a due year per goal was refused). Never edit an old plan to make the new one: create it (`group_plan_create` reuses the year if it exists), which carries over every goal (`continues_id`), pushed to the new plan's third year, never the diagnosis.
- Who edits (`group_plan_for_edit`, mirrored by `canEditPlan`): `rascunho` = `acoes:planejar`; `aprovado` = `acoes:corrigir-plano-de-grupo`; `encerrado` = nobody. Approving, reopening and closing need `acoes:revisar-acoes`. Deleting removes only the diagnosis and goals, never the year, its actions or versions.
- Every change after approval must show up as a diff: a new field of the plan, or of any action or event of the year, goes into `group_plan_content` and into `diffPlans`. Snapshots keep person ids, never names (deleting an associate must apply there too). A key missing in an old version is unknown, not empty: `origins` is then not compared. An event and its action are one item in the diff. Snapshots without `scope: "ano"` have only the actions with indicators: compare through `comparison`/`completeBaseline`, or everything else shows up as new.
- `group_plan_indicators` keeps the indicator text of the time: a draft follows edits to `group_indicators`, an approved plan only by explicit correction.
- No "atingida/não atingida" on goals (refused: it would only be looked at three years later); the year is judged in the Balanço, by its actions. No dated results of a goal either (removed).
- Indicators are configuration (Configurações › Indicadores); choosing them happens when creating or correcting a plan. Priority comes from an old survey and shows only there.
- The "Sem diagnóstico/metas/ações" filters exist only in `rascunho`: they serve to build the plan, not to follow it.
- Areas have no color: both the Doc 02 palette and one made from the brand were refused. They stand out by icon (`AREA_ICON`), title and place: the area column on the left follows the scroll with the index of its indicators; color is only for the answer. The answer opens the diagnosis, never far from it. The due year is said once, in "Metas para 2029"; verification opens on demand.
- The PDF (Documento 2, `group-plan-report.ts`) is the only place with the Doc 02 area colors (`DOC_AREA_FILL`); never bring them to the screen. Each unbreakable piece of a table draws its own frame, or an empty one is left at the page end.
- Texts in the indicator card fill their column, never a `max-w` of their own (each section ended at a different width). Actions read month, action, responsible, due, in that order (moving who and when to the left, under the diagnosis, was refused).
- An action in the indicator card opens the tracking in a dialog (`TrackingDialog`, shared with the Calendário and the Lista), never the action page (that one is in the ⋯); its progress is the same badge as in the Acompanhamento (`StateBadge`, nothing when em dia).
- No goal ↔ action link: they meet through the indicator codes of `task_origins`. Do not add one.
- Goal highlights are `*text*`, parsed only by `parseStatement` (a piece with a digit is the target, otherwise what is measured); never render the statement as HTML or full Markdown.
- Catalog indicators are retired, never deleted; own codes are `G01`…, given by the database.
