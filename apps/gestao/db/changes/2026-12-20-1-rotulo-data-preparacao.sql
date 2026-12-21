begin;

alter table public.tasks add column if not exists event_date_label text CONSTRAINT tasks_event_date_label CHECK (char_length(event_date_label) <= 40);

drop function if exists public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text, p_group_line boolean, p_people uuid[], p_due_kind text, p_stages jsonb, p_pending_fields text[]);

CREATE OR REPLACE FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text DEFAULT 'grupo'::text, p_group_line boolean DEFAULT false, p_people uuid[] DEFAULT '{}'::uuid[], p_due_kind text DEFAULT 'dia'::text, p_stages jsonb DEFAULT '[]'::jsonb, p_pending_fields text[] DEFAULT NULL::text[], p_event_date_label text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on; due date := p_due_on; stage_ids uuid[] := '{}';
  st_id uuid; st_label text; st_from date; st_to date;
  v_unit text := coalesce(p_unit, 'grupo'); v_due_kind text := coalesce(p_due_kind, 'dia'); v_pending text[];
  v_months smallint[] := '{}';
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  select * into plan from public.task_plans where id = p_plan_id and group_id = p_group_id;
  if plan.id is null then raise exception 'plano_nao_encontrado'; end if;
  if p_kind is null then raise exception 'escolha_o_tipo_da_acao'; end if;
  if p_cadence is null then raise exception 'escolha_como_a_acao_e_acompanhada'; end if;
  if v_unit not in ('grupo', 'secao', 'pessoa') then raise exception 'escolha_por_onde_a_acao_e_acompanhada'; end if;
  if v_due_kind not in ('dia', 'ate', 'mes') then raise exception 'prazo_invalido'; end if;
  if public.tasks_clean(p_title) is null then raise exception 'informe_o_que_e_a_acao'; end if;
  if p_event_id is not null then
    select * into ev from public.task_events where id = p_event_id and group_id = p_group_id;
    if ev.id is null then raise exception 'evento_nao_encontrado_3'; end if;
  elsif p_kind = 'evento' and not exists (
    select 1 from public.tasks
    where id = p_task_id and group_id = p_group_id and kind = 'evento' and event_id is null
  ) then
    raise exception 'escolha_o_evento_que_a_acao_acompanha';
  end if;
  if p_cadence = 'continua' or (p_kind = 'sem_data' and p_cadence = 'unica') then
    v_months := array(select distinct m from unnest(p_months) m where m between 1 and 12 order by m);
  end if;
  if p_cadence = 'continua' and cardinality(v_months) = 0 then raise exception 'marque_os_meses_acompanhados'; end if;
  -- sem data fixa feita uma vez: os meses marcados fazem o papel do prazo (e do início); nenhum = todos
  if p_kind = 'sem_data' and p_cadence = 'unica' and cardinality(v_months) = 0 then
    v_months := array(select generate_series(1, 12))::smallint[];
  end if;
  if jsonb_typeof(coalesce(p_stages, '[]')) <> 'array' then raise exception 'etapas_invalidas'; end if;
  if p_cadence = 'etapas' and jsonb_array_length(coalesce(p_stages, '[]')) = 0 then raise exception 'informe_as_etapas'; end if;
  if v_unit = 'secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'escolha_as_secoes_acompanhadas'; end if;
  if v_unit = 'pessoa' and coalesce(cardinality(p_people), 0) = 0 then raise exception 'escolha_as_pessoas_acompanhadas'; end if;
  if v_due_kind = 'mes' and due is null then raise exception 'escolha_o_mes_da_acao'; end if;
  if v_due_kind = 'mes' then due := (date_trunc('month', due) + interval '1 month - 1 day')::date; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if due is not null and starts is not null and due < starts then raise exception 'a_data_da_acao_deve_ser_depois_do_inicio'; end if;
  -- campos a definir (043): nulo mantém os de antes
  if p_pending_fields is null then
    select pending_fields into v_pending from public.tasks where id = p_task_id;
    v_pending := coalesce(v_pending, '{}');
  else
    v_pending := array(select distinct f from unnest(p_pending_fields) f order by f);
    if not v_pending <@ array['data', 'responsavel'] then raise exception 'campo_a_definir_invalido'; end if;
  end if;
  if jsonb_typeof(coalesce(p_responsibles, '[]')) <> 'array' then raise exception 'responsaveis_invalidos'; end if;
  -- sem responsável só com o responsável marcado a definir
  if jsonb_array_length(coalesce(p_responsibles, '[]')) = 0 and not 'responsavel' = any(v_pending) then
    raise exception 'escolha_pelo_menos_um_responsavel_ou_marque_o_responsavel';
  end if;

  if p_task_id is null then
    insert into public.tasks(group_id, plan_id, kind, cadence, title, short, event_id, starts_on, due_on, date_text, months,
      remind_days, notes, position, created_by, unit, group_line, due_kind, pending_fields, event_date_label)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, due, public.tasks_clean(p_date_text), v_months,
      p_remind_days, app_private.clean_multiline_text(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid(),
      v_unit, v_unit = 'secao' and coalesce(p_group_line, false), v_due_kind, v_pending, case when p_kind = 'evento' and p_event_id is not null then public.tasks_clean(p_event_date_label) end)
    returning id into saved;
  else
    t := public.task_for_edit(p_task_id);
    if t.group_id <> p_group_id then raise exception 'acao_nao_encontrada_2'; end if;
    before := public.task_snapshot(t.id);
    update public.tasks set plan_id = p_plan_id, kind = p_kind, cadence = p_cadence, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), event_id = p_event_id, starts_on = starts, due_on = due,
      date_text = public.tasks_clean(p_date_text),
      months = v_months, remind_days = p_remind_days,
      notes = app_private.clean_multiline_text(p_notes), unit = v_unit, group_line = v_unit = 'secao' and coalesce(p_group_line, false),
      due_kind = v_due_kind, pending_fields = v_pending,
      event_date_label = case
        when p_kind <> 'evento' or p_event_id is null then null
        when p_event_date_label is null then t.event_date_label
        else public.tasks_clean(p_event_date_label)
      end,
      updated_at = now()
    where id = t.id returning id into saved;
    delete from public.task_responsibles where task_id = saved;
    delete from public.task_origins where task_id = saved;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_responsibles, '[]')) loop
    if item ? 'associate_id' and nullif(item->>'associate_id', '') is not null then
      if not exists (select 1 from public.associates where id = (item->>'associate_id')::uuid and group_id = p_group_id
        and branch = 'adulto') then
        raise exception 'so_adultos_do_grupo_podem_ser_responsaveis';
      end if;
      insert into public.task_responsibles(task_id, group_id, associate_id, position)
      values (saved, p_group_id, (item->>'associate_id')::uuid, pos) on conflict do nothing;
    elsif item ? 'area_id' and nullif(item->>'area_id', '') is not null then
      if not exists (select 1 from public.task_areas where id = (item->>'area_id')::uuid and group_id = p_group_id) then
        raise exception 'area_nao_encontrada_2';
      end if;
      insert into public.task_responsibles(task_id, group_id, area_id, position)
      values (saved, p_group_id, (item->>'area_id')::uuid, pos) on conflict do nothing;
    elsif coalesce((item->>'service')::boolean, false) then
      insert into public.task_responsibles(task_id, group_id, service, position)
      values (saved, p_group_id, true, pos) on conflict do nothing;
    else
      raise exception 'responsavel_invalido';
    end if;
    pos := pos + 1;
  end loop;

  pos := 0;
  for item in select value from jsonb_array_elements(coalesce(p_origins, '[]')) loop
    if item->>'kind' = 'indicador' then
      if not exists (select 1 from public.planning_indicators where code = item->>'code') then
        raise exception '%', public.err('indicador_nao_existe_no_catalogo', jsonb_build_array(item->>'code'));
      end if;
      insert into public.task_origins(task_id, group_id, kind, indicator_code, position)
      values (saved, p_group_id, 'indicador', item->>'code', pos);
    elsif item->>'kind' = 'calendario' then
      insert into public.task_origins(task_id, group_id, kind, position) values (saved, p_group_id, 'calendario', pos);
    elsif item->>'kind' = 'documento' then
      if public.tasks_clean(item->>'label') is null then raise exception 'informe_o_documento_de_origem'; end if;
      insert into public.task_origins(task_id, group_id, kind, label, position)
      values (saved, p_group_id, 'documento', left(public.tasks_clean(item->>'label'), 40), pos);
    else
      raise exception 'origem_invalida';
    end if;
    pos := pos + 1;
  end loop;

  -- seções (unidade seção) e pessoas (unidade pessoa); o resto some
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'secao_nao_encontrada_no_grupo';
  end if;
  delete from public.task_sections where task_id = saved
    and (v_unit <> 'secao' or section_id <> all(coalesce(p_section_ids, '{}')));
  if v_unit = 'secao' then
    insert into public.task_sections(task_id, section_id, group_id)
    select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  end if;
  if exists (select 1 from unnest(coalesce(p_people, '{}')) p(id)
    where not exists (select 1 from public.associates a where a.id = p.id and a.group_id = p_group_id)) then
    raise exception 'pessoa_nao_encontrada_no_grupo';
  end if;
  delete from public.task_people where task_id = saved;
  if v_unit = 'pessoa' then
    insert into public.task_people(task_id, associate_id, group_id, position)
    select saved, p, p_group_id, (o - 1)::smallint from unnest(coalesce(p_people, '{}')) with ordinality u(p, o)
    on conflict do nothing;
  end if;

  -- etapas (só na cadência por etapas): mantém as que vêm com id, cria as novas, apaga as que faltam (com as marcas)
  pos := 0;
  if p_cadence = 'etapas' then
    for item in select value from jsonb_array_elements(p_stages) loop
      st_label := public.tasks_clean(item->>'label');
      st_from := date_trunc('month', nullif(item->>'starts_on', '')::date)::date;
      st_to := date_trunc('month', nullif(item->>'ends_on', '')::date)::date;
      if st_label is null or char_length(st_label) > 40 then raise exception 'informe_o_nome_de_cada_etapa_ate_40_letras'; end if;
      if st_from is null or st_to is null then raise exception '%', public.err('informe_os_meses_da_etapa', jsonb_build_array(st_label)); end if;
      if st_to < st_from then raise exception '%', public.err('a_etapa_termina_antes_de_comecar', jsonb_build_array(st_label)); end if;
      if st_from < date_trunc('month', plan.starts_on)::date or st_to > make_date(plan.year, 12, 1) then
        raise exception '%', public.err('a_etapa_fica_fora_do_plano', jsonb_build_array(st_label));
      end if;
      st_id := nullif(item->>'id', '')::uuid;
      if st_id is null then
        -- reimportação: a etapa de mesmo nome continua a mesma (mantém as marcas)
        select s.id into st_id from public.task_stages s where s.task_id = saved and lower(s.label) = lower(st_label)
          and s.id <> all(stage_ids);
      end if;
      if st_id is not null and exists (select 1 from public.task_stages where id = st_id and task_id = saved) then
        update public.task_stages set label = st_label, starts_on = st_from, ends_on = st_to, position = pos where id = st_id;
      else
        insert into public.task_stages(task_id, group_id, position, label, starts_on, ends_on)
        values (saved, p_group_id, pos, st_label, st_from, st_to) returning id into st_id;
      end if;
      stage_ids := stage_ids || st_id;
      pos := pos + 1;
    end loop;
  end if;
  delete from public.task_stages where task_id = saved and id <> all(stage_ids);

  perform public.tasks_audit(p_group_id, case when before is null then 'task.created' else 'task.updated' end, 'task', saved,
    jsonb_build_object('before', before, 'after', public.task_snapshot(saved)));
  return saved;
end;
$$;

REVOKE ALL ON FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text, p_group_line boolean, p_people uuid[], p_due_kind text, p_stages jsonb, p_pending_fields text[], p_event_date_label text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text, p_group_line boolean, p_people uuid[], p_due_kind text, p_stages jsonb, p_pending_fields text[], p_event_date_label text) TO authenticated;

-- task_rows: as colunas novas (rótulo da data; cor do evento, que pinta a grade da ação dele) vão no fim (create or replace view só acrescenta colunas no fim).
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
    e.theme AS event_theme,
    t.event_date_label,
    e.color AS event_color
   FROM ((((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     LEFT JOIN public.tasks_me() me(group_id, associate_id, areas) ON ((me.group_id = t.group_id)))
     LEFT JOIN public.task_responsibles_rows() rs(task_id, responsibles) ON ((rs.task_id = t.id)));

-- import_tasks: "data como na planilha" do acoes.csv (vazio = mantém).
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
      perform public.import_set_id('tasks', null);
      if v_task is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception '%', public.err('acoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('ações novas', created, 'ações atualizadas', updated);
end;
$$;

commit;
