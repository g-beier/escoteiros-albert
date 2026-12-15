-- Ações: "minha" calculado na task_rows com o usuário calculado uma vez por consulta (tasks_me), em vez de refazer
-- tasks_my_areas por responsável de cada ação; responsáveis montados de uma vez (task_responsibles_rows). Idempotente (create or replace), para bancos já inicializados; o
-- schema.sql já traz o mesmo. Aplicar como dono: local `psql -f`, Azure `node scripts/maintenance.mjs apply <arquivo>`.
begin;

CREATE OR REPLACE FUNCTION public.tasks_me() RETURNS TABLE(group_id uuid, associate_id uuid, areas uuid[])
    LANGUAGE sql STABLE SECURITY DEFINER
    ROWS 1
    SET search_path TO ''
    AS $$
  select m.group_id, m.associate_id, public.tasks_my_areas(m.group_id)
  from public.memberships m where m.user_id = auth.uid();
$$;

-- Responsáveis de todas as ações que o usuário lê, de uma vez (a task_rows junta por task_id); security definer para
-- mostrar o nome do adulto a quem lê as Ações sem ler os Associados.
CREATE OR REPLACE FUNCTION public.task_responsibles_rows() RETURNS TABLE(task_id uuid, responsibles jsonb)
    LANGUAGE sql STABLE SECURITY DEFINER
    ROWS 300
    SET search_path TO ''
    AS $$
  select r.task_id, jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
      'service', r.service,
      'label', case when r.service then 'Seção de serviço' else coalesce(ar.short, nullif(trim(a.nickname), ''), split_part(trim(a.name), ' ', 1)) end,
      'name', case when r.service then 'Seção de serviço' else coalesce(ar.name, a.name) end,
      'color', ar.color, 'section_id', ar.section_id) order by r.position)
  from public.task_responsibles r
  left join public.associates a on a.id = r.associate_id
  left join public.task_areas ar on ar.id = r.area_id
  where r.group_id = any((select public.my_group_ids('read_tasks'))::uuid[])
  group by r.task_id;
$$;

REVOKE ALL ON FUNCTION public.task_responsibles_rows() FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_responsibles_rows() TO authenticated;
REVOKE ALL ON FUNCTION public.tasks_me() FROM PUBLIC;
GRANT ALL ON FUNCTION public.tasks_me() TO authenticated;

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
    public.task_people_json(t.id) AS people,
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
    e.theme AS event_theme
   FROM ((((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     LEFT JOIN public.tasks_me() me(group_id, associate_id, areas) ON ((me.group_id = t.group_id)))
     LEFT JOIN public.task_responsibles_rows() rs(task_id, responsibles) ON ((rs.task_id = t.id)));

CREATE OR REPLACE FUNCTION public.task_is_mine(p_task_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce((select r.mine from public.task_rows r where r.id = p_task_id), false);
$$;

DROP FUNCTION IF EXISTS public.task_is_mine_for(uuid, uuid, uuid[]);
DROP FUNCTION IF EXISTS public.task_responsibles_json(uuid);

-- tasks_my_areas uma vez por chamada (era uma vez por área do grupo)
CREATE OR REPLACE FUNCTION public.associates_my_control_directorates(p_group_id uuid) RETURNS public.directorate[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(distinct d.directorate order by d.directorate), '{}'::public.directorate[])
  from public.task_areas a
  cross join lateral unnest(a.control_directorates) d(directorate)
  where public.can_read_associates(p_group_id) and a.group_id = p_group_id
    and a.id = any((select public.tasks_my_areas(p_group_id))::uuid[]);
$$;

CREATE OR REPLACE FUNCTION public.tasks_my_home_alert_modules(p_group_id uuid) RETURNS text[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(distinct m.module order by m.module), '{}'::text[])
  from public.task_areas a
  cross join lateral unnest(a.home_alert_modules) m(module)
  where public.is_group_member(p_group_id) and a.group_id = p_group_id
    and a.id = any((select public.tasks_my_areas(p_group_id))::uuid[]);
$$;

commit;
