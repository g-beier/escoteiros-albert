---
paths:
  - "apps/gestao/app/*/associados/formacao/**"
  - "apps/gestao/components/associates/**/*training*"
  - "apps/gestao/components/associates/training/**"
  - "apps/gestao/lib/associates/training*"
  - "apps/gestao/lib/server/associates/training.ts"
  - "apps/gestao/db/tests/training*"
  - "apps/gestao/e2e/training.e2e.ts"
---

# gestao › associados › plano de formação

Doc 19, `/associados/formacao/*`. Rules: `apps/gestao/docs/associados/modelo.md` (Plano de formação) and Ajuda `plano-de-formacao`. Pure code `lib/associates/training.ts`; writes through `training_*` (`formacao:editar`), read with `formacao:ver`, which also shows the adults' names.

- The present picture has no year (`training_profiles`, `training_lines`, `training_needs`). **The forecast has no records of its own**: `planRows` derives the step from each need's `month` and candidate courses (2+ = choose, 1 = Inscrito/Realizado, 0 = conclude or pick).
- `PlanRow.from` (when it first shows on the Ações month page, `followFrom`) is not `month` (the course month, which groups Previsão).
- A course is any Ações event of an organizer marked `task_organizers.courses`; `training_courses` keeps only the price. People come from the event's `task_people`; status from `training_participations`, which has no FK to it because `task_save` rewrites `task_people`.
- `training_courses_guard` refuses deleting a course with a `realizado` or moving it to an organizer without courses.
- Marking (`markTraining`, same action for screen and offline queue) never changes the track or the needs. `training_adult_save` keeps need ids and refuses a stale `p_version`.
- The month page's OKs (informing, registering) and Inscrito are different facts: never merge them. Choosing a course never adds anyone to the event.
- The plan is the last row of the DME group on the Ações month page and PDF (`trainingGroup`, `lib/tasks/monthly.ts`). `training_year` and `training_board` (security definer) serve readers of only one of the modules, without money, reasons or APF in the latter.
- ECF has no separate course and level: done = level completed. A Preliminar need has no line. Needs keep the dragged order, never re-sorted.
- Rede de APFs (`/associados/formacao/rede`, person in `?adulto=`), same data and filters as Adultos (`training-filter.ts`): network, start positions and forces in `lib/associates/training-graph.ts` (d3 computes positions, React draws). The group chose `FORCES`: do not retune them. It starts from a fan around the advising circle so lines do not cross; a test checks it. Fill color is only `linesColor`, never a second meaning in borders. Filters highlight, never hide; the line/branch buttons (`?linha=`) match by training line, never by color (lilac people belong to each of their lines). Dragging saves nothing.
- Deliberately not controlled: yearly minimum of courses, triangulation. Nothing goes to the Financeiro. CSV: `plan-training.ts`, after the events, writing through `training_adult_save` (whole list per person) and `training_participation_set`, which under `geas.importing` accepts who left the event's list.
