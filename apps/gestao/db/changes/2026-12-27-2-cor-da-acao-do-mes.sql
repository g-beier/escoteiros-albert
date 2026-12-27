-- Cor da ação do mês no Calendário: escolhida na ação, como a dos eventos (vazia = a do primeiro responsável).
begin;

alter table public.tasks add column if not exists color text;
alter table public.tasks drop constraint if exists tasks_color;
alter table public.tasks add constraint tasks_color
  CHECK ((color = ANY (ARRAY['azul'::text, 'lilas'::text, 'areia'::text, 'laranja'::text, 'amarelo'::text, 'verde'::text, 'grena'::text, 'vermelho'::text, 'cinza'::text])));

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
    e.color AS event_color,
    t.color
   FROM (((((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     LEFT JOIN public.tasks_me() me(group_id, associate_id, areas) ON ((me.group_id = t.group_id)))
     LEFT JOIN public.task_responsibles_rows() rs(task_id, responsibles) ON ((rs.task_id = t.id)))
     LEFT JOIN public.task_people_rows() pe(task_id, people) ON ((pe.task_id = t.id)));

CREATE OR REPLACE FUNCTION public.task_color_set(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Cor da ação do mês no Calendário; vazia = a do primeiro responsável. Função própria, como a do evento: salvar a ação ou
-- reimportar o CSV sem a coluna não apaga a cor escolhida.
declare clean text := nullif(trim(coalesce(p_color, '')), ''); t public.tasks%rowtype;
begin
  if clean is not null and clean <> all (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_evento_invalida';
  end if;
  t := public.task_for_edit(p_id);
  if t.color is not distinct from clean then return; end if;
  update public.tasks set color = clean, updated_at = now() where id = t.id;
  perform public.tasks_audit(t.group_id, 'task.updated', 'task', t.id,
    jsonb_build_object('before', jsonb_build_object('color', t.color), 'after', jsonb_build_object('color', clean)));
end;
$$;

CREATE OR REPLACE FUNCTION public.import_tasks(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_event uuid;
  v_task uuid;
  v_saved uuid;
  v_code text;
  v_pending text[];
  created integer := 0;
  updated integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception '%', public.err('nao_ha_programa_de_grupo_de', jsonb_build_array(r->>'year')); end if;
      v_event := nullif(r->>'event_id', '')::uuid;
      if v_event is null and nullif(r->>'event_title', '') is not null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(r->>'event_title') and e.starts_on = (r->>'event_starts_on')::date;
        if v_event is null then raise exception '%', public.err('evento_nao_encontrado_2', jsonb_build_array(r->>'event_title')); end if;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_task := nullif(r->>'id', '')::uuid;
      if v_task is null and v_code is not null then
        select t.id into v_task from public.tasks t where t.plan_id = v_plan and lower(t.import_code) = lower(v_code);
      end if;
      if v_task is null then
        select t.id into v_task from public.tasks t
        where t.plan_id = v_plan and t.kind = (r->>'kind')::public.task_kind and lower(t.title) = lower(trim(r->>'title'))
          and t.event_id is not distinct from v_event and (v_code is null or t.import_code is null)
        limit 1;
      end if;
      perform public.import_set_id('tasks', (r->>'presetId')::uuid);
      v_pending := null;
      if r ? 'responsible_pending' then
        select coalesce(pending_fields, '{}') into v_pending from public.tasks where id = v_task;
        v_pending := array(select f from unnest(coalesce(v_pending, '{}')) f where f <> 'responsavel');
        if (r->>'responsible_pending')::boolean then v_pending := v_pending || 'responsavel'::text; end if;
      end if;
      if r ? 'date_pending' then
        if v_pending is null then select coalesce(pending_fields, '{}') into v_pending from public.tasks where id = v_task; end if;
        v_pending := array(select f from unnest(coalesce(v_pending, '{}')) f where f <> 'data');
        if (r->>'date_pending')::boolean then v_pending := v_pending || 'data'::text; end if;
      end if;
      v_saved := public.task_save(p_group_id, v_task, v_plan, (r->>'kind')::public.task_kind,
        (r->>'cadence')::public.task_cadence, r->>'title', r->>'short', v_event, nullif(r->>'starts_on', '')::date,
        nullif(r->>'due_on', '')::date, r->>'date_text',
        coalesce(array(select jsonb_array_elements_text(r->'months'))::smallint[], '{}'),
        public.import_task_section_ids(p_group_id, r->'section_ids'),
        nullif(r->>'remind_days', '')::int, r->>'notes', r->'responsibles', coalesce(r->'origins', '[]'),
        coalesce(nullif(r->>'unit', ''), 'grupo'), coalesce((r->>'group_line')::boolean, false),
        coalesce(array(select jsonb_array_elements_text(r->'people'))::uuid[], '{}'),
        coalesce(nullif(r->>'due_kind', ''), 'dia'), coalesce(r->'stages', '[]'), v_pending,
        nullif(r->>'event_date_label', ''));
      if v_code is not null then
        update public.tasks set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      if r ? 'color' then perform public.task_color_set(v_saved, nullif(r->>'color', '')); end if;
      perform public.import_set_id('tasks', null);
      if v_task is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception '%', public.err('acoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('ações novas', created, 'ações atualizadas', updated);
end;
$$;

REVOKE ALL ON FUNCTION public.task_color_set(p_id uuid, p_color text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_color_set(p_id uuid, p_color text) TO authenticated;

commit;
