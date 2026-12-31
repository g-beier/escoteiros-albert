import { canExportAssociates, canImportAssociates } from "@/lib/associates/access";
import { canImportInventory } from "@/lib/inventory/access";
import { canExportFinance, canImportFinance } from "@/lib/finance/access";
import { EMPTY_GROUP_PLAN } from "@/lib/import/state";
import type { ImportState, StateGroupPlan, StateTaskEvent, StateTasks, StateTasksExtra } from "@/lib/import/state";
import * as taskCatalog from "@/lib/server/tasks/catalog";
import * as taskEvents from "@/lib/server/tasks/events";
import * as taskList from "@/lib/server/tasks/tasks";
import { originsInput } from "@/lib/tasks/labels";
import { SERVICE_REF, responsibleRef } from "@/lib/tasks/model";
import type { PlannedFile } from "@/lib/import/plan";
import { batchPayload, type ResponsibleAliasRow } from "@/lib/import/task-responsibles";
import type { Db } from "@/lib/server/db";
import { rows, rpc, run } from "@/lib/server/pg/db";
import type { Json } from "@/lib/server/pg/schema";
import { fileSpec, type FileKind, type Module } from "@/lib/import/contract";
import type { Member } from "@/lib/server/session";
import {
  accountsCsv,
  categoriesCsv,
  debtsCsv,
  feeConfigCsv,
  attendanceConfigCsv,
  movementsCsv,
  feePeopleCsv,
  feeRecordsCsv,
  paymentMethodsCsv,
  type AccountExport,
  type CategoryExport,
  type DebtExport,
  type FeePersonExport,
  type FeeRecordExport,
  type PaymentMethodExport,
  controlsCsv,
  divisionsCsv,
  entriesCsv,
  familiesCsv,
  functionsCsv,
  itemsCsv,
  lifeCsv,
  youthAttendanceCsv,
  adultAttendanceCsv,
  lotsCsv,
  peopleCsv,
  relativesCsv,
  sectionsCsv,
  taskEventsCsv,
  tasksCsv,
  taskAreasCsv,
  taskBookingsCsv,
  taskCommentsCsv,
  taskChecksCsv,
  taskOrganizersCsv,
  taskPlanCsv,
  taskSpacesCsv,
  groupIndicatorsCsv,
  groupPlansCsv,
  groupPlanGoalsCsv,
  groupPlanResultsCsv,
  groupPlanVersionsCsv,
  forecastCsv,
  saleItemsCsv,
  trainingCoursesCsv,
  trainingCsv,
  trainingNeedsCsv,
  unitsCsv,
  type DivisionExport,
  type EntryExport,
  type FamilyExport,
  type ExportableKind,
  type FunctionExport,
  type LotExport,
  type PersonExport,
  type RelativeExport,
  type SectionExport,
  type UnitExport,
} from "@/lib/import/export";

// Importação por CSV (006, docs/importacao.md): o estado atual para a pré-visualização e a gravação do envio inteiro
// por `import_batch` (uma transação; o banco confere tudo de novo).

/** O que já está no app, para identificar e comparar as linhas dos CSVs. */
export async function state(db: Db, groupId: string): Promise<ImportState> {
  return run(db, async (sql) => {
    const [
      sections,
      patrols,
      people,
      functions,
      relatives,
      links,
      items,
      statuses,
      periods,
      exclusions,
      events,
      stars,
      notes,
      inventory,
      categories,
      accounts,
      paymentMethods,
      entries,
      quarantined,
      fees,
      debts,
      agreements,
      youthMarks,
      offDays,
      sessions,
      adultMarks,
      attendancePeriods,
      attendanceSettings,
      movements,
      forecast,
      training,
      sales,
    ] = await Promise.all([
      sql`select s.id, s.branch::text as branch, s.name, s.active from public.sections s where s.group_id = ${groupId} order by s.branch, s.name`,
      sql`select p.id, p.section_id as "sectionId", p.name, p.active from public.patrols p
          join public.sections s on s.id = p.section_id where s.group_id = ${groupId} order by p.name`,
      sql`select id, name, nickname, birth_date as birth, branch::text as branch, section_id as "sectionId", patrol_id as "patrolId",
            registration::text as registration, joined_on as joined, promise_date as promise, active,
            case when active then null else left_on end as left, notes, transition_started_on as "transitionStarted",
            (select a.definitive_on from public.associates a where a.id = associate_profile_rows.id) as "definitiveOn"
          from public.associate_profile_rows where group_id = ${groupId}
          union all
          -- quem importa o Financeiro sem ler o Associados: só o que basta para achar a pessoa pelo nome ou pelo id
          select f.id, f.name, null, null, f.branch::text, f.section_id, f.patrol_id, null, null, null, f.active, null, null, null, null
          from public.finance_associate_rows f where f.group_id = ${groupId}
            and not exists (select 1 from public.associates a where a.id = f.id)
          order by name limit 20000`,
      sql`select id, associate_id as "associateId", kind::text as kind, title, section_id as "sectionId", started_on as started,
            ended_on as ended, elected
          from public.associate_functions where group_id = ${groupId} limit 20000`,
      sql`select id, name, associate_id as "associateId", notes from public.relatives where group_id = ${groupId} limit 20000`,
      sql`select id, associate_id as "associateId", relative_id as "relativeId", kinship::text as kinship, kinship_note as "kinshipNote", legal, financial
          from public.relative_links where group_id = ${groupId} limit 40000`,
      sql`select i.id, i.name, i.kind::text as kind, i.directorate::text as directorate, i.value_kind::text as "valueKind",
            i.validity_months as "validityMonths", i.remove_on_leave as "removeOnLeave",
            i.removal_hint as "removalHint", i.removal_url as "removalUrl", i.active,
            (row_number() over (partition by i.directorate order by i.position, i.name))::int as position,
            coalesce((select jsonb_object_agg(a.audience::text, a.initial_status::text) from public.control_item_audiences a where a.item_id = i.id), '{}') as audiences
          from public.control_items i where i.group_id = ${groupId} order by i.directorate, i.position`,
      sql`select associate_id as "associateId", relative_id as "relativeId", item_id as "itemId", status::text as status,
            status_date as "statusDate", valid_until as "validUntil", value_year as year, note
          from public.control_statuses where group_id = ${groupId} limit 100000`,
      sql`select associate_id as "associateId", branch::text as branch, started_on as started, ended_on as ended, place, source
          from public.associate_life_periods where group_id = ${groupId} order by started_on limit 50000`,
      sql`select associate_id as "associateId", started_on as started, ended_on as ended, reason, note
          from public.associate_life_exclusions where group_id = ${groupId} order by started_on limit 50000`,
      sql`select associate_id as "associateId", event_date as date, title, description
          from public.associate_life_events where group_id = ${groupId} order by event_date limit 50000`,
      sql`select associate_id as "associateId", star, branch::text as branch, delivered_on as delivered
          from public.associate_stars where group_id = ${groupId} order by star limit 50000`,
      sql`select id, life_notes from public.associates where group_id = ${groupId} and life_notes is not null limit 20000`,
      sql`select (select count(*)::int from public.inventory_locations where group_id = ${groupId}) as locations,
            (select count(*)::int from public.inventory_materials where group_id = ${groupId}) as materials,
            (select count(*)::int from public.inventory_lots where group_id = ${groupId}) as lots,
            (select count(*)::int from public.inventory_units where group_id = ${groupId}) as units,
            (select count(*)::int from public.inventory_movements where group_id = ${groupId} and channel <> 'importacao')
              + (select count(*)::int from public.entry_sale_items where group_id = ${groupId}) as "appMovements"`,
      sql`select id, code, name, kind::text as kind, active, parent_id as "parentId", position, ledger_code as "ledgerCode",
            sells_items as "sellsItems", donation, transfer
          from public.categories where group_id = ${groupId} order by public.category_code_key(code)`,
      sql`select id, name, active, kind::text as kind, bank, branch, number, opening_balance_cents::int as "openingBalance",
            opening_date as "openingDate", ledger_code as "ledgerCode"
          from public.accounts where group_id = ${groupId} order by name`,
      sql`select m.id, m.name, m.active, a.name as "defaultAccount" from public.payment_methods m
          left join public.accounts a on a.id = m.default_account_id where m.group_id = ${groupId} order by m.name`,
      sql`select e.id, e.entry_date::text as date, a.name as account, e.name, e.total_cents::int as total
          from public.ledger_entries e join public.accounts a on a.id = e.account_id where e.group_id = ${groupId} limit 100000`,
      sql`select name from public.associates_quarantined_names(${groupId}) as name`,
      sql`select jsonb_build_object(
            'settings', (select jsonb_build_object('dueRule', due_rule, 'dueDay', due_day, 'categoryId', category_id)
              from public.fee_settings where group_id = ${groupId}),
            'registration', (select jsonb_build_object('amount', amount_cents, 'expenseCategoryId', expense_category_id,
              'incomeCategoryId', income_category_id) from public.registration_settings where group_id = ${groupId}),
            'years', coalesce((select jsonb_agg(jsonb_build_object('year', year, 'monthly', monthly_cents, 'annualDiscount', annual_discount_pct,
              'annualDeadline', annual_deadline, 'siblingDiscount', sibling_discount_pct, 'siblingFrom', sibling_discount_from) order by year)
              from public.fee_year_settings where group_id = ${groupId}), '[]'),
            'prices', coalesce((select jsonb_agg(jsonb_build_object('associateId', associate_id, 'year', year, 'monthly', monthly_cents, 'reason', reason))
              from public.fee_associate_prices where group_id = ${groupId}), '[]'),
            'exemptions', coalesce((select jsonb_agg(jsonb_build_object('associateId', associate_id, 'year', year, 'reason', reason))
              from public.fee_exemptions where group_id = ${groupId}), '[]'),
            'adultPayers', coalesce((select jsonb_agg(jsonb_build_object('associateId', associate_id, 'year', year))
              from public.fee_adult_payers where group_id = ${groupId}), '[]'),
            'records', coalesce((select jsonb_agg(jsonb_build_object('associateId', r.associate_id, 'year', r.year, 'month', r.month,
              'status', r.status, 'note', r.note, 'debtId', (select d.id from public.debts d where d.fee_record_id = r.id)))
              from public.fee_records r where r.group_id = ${groupId}), '[]')
          ) as fees`,
      sql`select id, associate_id as "associateId", debt_date::text as date, amount_cents::int as amount, description,
            category_id as "categoryId", origin::text as origin, origin_entry_id as "originEntryId",
            (select make_date(r.year, r.month, 1)::text from public.fee_records r where r.id = d.fee_record_id) as "feeMonth"
          from public.debts d where group_id = ${groupId} order by debt_date, created_at limit 100000`,
      sql`select associate_id as "associateId", agreement from public.debt_accounts where group_id = ${groupId} and agreement is not null`,
      sql`select associate_id as "associateId", section_id as "sectionId", day::text as day, mark
          from public.attendance_youth_marks where group_id = ${groupId} order by day limit 200000`,
      sql`select section_id as "sectionId", day::text as day from public.attendance_section_off where group_id = ${groupId} order by day`,
      sql`select id, day::text as day, label, position from public.attendance_sessions where group_id = ${groupId} and day is not null
          order by day, position limit 20000`,
      sql`select m.session_id as "sessionId", m.associate_id as "associateId", m.mark, m.note from public.attendance_adult_marks m
          join public.attendance_sessions s on s.id = m.session_id
          where m.group_id = ${groupId} and s.day is not null limit 200000`,
      sql`select year, starts_on::text as starts, ends_on::text as ends from public.attendance_periods
          where group_id = ${groupId} order by year`,
      sql`select adult_highlight_pct as highlight from public.attendance_settings where group_id = ${groupId}`,
      sql`select associate_id as "associateId", movement_date::text as date, kind::text as kind, reason
          from public.associate_movements where group_id = ${groupId}
          order by associate_id, movement_date, created_at, (kind = 'saida'), id limit 100000`,
      sql`select public.attendance_forecast_export(${groupId}) as forecast`,
      // sem formacao:ver, nulo: a importação da formação avisa em vez de achar que tudo é novo
      sql`select case when public.has_permission(${groupId}, 'formacao:ver') then jsonb_build_object(
            'profiles', coalesce((select jsonb_agg(jsonb_build_object('associateId', associate_id, 'advisorId', advisor_id, 'notes', notes))
              from public.training_profiles where group_id = ${groupId}), '[]'),
            'lines', coalesce((select jsonb_agg(jsonb_build_object('associateId', associate_id, 'line', line, 'branch', branch,
              'completed', completed, 'course', course) order by associate_id, position) from public.training_lines where group_id = ${groupId}), '[]'),
            'needs', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'associateId', n.associate_id, 'line', n.line, 'branch', n.branch,
              'level', n.level, 'title', n.title, 'month', n.month, 'done', n.done, 'doneOn', n.done_on,
              'events', coalesce((select jsonb_agg(jsonb_build_object('id', x.event_id, 'title', c->>'title', 'reviewed', x.reviewed) order by x.position)
                from public.training_need_events x join jsonb_array_elements(y.courses) c on c->>'id' = x.event_id::text where x.need_id = n.id), '[]'))
              order by n.associate_id, n.position) from public.training_needs n where n.group_id = ${groupId}), '[]'),
            'courses', coalesce((select jsonb_agg(jsonb_build_object('id', c->>'id', 'title', c->>'title', 'startsOn', c->>'starts_on',
              'price', c->'price_cents')) from jsonb_array_elements(y.courses) c), '[]'),
            'participations', coalesce((select jsonb_agg(jsonb_build_object('eventId', event_id, 'associateId', associate_id, 'status', status,
              'reason', reason, 'funded', funded)) from public.training_participations where group_id = ${groupId}), '[]')
          ) end as training from (select public.training_year(${groupId}, null) as courses) y`,
      sql`select i.entry_id as "entryId", i.debt_id as "debtId",
            (select o.place from public.entry_splits_in_order(i.entry_id) o where o.id = i.split_id) as split, m.name as material,
            p.path as location, l.variant, l.condition::text as condition, l.expires_on::text as expires,
            l.unit_value_cents::int as "unitValue", i.quantity, i.unit_price_cents::int as price
          from public.entry_sale_items i join public.inventory_lots l on l.id = i.lot_id
          join public.inventory_materials m on m.id = i.material_id join public.inventory_location_paths p on p.id = l.location_id
          where i.group_id = ${groupId} order by coalesce(i.entry_id, i.debt_id), 3, i.position, i.id`,
    ]);
    return {
      sections: [...sections],
      patrols: [...patrols],
      people: [...people],
      functions: [...functions],
      relatives: [...relatives],
      links: [...links],
      items: [...items],
      statuses: [...statuses],
      movements: [...movements],
      life: {
        periods: [...periods],
        exclusions: [...exclusions],
        events: [...events],
        stars: [...stars],
        notes: Object.fromEntries(notes.map((row) => [row.id, row.life_notes])),
      },
      inventory: inventory[0],
      finance: {
        categories: [...categories],
        accounts: [...accounts],
        paymentMethods: [...paymentMethods],
        entries: [...entries],
        fees: fees[0]?.fees,
        debts: [...debts],
        sales: [...sales],
        agreements: Object.fromEntries(agreements.map((row) => [row.associateId, row.agreement])),
      },
      quarantined: quarantined.map((row) => row.name),
      attendance: {
        youth: [...youthMarks],
        off: [...offDays],
        sessions: [...sessions],
        adult: [...adultMarks],
        periods: [...attendancePeriods],
        highlight: attendanceSettings[0]?.highlight ?? null,
      },
      forecast: forecast[0]?.forecast ?? undefined,
      training: training[0]?.training ?? undefined,
    } as unknown as ImportState;
  });
}

/** Ações para acoes-eventos.csv e acoes.csv (só para quem edita as Ações). */
export async function tasksState(db: Db, groupId: string): Promise<StateTasks> {
  const [plans, organizers, areas, adults, indicators, events, tasks, codes, aliases, extras] = await Promise.all([
    taskCatalog.plans(db, groupId),
    taskCatalog.organizers(db, groupId),
    taskCatalog.areas(db, groupId),
    taskCatalog.adults(db, groupId),
    rows<{ codes: string[]; merged: Record<string, string>; plan: StateGroupPlan }>(
      db,
      (sql) => sql`
      select array(select code from public.group_indicators where group_id = ${groupId} order by code) as codes,
        (select coalesce(jsonb_object_agg(code, merged_into), '{}') from public.group_indicators
          where group_id = ${groupId} and merged_into is not null) as merged, jsonb_build_object(
        'indicators', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'area', area, 'text', text, 'priority', priority,
          'edition', edition, 'active', active) order by code) from public.group_indicators where group_id = ${groupId} and merged_into is null), '[]'),
        'plans', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'startYear', p.year, 'status', p.status,
          'indicators', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'area', i.area, 'text', i.text, 'answer', i.answer,
            'situation', i.situation) order by i.code) from public.group_plan_indicators i where i.plan_id = p.id), '[]'),
          'goals', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'statement', g.statement, 'outcome', g.outcome,
            'dueYear', g.due_year, 'verification', g.verification, 'continues', g.continues_id,
            'results', coalesce((select jsonb_agg(jsonb_build_object('date', r.noted_on, 'result', r.result, 'comment', r.comment) order by r.noted_on)
              from public.group_plan_goal_results r where r.goal_id = g.id), '[]'),
            'area', (select a.short from public.task_areas a where a.id = g.area_id),
            'codes', (select jsonb_agg(x.code order by x.code) from public.group_plan_goal_indicators x where x.goal_id = g.id))
            order by g.position, g.id) from public.group_plan_goals g where g.plan_id = p.id), '[]'),
          'versions', coalesce((select jsonb_agg(jsonb_build_object('number', v.number, 'label', v.label,
            'createdAt', to_char(v.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), 'content', v.content) order by v.number)
            from public.group_plan_versions v where v.plan_id = p.id), '[]'))
          order by p.year) from public.task_plans p where p.group_id = ${groupId}), '[]')) as plan`,
    ),
    taskEvents.list(db, groupId),
    taskList.list(db, groupId),
    rows<{ id: string; import_code: string; event: boolean }>(
      db,
      (sql) => sql`
      select id, import_code, false as event from public.tasks where group_id = ${groupId} and import_code is not null
      union all
      select id, import_code, true from public.task_events where group_id = ${groupId} and import_code is not null`,
    ),
    rows<{ source_key: string; source: string; refs: Json; pending: boolean }>(
      db,
      (sql) => sql`
      select source_key, source, refs, pending from public.task_responsible_aliases where group_id = ${groupId}
      order by source`,
    ),
    rows<{
      extra: StateTasksExtra;
      events: Record<string, Json>;
      pending: Record<string, string[]>;
      continues: Record<string, string>;
    }>(
      db,
      (sql) => sql`
      select jsonb_build_object(
        'plans', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'year', year, 'title', title, 'startsOn', starts_on,
          'status', status, 'notes', notes) order by year) from public.task_plans where group_id = ${groupId}), '[]'),
        'months', coalesce((select jsonb_agg(jsonb_build_object('year', p.year, 'month', m.month, 'serviceSectionId', m.service_section_id,
          'notes', m.notes, 'superSaturday', m.super_saturday, 'places', m.places) order by m.month) from (
            -- um mês pode ter só os locais dos sábados, sem linha em task_plan_months
            select coalesce(m.plan_id, s.plan_id) as plan_id, coalesce(m.month, s.month) as month, m.service_section_id, m.notes,
              m.super_saturday, coalesce(s.places, '{}') as places
            from (select * from public.task_plan_months where group_id = ${groupId}) m
            full join (select plan_id, date_trunc('month', saturday)::date as month, jsonb_object_agg(saturday, place) as places
              from public.task_plan_saturdays where group_id = ${groupId} group by 1, 2) s on s.plan_id = m.plan_id and s.month = m.month
          ) m join public.task_plans p on p.id = m.plan_id), '[]'),
        'organizers', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'short', short, 'external', external,
          'commemorative', commemorative, 'courses', courses) order by position, name) from public.task_organizers where group_id = ${groupId}), '[]'),
        'areas', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'short', a.short, 'name', a.name, 'color', a.color,
          'sectionId', a.section_id, 'membersFrom', a.members_from, 'memberOrder', a.member_order, 'directorates', a.control_directorates, 'alerts', a.home_alert_modules,
          'members', coalesce((select jsonb_agg(m.associate_id order by m.position, m.associate_id) from public.task_area_members m where m.area_id = a.id), '[]'))
          order by a.position, a.short) from public.task_areas a where a.group_id = ${groupId}), '[]'),
        'spaces', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'needsRequest', needs_request, 'requestUrl', request_url)
          order by position, name) from public.task_spaces where group_id = ${groupId}), '[]'),
        'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'spaceId', space_id, 'date', booked_on,
          'startsAt', to_char(starts_at, 'HH24:MI'), 'endsAt', to_char(ends_at, 'HH24:MI'), 'eventId', event_id, 'sectionId', section_id,
          'areaId', area_id, 'status', status, 'notes', notes) order by booked_on, starts_at nulls first, id)
          from public.task_space_bookings where group_id = ${groupId}), '[]'),
        'comments', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'taskId', task_id, 'eventId', event_id, 'parentId', parent_id,
          'associateId', author_associate_id, 'body', body,
          'createdAt', to_char(created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS'),
          'editedAt', to_char(edited_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SS')) order by created_at, id)
          from public.task_comments where group_id = ${groupId}), '[]'),
        'checks', coalesce((select jsonb_agg(jsonb_build_object('taskId', task_id, 'period', period, 'stageId', stage_id,
          'sectionId', section_id, 'associateId', associate_id, 'value', value, 'doneOn', done_on, 'note', note)
          order by task_id, period nulls first, stage_id, section_id nulls first, associate_id)
          from public.task_checks where group_id = ${groupId}), '[]')
      ) as extra,
      coalesce((select jsonb_object_agg(e.id, jsonb_build_object(
        'parts', coalesce((select jsonb_agg(jsonb_build_object('mode', mode, 'startsOn', starts_on, 'endsOn', ends_on, 'location', nullif(location, ''))
          order by starts_on, position) from public.task_event_parts where event_id = e.id), '[]'),
        'alternatives', coalesce((select jsonb_agg(jsonb_build_object('startsOn', starts_on, 'endsOn', ends_on) order by starts_on)
          from public.task_event_alternatives where event_id = e.id), '[]'),
        'pendingFields', coalesce(to_jsonb(e.pending_fields), '[]'), 'outcome', e.outcome, 'color', e.color, 'holiday', e.holiday, 'continues', e.continues_id))
        from public.task_events e where e.group_id = ${groupId}), '{}') as events,
      coalesce((select jsonb_object_agg(t.id, coalesce(t.pending_fields, '{}')) from public.tasks t where t.group_id = ${groupId}), '{}') as pending,
      coalesce((select jsonb_object_agg(t.id, t.continues_id) from public.tasks t where t.group_id = ${groupId} and t.continues_id is not null), '{}') as continues`,
    ),
  ]);
  const eventExtra = (extras[0]?.events ?? {}) as Record<string, Partial<StateTaskEvent>>;
  const taskPending = extras[0]?.pending ?? {};
  const codeOf = new Map(codes.map((c) => [c.id, c.import_code]));
  const refOf = (r: { area_id?: string; associate_id?: string; service?: boolean }) =>
    r.service ? SERVICE_REF : r.area_id ? `r:${r.area_id}` : `a:${r.associate_id}`;
  return {
    plans: plans.map((p) => ({ id: p.id, year: p.year })),
    organizers: organizers.map((o) => ({ id: o.id, name: o.name, short: o.short })),
    areas: areas.map((a) => ({ id: a.id, short: a.short, name: a.name })),
    adults: adults.map((a) => ({ id: a.id, name: a.name, nickname: a.nickname, active: a.active })),
    indicators: indicators[0]?.codes ?? [],
    mergedIndicators: indicators[0]?.merged,
    groupPlan: indicators[0]?.plan,
    events: events.map((e) => ({
      id: e.id,
      year: e.planYear,
      organizer: e.organizerName,
      title: e.title,
      short: e.short,
      startsOn: e.startsOn,
      endsOn: e.endsOn,
      timeText: e.timeText,
      location: e.location,
      theme: e.theme,
      sectionIds: e.sectionIds,
      superSaturday: e.superSaturday,
      registrationUntil: e.registrationUntil,
      link: e.link,
      notes: e.notes,
      importCode: codeOf.get(e.id) ?? null,
      ...eventExtra[e.id],
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      year: t.planYear,
      kind: t.kind,
      cadence: t.cadence,
      title: t.title,
      short: t.short,
      eventId: t.eventId,
      startsOn: t.startsOn,
      dueOn: t.dueOn,
      dateText: t.dateText,
      eventDateLabel: t.eventDateLabel ?? null,
      months: t.months,
      sectionIds: t.sectionIds,
      remindDays: t.remindDays,
      notes: t.notes,
      responsibles: t.responsibles.map(responsibleRef),
      responsiblePending: t.pendingFields.includes("responsavel"),
      importCode: codeOf.get(t.id) ?? null,
      unit: t.unit,
      groupLine: t.groupLine,
      stages: t.stages,
      people: t.people.map((p) => p.associateId),
      dueKind: t.dueKind,
      origins: originsInput(t.origins),
      datePending: (taskPending[t.id] ?? []).includes("data"),
      color: t.color,
      outcome: t.outcome,
      outcomeNote: t.outcomeNote,
      outcomeOn: t.outcomeOn,
      continues: extras[0]?.continues[t.id] ?? null,
    })),
    aliases: aliases.map((a) => ({
      key: a.source_key,
      source: a.source,
      refs: (a.refs as { area_id?: string; associate_id?: string; service?: boolean }[]).map(refOf),
      pending: a.pending,
    })),
    extra: extras[0]?.extra,
  };
}

export type BatchResult = Record<string, Record<string, number>>;

/**
 * Grava os arquivos planejados (só as linhas novas e alteradas), na ordem do plano; os vínculos de responsáveis das
 * Ações escolhidos na prévia vão no mesmo lote, logo antes de `acoes`: depois das pessoas e áreas do mesmo envio,
 * que eles podem citar (carga completa num banco vazio).
 */
export async function save(
  db: Db,
  groupId: string,
  files: PlannedFile[],
  responsibleAliases: ResponsibleAliasRow[] = [],
): Promise<BatchResult> {
  const payload = batchPayload(files, responsibleAliases);
  if (!payload.length) return {};
  const data = await rpc(db, "import_batch", { p_group_id: groupId, p_files: payload as Json });
  return (data ?? {}) as BatchResult;
}

/** Linhas para "Baixar dados atuais" de pessoas.csv. */
export async function exportPeople(db: Db, groupId: string) {
  return rows<PersonExport>(
    db,
    (sql) => sql`
    select r.id, r.name, r.nickname, r.birth_date, r.branch::text as branch, r.section, r.patrol, r.registration::text as registration,
      r.joined_on, r.promise_date, r.active, r.left_on, r.notes, r.transition_started_on,
      (select a.definitive_on from public.associates a where a.id = r.id) as definitive_on,
      case when not r.active then (select m.reason from public.associate_movements m where m.associate_id = r.id and m.kind = 'saida'
        order by m.movement_date desc, m.created_at desc limit 1) end as left_reason
    from public.associate_profile_rows r where r.group_id = ${groupId} order by r.name limit 20000`,
  );
}

/** Linhas para "Baixar dados atuais" de secoes.csv. */
export async function exportSections(db: Db, groupId: string) {
  return rows<SectionExport>(
    db,
    (sql) => sql`
    select s.branch as branch, s.name as section, null::text as patrol, s.active from public.sections s where s.group_id = ${groupId}
    union all
    select s.branch, s.name, p.name, p.active from public.patrols p join public.sections s on s.id = p.section_id where s.group_id = ${groupId}
    order by 1, 2, 3 nulls first`,
  );
}

/** Linhas para "Baixar dados atuais" de funcoes.csv. */
export async function exportFunctions(db: Db, groupId: string) {
  return rows<FunctionExport>(
    db,
    (sql) => sql`
    select a.id as person_id, a.name as person, a.birth_date, f.kind::text as kind, f.title, s.name as section, f.started_on, f.ended_on, f.elected
    from public.associate_functions f join public.associates a on a.id = f.associate_id left join public.sections s on s.id = f.section_id
    where f.group_id = ${groupId} order by a.name, f.started_on nulls first limit 20000`,
  );
}

/** Linhas para "Baixar dados atuais" de responsaveis.csv. */
export async function exportRelatives(db: Db, groupId: string) {
  return rows<RelativeExport>(
    db,
    (sql) => sql`
    select a.id as youth_id, a.name as youth, a.birth_date as youth_birth, r.name as relative, l.kinship::text as kinship, l.kinship_note,
      l.legal, l.financial, ra.name as relative_associate, r.notes
    from public.relative_links l join public.associates a on a.id = l.associate_id join public.relatives r on r.id = l.relative_id
    left join public.associates ra on ra.id = r.associate_id
    where l.group_id = ${groupId} order by a.name, l.position limit 40000`,
  );
}

/**
 * Linhas para "Baixar dados atuais" de inventario-lotes.csv: os lotes com saldo; as contagens de cada material e
 * divisão vão na primeira linha do par; o par só com contagens ou só com ordem sai numa linha de quantidade 0; e o
 * material de lote sem nada disso sai sem divisão (só o cadastro).
 */
export async function exportLots(db: Db, groupId: string) {
  return rows<LotExport>(
    db,
    (sql) => sql`
    with counts as (
      select material_id, location_id, jsonb_object_agg(year::text, quantity) as counts
      from public.inventory_counts where group_id = ${groupId} group by material_id, location_id
    ), positions as (
      select material_id, location_id, position + 1 as position from public.inventory_material_positions where group_id = ${groupId}
    ), lots as (
      select l.material_id, l.location_id, l.quantity, l.condition::text as condition, l.expires_on, l.unit_value_cents, l.variant, l.notes,
        l.for_sale, l.sale_price_cents, l.acquired_on, l.origin::text as origin, l.supplier, l.invoice,
        row_number() over (partition by l.material_id, l.location_id order by l.quantity desc, l.condition, l.expires_on nulls last,
          l.unit_value_cents desc nulls last, l.variant nulls first, l.for_sale, l.created_at, l.id) as n
      from public.inventory_lots l where l.group_id = ${groupId} and l.quantity > 0
    ), pairs as (
      select material_id, location_id, quantity, condition, expires_on, unit_value_cents, variant, notes, for_sale, sale_price_cents,
        acquired_on, origin, supplier, invoice, n from lots
      union all
      select x.material_id, x.location_id, 0, null, null, null, null, null, false, null, null, 'nao_informada', null, null, 1
      from (select material_id, location_id from counts union select material_id, location_id from positions) x
      where not exists (select 1 from lots where lots.material_id = x.material_id and lots.location_id = x.location_id)
    ), loose as (
      select m.id as material_id from public.inventory_materials m
      where m.group_id = ${groupId} and m.tracking = 'lot' and not exists (select 1 from pairs where pairs.material_id = m.id)
    )
    select p.path as location, f.code as family_code, f.name as family, m.name as material, m.description as material_description,
      m.consumable, m.minimum_quantity as minimum, x.quantity, x.condition, x.expires_on, x.unit_value_cents, x.variant, x.notes,
      case when x.n = 1 then c.counts end as counts, x.for_sale, x.sale_price_cents, x.acquired_on, x.origin, x.supplier, x.invoice,
      o.position, m.active as material_active, p.sort_key, x.n
    from pairs x join public.inventory_materials m on m.id = x.material_id join public.inventory_location_paths p on p.id = x.location_id
    left join public.inventory_families f on f.id = m.family_id
    left join counts c on c.material_id = x.material_id and c.location_id = x.location_id
    left join positions o on o.material_id = x.material_id and o.location_id = x.location_id
    where m.tracking = 'lot'
    union all
    select null, f.code, f.name, m.name, m.description, m.consumable, m.minimum_quantity, 0, null, null, null, null, null, null, false,
      null, null, 'nao_informada', null, null, null, m.active, null, null
    from loose join public.inventory_materials m on m.id = loose.material_id left join public.inventory_families f on f.id = m.family_id
    order by sort_key nulls last, position nulls last, material, n nulls last limit 50000`,
  );
}

/** Linhas para "Baixar dados atuais" de inventario-pecas.csv (peças não baixadas). */
export async function exportUnits(db: Db, groupId: string) {
  return rows<UnitExport>(
    db,
    (sql) => sql`
    select u.tag, u.legacy_code, m.name as material, f.code as family_code, f.name as family, p.path as location, u.condition::text as condition,
      u.description, u.unit_value_cents, u.notes, u.acquired_on, u.origin::text as origin, u.supplier, u.invoice,
      o.position + 1 as position, m.active as material_active
    from public.inventory_units u join public.inventory_materials m on m.id = u.material_id join public.inventory_location_paths p on p.id = u.location_id
    left join public.inventory_families f on f.id = m.family_id
    left join public.inventory_material_positions o on o.material_id = u.material_id and o.location_id = u.location_id
    where u.group_id = ${groupId} and u.written_off_at is null
    order by u.tag nulls last, u.legacy_code limit 50000`,
  );
}

/** Linhas para "Baixar dados atuais" de inventario-familias.csv. */
export async function exportFamilies(db: Db, groupId: string) {
  return rows<FamilyExport>(
    db,
    (sql) => sql`
    select code, name, active from public.inventory_families where group_id = ${groupId} order by code nulls last, name`,
  );
}

/** Linhas para "Baixar dados atuais" de inventario-divisoes.csv, na ordem da tela. */
export async function exportDivisions(db: Db, groupId: string) {
  return rows<DivisionExport>(
    db,
    (sql) => sql`
    select p.path, l.description, l.active, l.color from public.inventory_location_paths p join public.inventory_locations l on l.id = p.id
    where p.group_id = ${groupId} order by p.sort_key`,
  );
}

export async function exportCategories(db: Db, groupId: string) {
  return rows<CategoryExport>(
    db,
    (sql) => sql`
    select code, name, ledger_code, sells_items, donation, active from public.categories
    where group_id = ${groupId} and parent_id is not null order by public.category_code_key(code)`,
  );
}

export async function exportAccounts(db: Db, groupId: string) {
  return rows<AccountExport>(
    db,
    (sql) => sql`
    select name, kind::text as kind, bank, branch, number, opening_balance_cents::int as opening_balance_cents,
      opening_date::text as opening_date, ledger_code, active
    from public.accounts where group_id = ${groupId} order by name`,
  );
}

export async function exportPaymentMethods(db: Db, groupId: string) {
  return rows<PaymentMethodExport>(
    db,
    (sql) => sql`
    select m.name, a.name as default_account, m.active from public.payment_methods m
    left join public.accounts a on a.id = m.default_account_id where m.group_id = ${groupId} order by m.name`,
  );
}

export async function exportFeePeople(db: Db, groupId: string) {
  return rows<FeePersonExport>(
    db,
    (sql) => sql`
    with keys as (
      select associate_id, year from public.fee_associate_prices where group_id = ${groupId}
      union select associate_id, year from public.fee_exemptions where group_id = ${groupId}
      union select associate_id, year from public.fee_adult_payers where group_id = ${groupId}
    )
    select x.id as person_id, x.name as person, b.birth_date::text as birth_date, k.year, p.monthly_cents::int as price_cents, p.reason as price_reason, e.reason as exemption,
      (ap.associate_id is not null) as adult_pays
    from keys k join public.finance_associate_rows x on x.id = k.associate_id
    left join public.associates b on b.id = x.id
    left join public.fee_associate_prices p on p.associate_id = k.associate_id and p.year = k.year
    left join public.fee_exemptions e on e.associate_id = k.associate_id and e.year = k.year
    left join public.fee_adult_payers ap on ap.associate_id = k.associate_id and ap.year = k.year
    order by k.year, x.name, x.id`,
  );
}

export async function exportFeeRecords(db: Db, groupId: string) {
  return rows<FeeRecordExport>(
    db,
    (sql) => sql`
    select x.id as person_id, x.name as person, b.birth_date::text as birth_date, r.year, r.month,
      case when exists (select 1 from public.debts d where d.fee_record_id = r.id) then 'nao_pago' else r.status::text end as status, r.note
    from public.fee_records r join public.finance_associate_rows x on x.id = r.associate_id
    left join public.associates b on b.id = x.id
    where r.group_id = ${groupId} order by r.year, x.name, x.id, r.month limit 100000`,
  );
}

export async function exportDebts(db: Db, groupId: string) {
  return rows<DebtExport>(
    db,
    (sql) => sql`
    select d.id, x.id as person_id, x.name as person, b.birth_date::text as birth_date, d.debt_date::text as debt_date, c.code as category_code, d.amount_cents::int as amount_cents,
      d.description, (select make_date(r.year, r.month, 1)::text from public.fee_records r where r.id = d.fee_record_id) as fee_month,
      case when row_number() over (partition by d.associate_id order by d.debt_date, d.created_at, d.id) = 1 then da.agreement end as agreement
    from public.debts d join public.finance_associate_rows x on x.id = d.associate_id
    left join public.associates b on b.id = x.id join public.categories c on c.id = d.category_id
    left join public.debt_accounts da on da.associate_id = d.associate_id
    where d.group_id = ${groupId} and d.origin_entry_id is null order by d.debt_date, d.created_at, d.id limit 100000`,
  );
}

/**
 * Linhas para "Baixar dados atuais" de lancamentos.csv: um rateio (ou linha de dívida) por linha, do mais antigo ao
 * mais novo.
 */
export async function exportEntries(db: Db, groupId: string) {
  return rows<EntryExport>(
    db,
    (sql) => sql`
    with lines as (
      select s.entry_id, 0 as kind_order, s.created_at, s.id, s.amount_cents, s.category_id, s.description, s.associate_id,
        coalesce('NF ' || i.number, s.document) as document, (i.id is not null or s.document_filed) as document_filed,
        false as is_debt, null::uuid as debt_id, s.debt_id as pays_debt,
        (select array_agg(make_date(r.year, r.month, 1)::text order by r.year, r.month)
          from public.fee_record_splits f join public.fee_records r on r.id = f.fee_record_id
          where f.split_id = s.id and not exists (select 1 from public.debts d where d.fee_record_id = r.id)) as fee_months
      from public.entry_splits s left join public.revenue_invoices i on i.id = s.revenue_invoice_id
      union all
      select d.origin_entry_id, 1, d.created_at, d.id, d.amount_cents, d.category_id, d.description, d.associate_id,
        null, false, true, d.id, null, null
      from public.debts d where d.group_id = ${groupId} and d.origin_entry_id is not null
    )
    select e.id as entry_id, e.entry_date::text as entry_date, e.name, a.name as account, p.name as payment_method,
      l.document, l.document_filed, l.amount_cents::int as amount_cents, c.code as category_code, c.name as category_name,
      l.description, x.name as associate, e.notes, count(*) over (partition by e.id)::int as split_count,
      l.associate_id, l.is_debt, l.debt_id, l.pays_debt, l.fee_months
    from lines l join public.ledger_entries e on e.id = l.entry_id join public.accounts a on a.id = e.account_id
    join public.payment_methods p on p.id = e.payment_method_id join public.categories c on c.id = l.category_id
    left join public.finance_associate_rows x on x.id = l.associate_id
    where e.group_id = ${groupId}
    -- Só dados que voltam iguais (os ids dos rateios e o created_at não voltam): a mesma ordem depois de importar.
    order by e.entry_date, e.id, l.kind_order, public.category_code_key(c.code), l.amount_cents desc, l.description, l.associate_id
    limit 100000`,
  );
}

/** Fonte da exportação: o estado lido uma vez só, mesmo quando vários arquivos o usam (ZIP). */
export class ExportSource {
  private stateLoad?: Promise<ImportState>;
  private tasksLoad?: Promise<StateTasks>;
  constructor(
    readonly db: Db,
    readonly groupId: string,
  ) {}
  state() {
    return (this.stateLoad ??= state(this.db, this.groupId));
  }
  tasks() {
    return (this.tasksLoad ??= tasksState(this.db, this.groupId));
  }
  async extra(): Promise<StateTasksExtra> {
    return (await this.tasks()).extra!;
  }
}

/** CSV de "Dados atuais" de um arquivo do contrato (mesmo formato da importação). */
export function exportCsv(source: ExportSource, kind: ExportableKind): Promise<string> {
  return EXPORTERS[kind](source);
}

type Exporter = (source: ExportSource) => Promise<string>;

const EXPORTERS: Record<ExportableKind, Exporter> = {
  secoes: async ({ db, groupId }) => sectionsCsv(await exportSections(db, groupId)),
  "itens-controle": async (source) => itemsCsv(await source.state()),
  pessoas: async ({ db, groupId }) => peopleCsv(await exportPeople(db, groupId)),
  funcoes: async ({ db, groupId }) => functionsCsv(await exportFunctions(db, groupId)),
  responsaveis: async ({ db, groupId }) => relativesCsv(await exportRelatives(db, groupId)),
  controle: async (source) => controlsCsv(await source.state()),
  "vida-escoteira": async (source) => lifeCsv(await source.state()),
  "frequencia-jovens": async (source) => youthAttendanceCsv(await source.state()),
  "frequencia-adultos": async (source) => adultAttendanceCsv(await source.state()),
  "frequencia-config": async (source) => attendanceConfigCsv(await source.state()),
  movimentacoes: async (source) => movementsCsv(await source.state()),
  "inventario-familias": async ({ db, groupId }) => familiesCsv(await exportFamilies(db, groupId)),
  "inventario-divisoes": async ({ db, groupId }) => divisionsCsv(await exportDivisions(db, groupId)),
  "inventario-lotes": async ({ db, groupId }) => lotsCsv(await exportLots(db, groupId)),
  "inventario-pecas": async ({ db, groupId }) => unitsCsv(await exportUnits(db, groupId)),
  rubricas: async ({ db, groupId }) => categoriesCsv(await exportCategories(db, groupId)),
  contas: async ({ db, groupId }) => accountsCsv(await exportAccounts(db, groupId)),
  "formas-pagamento": async ({ db, groupId }) => paymentMethodsCsv(await exportPaymentMethods(db, groupId)),
  "mensalidades-config": async (source) => {
    const finance = (await source.state()).finance;
    const fees = finance.fees ?? {
      settings: null,
      years: [],
      prices: [],
      exemptions: [],
      adultPayers: [],
      records: [],
    };
    const code = (id: string | null | undefined) => finance.categories.find((entry) => entry.id === id)?.code ?? null;
    return feeConfigCsv(fees, code(fees.settings?.categoryId), {
      expense: code(fees.registration?.expenseCategoryId),
      income: code(fees.registration?.incomeCategoryId),
    });
  },
  "mensalidades-associados": async ({ db, groupId }) => feePeopleCsv(await exportFeePeople(db, groupId)),
  mensalidades: async ({ db, groupId }) => feeRecordsCsv(await exportFeeRecords(db, groupId)),
  dividas: async ({ db, groupId }) => debtsCsv(await exportDebts(db, groupId)),
  lancamentos: async ({ db, groupId }) => entriesCsv(await exportEntries(db, groupId)),
  "lojinha-vendas": async (source) => saleItemsCsv((await source.state()).finance),
  "frequencia-previsao": async (source) => forecastCsv(await source.state()),
  formacao: async (source) => trainingCsv(await source.state()),
  "formacao-necessidades": async (source) => trainingNeedsCsv(await source.state()),
  "formacao-cursos": async (source) => trainingCoursesCsv(await source.state()),
  indicadores: async (source) => groupIndicatorsCsv((await source.tasks()).groupPlan ?? EMPTY_GROUP_PLAN),
  "plano-de-grupo": async (source) => groupPlansCsv((await source.tasks()).groupPlan ?? EMPTY_GROUP_PLAN),
  "plano-metas": async (source) => groupPlanGoalsCsv((await source.tasks()).groupPlan ?? EMPTY_GROUP_PLAN),
  "plano-resultados": async (source) => groupPlanResultsCsv((await source.tasks()).groupPlan ?? EMPTY_GROUP_PLAN),
  "plano-versoes": async (source) => {
    const { groupPlan, areas } = await source.tasks();
    return groupPlanVersionsCsv(groupPlan ?? EMPTY_GROUP_PLAN, areas);
  },
  "acoes-eventos": async (source) => taskEventsCsv(await source.tasks(), (await source.state()).sections),
  acoes: async (source) => tasksCsv(await source.tasks(), (await source.state()).sections),
  "acoes-plano": async (source) => taskPlanCsv(await source.extra(), (await source.state()).sections),
  "acoes-orgaos": async (source) => taskOrganizersCsv(await source.extra()),
  "acoes-areas": async (source) =>
    taskAreasCsv(await source.extra(), await source.tasks(), (await source.state()).sections),
  "acoes-espacos": async (source) => taskSpacesCsv(await source.extra()),
  "acoes-acompanhamento": async (source) =>
    taskChecksCsv(
      await source.extra(),
      await source.tasks(),
      (await source.state()).sections,
      (await source.state()).people,
    ),
  "acoes-reservas": async (source) =>
    taskBookingsCsv(await source.extra(), await source.tasks(), (await source.state()).sections),
  "acoes-comentarios": async (source) =>
    taskCommentsCsv(await source.extra(), await source.tasks(), (await source.state()).people),
};

/** As mesmas de `can_import_tasks`: a planilha cria e muda ações, eventos, plano, áreas e órgãos, já revisados. */
const IMPORT_TASKS = [
  "acoes:editar-acoes",
  "acoes:editar-eventos",
  "acoes:revisar-acoes",
  "acoes:planejar",
  "acoes:configurar",
  "espacos:configurar",
  "espacos:reservar-para-todos",
] as const;

/** Importar exige a permissão e poder gravar no módulo do arquivo; `import_batch` confere as duas. */
export function canImport(member: Member, module: Module) {
  if (!member.can("dados:importar")) return false;
  return module === "inventario"
    ? canImportInventory(member)
    : module === "financeiro"
      ? canImportFinance(member)
      : module === "acoes"
        ? IMPORT_TASKS.every(member.can)
        : canImportAssociates(member);
}

/** Baixar é permissão à parte de ver: o arquivo sai do Gestão com tudo o que a pessoa lê, dados de menores inclusive. */
export function canExport(member: Member, module: Module) {
  if (!member.can("dados:exportar")) return false;
  return module === "inventario"
    ? member.can("inventario:ver")
    : module === "financeiro"
      ? canExportFinance(member)
      : module === "acoes"
        ? member.can("acoes:ver")
        : canExportAssociates(member);
}

/** Arquivo que pede mais do que o módulo dele (`FileSpec.needs`): formação, previsão, itens vendidos. */
export function canImportFile(member: Member, kind: FileKind) {
  const spec = fileSpec(kind);
  return canImport(member, spec.module) && (spec.needs?.import ?? []).every(member.can);
}

export function canExportFile(member: Member, kind: FileKind) {
  const spec = fileSpec(kind);
  return canExport(member, spec.module) && (spec.needs?.export ?? []).every(member.can);
}
