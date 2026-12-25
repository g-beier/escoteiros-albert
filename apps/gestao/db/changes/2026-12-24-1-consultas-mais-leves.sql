-- Consultas mais leves (2026-12-24): lançamentos e rateios sem função chamada linha a linha, pessoas das ações montadas de
-- uma vez e, no histórico, autor e quarentena calculados uma vez por consulta. Só muda o plano: colunas e resultados são os mesmos.
-- Idempotente; o schema.sql já traz o mesmo. Aplicar como dono: local `psql -f`, Azure
-- `node scripts/maintenance.mjs apply <arquivo>`.
begin;

CREATE OR REPLACE FUNCTION public.entry_bank_moment(p_entry_id uuid) RETURNS TABLE(bank_time time without time zone, bank_seq bigint)
    LANGUAGE sql STABLE ROWS 1
    AS $$
  -- sem `SET search_path` de propósito: com ele o Postgres não embute a função na view e a chama linha a linha
  -- hora e ordem no extrato da linha mais antiga vinculada ao lançamento (nada quando não está conciliado)
  select l.line_time, l.seq
  from public.reconciliation_links rl
  join public.statement_lines l on l.id = rl.statement_line_id
  where rl.ledger_entry_id = p_entry_id
  order by l.line_date, l.line_time nulls last, l.seq
  limit 1;
$$;

CREATE OR REPLACE FUNCTION public.inventory_search_normalize(p_text text) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$
  -- sem `SET search_path` de propósito: assim o Postgres embute a expressão em vez de chamar a função linha a linha
  select lower(translate(coalesce(p_text, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
    'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'));
$$;

CREATE OR REPLACE VIEW public.entry_split_rows WITH (security_invoker='true') AS
 SELECT s.id AS split_id,
    e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.name AS entry_name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    COALESCE(( SELECT ('NF '::text || i.number)
           FROM public.revenue_invoices i
          WHERE (i.id = s.revenue_invoice_id)), s.document) AS document,
    ((s.revenue_invoice_id IS NOT NULL) OR s.document_filed) AS document_filed,
    e.total_cents AS entry_total_cents,
    s.amount_cents,
    s.description,
    s.category_id,
    c.code AS category_code,
    c.name AS category_name,
    c.kind AS category_kind,
    c.ledger_code AS category_ledger_code,
    s.associate_id,
    a.name AS associate_name,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, s.description, array_to_string(x.external_ids, ' '::text), e.notes, a.name) AS search_text,
    e.review_status,
    s.revenue_invoice_id,
    b.bank_time,
    b.bank_seq
   FROM (((((((public.entry_splits s
     JOIN public.ledger_entries e ON ((e.id = s.entry_id)))
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     JOIN public.categories c ON ((c.id = s.category_id)))
     LEFT JOIN public.associates a ON ((a.id = s.associate_id)))
     LEFT JOIN LATERAL ( SELECT COALESCE(array_agg(DISTINCT l.external_id ORDER BY l.external_id) FILTER (WHERE (l.external_id IS NOT NULL)), '{}'::text[]) AS external_ids
           FROM (public.reconciliation_links rl
             JOIN public.statement_lines l ON ((l.id = rl.statement_line_id)))
          WHERE (rl.ledger_entry_id = e.id)) x ON (true))
     LEFT JOIN LATERAL public.entry_bank_moment(e.id) b(bank_time, bank_seq) ON (true));

CREATE OR REPLACE VIEW public.ledger_entry_rows WITH (security_invoker='true') AS
 SELECT e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.created_at,
    e.name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    sp.document,
    COALESCE(sp.document_filed, e.document_filed) AS document_filed,
    e.total_cents,
    sp.split_count,
    COALESCE(sp.category_ids, '{}'::uuid[]) AS category_ids,
    COALESCE(sp.associate_ids, '{}'::uuid[]) AS associate_ids,
    COALESCE(sp.has_split_without_associate, true) AS has_split_without_associate,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, sp.descriptions, array_to_string(x.external_ids, ' '::text), e.notes, sp.associate_names) AS search_text,
    e.review_status,
    b.bank_time,
    b.bank_seq
   FROM (((((public.ledger_entries e
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     LEFT JOIN LATERAL ( SELECT CASE WHEN count(s.document) = count(*) AND min(s.document) = max(s.document) THEN min(s.document) END AS document,
            bool_and(((s.revenue_invoice_id IS NOT NULL) OR s.document_filed)) AS document_filed,
            (count(*))::integer AS split_count,
            array_agg(DISTINCT s.category_id) AS category_ids,
            array_agg(DISTINCT s.associate_id) FILTER (WHERE (s.associate_id IS NOT NULL)) AS associate_ids,
            bool_or((s.associate_id IS NULL)) AS has_split_without_associate,
            string_agg(s.description, ' '::text) AS descriptions,
            string_agg(DISTINCT a.name, ' '::text) AS associate_names
           FROM (public.entry_splits s
             LEFT JOIN public.associates a ON ((a.id = s.associate_id)))
          WHERE (s.entry_id = e.id)) sp ON (true))
     LEFT JOIN LATERAL ( SELECT COALESCE(array_agg(DISTINCT l.external_id ORDER BY l.external_id) FILTER (WHERE (l.external_id IS NOT NULL)), '{}'::text[]) AS external_ids
           FROM (public.reconciliation_links rl
             JOIN public.statement_lines l ON ((l.id = rl.statement_line_id)))
          WHERE (rl.ledger_entry_id = e.id)) x ON (true))
     LEFT JOIN LATERAL public.entry_bank_moment(e.id) b(bank_time, bank_seq) ON (true));

CREATE OR REPLACE FUNCTION public.task_people_rows() RETURNS TABLE(task_id uuid, people jsonb)
    LANGUAGE sql STABLE SECURITY DEFINER
    ROWS 100
    SET search_path TO ''
    AS $$
  select p.task_id, jsonb_agg(jsonb_build_object('associate_id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''))
    order by p.position)
  from public.task_people p join public.associates a on a.id = p.associate_id
  where p.group_id = any((select public.my_group_ids('read_tasks'))::uuid[]) and a.deletion_due_on is null
  group by p.task_id;
$$;
revoke all on function public.task_people_rows() from public;
grant all on function public.task_people_rows() to authenticated;

CREATE OR REPLACE VIEW public.task_rows WITH (security_invoker='true') AS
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
    COALESCE(rs.responsibles, '[]'::jsonb) AS responsibles,
    t.unit,
    t.group_line,
    t.due_kind,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on) ORDER BY s."position") AS jsonb_agg
           FROM public.task_stages s
          WHERE (s.task_id = t.id)), '[]'::jsonb) AS stages,
    COALESCE(pe.people, '[]'::jsonb) AS people,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) ORDER BY o."position") AS jsonb_agg
           FROM public.task_origins o
          WHERE (o.task_id = t.id)), '[]'::jsonb) AS origins,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_sections s
          WHERE (s.task_id = t.id)), '{}'::uuid[]) AS section_ids,
    COALESCE(( SELECT true AS bool
           FROM public.task_responsibles mr
          WHERE ((mr.task_id = t.id) AND ((mr.associate_id = me.associate_id) OR (mr.area_id = ANY (me.areas)) OR (mr.service AND (EXISTS ( SELECT 1
                   FROM (public.task_plan_months pm
                     JOIN public.task_areas ar ON ((ar.section_id = pm.service_section_id)))
                  WHERE ((pm.plan_id = t.plan_id) AND (ar.id = ANY (me.areas))))))))
         LIMIT 1), false) AS mine,
    public.inventory_search_normalize(concat_ws(' '::text, t.title, t.short, e.title, e.short, e.theme, t.notes, ( SELECT string_agg(concat_ws(' '::text, (x.value ->> 'label'::text), (x.value ->> 'name'::text)), ' '::text) AS string_agg
           FROM jsonb_array_elements(rs.responsibles) x(value)))) AS search_text,
    t.pending_fields,
    COALESCE(e.pending_fields, '{}'::text[]) AS event_pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS event_alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS event_parts,
    t.review_status,
    e.theme AS event_theme,
    t.event_date_label,
    e.color AS event_color
   FROM (((((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     LEFT JOIN public.tasks_me() me(group_id, associate_id, areas) ON ((me.group_id = t.group_id)))
     LEFT JOIN public.task_responsibles_rows() rs(task_id, responsibles) ON ((rs.task_id = t.id)))
     LEFT JOIN public.task_people_rows() pe(task_id, people) ON ((pe.task_id = t.id)));
drop function if exists public.task_people_json(uuid);

CREATE OR REPLACE FUNCTION public.audit_log(p_group_id uuid, p_module text, p_entity_type text DEFAULT NULL::text, p_entity_id text DEFAULT NULL::text, p_actor uuid DEFAULT NULL::uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date, p_before bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 50) RETURNS TABLE(id bigint, created_at timestamp with time zone, action text, entity_type text, entity_id text, actor_id uuid, actor_label text, entity_label text, entity_live boolean, item_label text, details jsonb)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $_$
  with page as (
    select e.* from public.audit_events e
    where public.can_read_audit(p_group_id, p_module)
      and e.group_id = p_group_id and public.audit_module(e.action) = p_module
      and (p_entity_type is null or e.entity_type = p_entity_type)
      and (p_entity_id is null or e.entity_id = p_entity_id)
      and (p_actor is null or e.actor_id = p_actor)
      and (p_from is null or e.created_at >= p_from::timestamptz)
      and (p_to is null or e.created_at < (p_to + 1)::timestamptz)
      and (p_before is null or e.id < p_before)
      -- em quarentena: a lista sai uma vez por consulta, nunca uma busca por evento
      and not (e.entity_type = 'associate' and e.entity_id = any((select coalesce(array_agg(q.id::text), '{}') from public.associates q where q.deletion_due_on is not null)::text[]))
    order by e.id desc
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
  ),
  -- o nome sai uma vez por autor da página, não por linha
  actors as materialized (
    select d.actor_id, public.audit_actor_label(p_group_id, d.actor_id) as label from (select distinct actor_id from page) d
  )
  select e.id, e.created_at, e.action, e.entity_type, e.entity_id, e.actor_id, act.label,
    coalesce(cur.label,
      -- apagado (ou sem tabela própria): o nome gravado no próprio registro
      e.details->>'name', e.details->'after'->>'name', e.details->'before'->>'name',
      e.details->>'title', e.details->'after'->>'title', e.details->'before'->>'title'),
    cur.label is not null,
    case when e.action like 'control_status.%' then (select x.name from public.control_items x
      where x.id::text = coalesce(e.details->'after'->>'item_id', e.details->'before'->>'item_id', e.details->>'item_id')) end,
    e.details
  from page e
  left join actors act on act.actor_id is not distinct from e.actor_id
  left join lateral (select
      case when e.entity_id ~ '^[0-9a-f-]{36}$' then case e.entity_type
        when 'associate' then (select x.name from public.associates x where x.id = e.entity_id::uuid)
        when 'relative' then (select x.name from public.relatives x where x.id = e.entity_id::uuid)
        when 'control_item' then (select x.name from public.control_items x where x.id = e.entity_id::uuid)
        when 'section' then (select x.name from public.sections x where x.id = e.entity_id::uuid)
        when 'attendance_session' then (select to_char(x.day, 'DD/MM/YYYY') || coalesce(' ' || x.label, '') from public.attendance_sessions x where x.id = e.entity_id::uuid)
        when 'patrol' then (select x.name from public.patrols x where x.id = e.entity_id::uuid)
        when 'ledger_entry' then (select x.name from public.ledger_entries x where x.id = e.entity_id::uuid)
        when 'category' then (select x.code || ' ' || x.name from public.categories x where x.id = e.entity_id::uuid)
        when 'account' then (select x.name from public.accounts x where x.id = e.entity_id::uuid)
        when 'payment_method' then (select x.name from public.payment_methods x where x.id = e.entity_id::uuid)
        when 'inventory_material' then (select x.name from public.inventory_materials x where x.id = e.entity_id::uuid)
        when 'inventory_lot' then (select m.name from public.inventory_lots x join public.inventory_materials m on m.id = x.material_id where x.id = e.entity_id::uuid)
        when 'inventory_unit' then (select m.name || ' ' || x.tag from public.inventory_units x join public.inventory_materials m on m.id = x.material_id where x.id = e.entity_id::uuid)
        when 'inventory_location' then (select x.name from public.inventory_locations x where x.id = e.entity_id::uuid)
        when 'inventory_family' then (select x.name from public.inventory_families x where x.id = e.entity_id::uuid)
        when 'task' then (select x.title from public.tasks x where x.id = e.entity_id::uuid)
        when 'task_event' then (select x.title from public.task_events x where x.id = e.entity_id::uuid)
        when 'task_plan' then (select x.year::text from public.task_plans x where x.id = e.entity_id::uuid)
        when 'task_area' then (select x.name from public.task_areas x where x.id = e.entity_id::uuid)
      end end as label) cur on true
  order by e.id desc;
$_$;

commit;
