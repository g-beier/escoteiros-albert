-- Projeta o tema atual do evento no acompanhamento e o inclui na busca de ações.
create or replace view public.task_rows with (security_invoker = true) as
 SELECT t.id,
    t.group_id,
    t.plan_id,
    p.year AS plan_year,
    t.kind,
    t.cadence,
    t.title,
    t.short,
    t.event_id,
    e.title AS event_title,
    e.short AS event_short,
    e.starts_on AS event_starts_on,
    e.ends_on AS event_ends_on,
    e.registration_until AS event_registration_until,
    e.organizer_id AS event_organizer_id,
    t.starts_on,
    t.due_on,
    t.date_text,
    t.months,
    t.remind_days,
    t.notes,
    t."position",
    t.created_by,
    t.created_at,
    t.updated_at,
    r.responsibles,
    t.unit,
    t.group_line,
    t.due_kind,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on) ORDER BY s."position") AS jsonb_agg
           FROM task_stages s
          WHERE s.task_id = t.id), '[]'::jsonb) AS stages,
    task_people_json(t.id) AS people,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) ORDER BY o."position") AS jsonb_agg
           FROM task_origins o
          WHERE o.task_id = t.id), '[]'::jsonb) AS origins,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM task_sections s
          WHERE s.task_id = t.id), '{}'::uuid[]) AS section_ids,
    task_is_mine(t.id) AS mine,
    inventory_search_normalize(concat_ws(' '::text, t.title, t.short, e.title, e.short, e.theme, t.notes, ( SELECT string_agg(concat_ws(' '::text, x.value ->> 'label'::text, x.value ->> 'name'::text), ' '::text) AS string_agg
           FROM jsonb_array_elements(r.responsibles) x(value)))) AS search_text,
    t.pending_fields,
    COALESCE(e.pending_fields, '{}'::text[]) AS event_pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM task_event_alternatives a
          WHERE a.event_id = e.id), '[]'::jsonb) AS event_alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM task_event_parts p_1
          WHERE p_1.event_id = e.id), '[]'::jsonb) AS event_parts,
    t.review_status,
    e.theme AS event_theme
   FROM tasks t
     JOIN task_plans p ON p.id = t.plan_id
     LEFT JOIN task_events e ON e.id = t.event_id
     CROSS JOIN LATERAL ( SELECT task_responsibles_json(t.id) AS responsibles) r;
