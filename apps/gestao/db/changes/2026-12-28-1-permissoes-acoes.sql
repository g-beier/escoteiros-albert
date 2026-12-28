-- Permissões por escopo, etapa 3 (docs/permissoes.md): Ações, reserva de espaços e resposta por outra pessoa na previsão
-- de presença passam a obedecer às permissões da pessoa, não mais ao nível. Vem depois de 2026-12-27-4.
begin;

drop function if exists public.tasks_require_manage(uuid);

CREATE OR REPLACE FUNCTION public.can_import_tasks(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select not exists (
    select 1 from unnest(array['acoes:editar-acoes', 'acoes:editar-eventos', 'acoes:revisar-acoes', 'acoes:planejar', 'acoes:configurar',
      'espacos:configurar', 'espacos:reservar-para-todos']) code
    where not public.has_permission(p_group_id, code)
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_audit(p_group_id uuid, p_module text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_module
    when 'financeiro' then public.can_edit_group(p_group_id)
    when 'inventario' then public.can_manage_inventory(p_group_id)
    when 'associados' then public.can_manage_associates(p_group_id)
    when 'acoes' then (public.has_permission(p_group_id, 'acoes:revisar-acoes') or public.has_permission(p_group_id, 'acoes:configurar'))
    else public.is_any_module_admin(p_group_id)
  end;
$$;

CREATE OR REPLACE FUNCTION public.can_read_tasks(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.has_permission(p_group_id, 'acoes:ver');
$$;

CREATE OR REPLACE FUNCTION public.import_task_areas(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; a public.task_areas; members uuid[]; saved uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      a := null;
      if nullif(r->>'id', '') is not null then
        select * into a from public.task_areas where id = (r->>'id')::uuid and group_id = p_group_id;
      elsif r ? 'section' then
        select * into a from public.task_areas where group_id = p_group_id and section_id = public.import_task_section(p_group_id, r);
        if a.id is null then raise exception '%', public.err('a_secao_nao_tem_area', jsonb_build_array(r->>'section')); end if;
      end if;
      -- Área de seção: os membros são os escotistas dela; Diretoria e Escotistas: pelas funções (a lista do arquivo não vale).
      if a.section_id is not null then
        select coalesce(array_agg(associate_id order by position, associate_id), '{}') into members from public.task_area_members where area_id = a.id;
      elsif a.members_from is not null then
        members := '{}';
      else
        members := coalesce(array(select jsonb_array_elements_text(r->'members'))::uuid[], '{}');
      end if;
      saved := public.task_area_save_home_settings(p_group_id, a.id, r->>'name', r->>'short', nullif(r->>'color', ''), members,
        coalesce(array(select jsonb_array_elements_text(r->'directorates'))::public.directorate[], '{}'),
        coalesce(array(select jsonb_array_elements_text(r->'alerts')), '{}'));
      -- A ordem do arquivo é a ordem das áreas (a da tela e da linha do tempo).
      update public.task_areas set position = (r->>'line')::int - 2
      where id = saved and position is distinct from (r->>'line')::int - 2;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_areas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('áreas', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_bookings(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; space uuid; area uuid; saved uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      space := null;
      if lower(trim(r->>'space')) is distinct from 'fora da sede' then
        select id into space from public.task_spaces where group_id = p_group_id and lower(name) = lower(trim(r->>'space'));
        if space is null then raise exception '%', public.err('espaco_nao_encontrado', jsonb_build_array(r->>'space')); end if;
      end if;
      area := null;
      if nullif(r->>'area', '') is not null then
        select id into area from public.task_areas where group_id = p_group_id and lower(short) = lower(trim(r->>'area'));
        if area is null then raise exception '%', public.err('area_nao_encontrada', jsonb_build_array(r->>'area')); end if;
      end if;
      saved := public.task_booking_save(p_group_id, nullif(r->>'id', '')::uuid, space, (r->>'date')::date,
        nullif(r->>'startsAt', '')::time, nullif(r->>'endsAt', '')::time, nullif(r->>'eventId', '')::uuid,
        public.import_task_section(p_group_id, r), area, r->>'notes');
      if (select status from public.task_space_bookings where id = saved) is distinct from r->>'status' then
        perform public.task_booking_set_status(saved, r->>'status');
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_reservas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('reservas', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_checks(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; t public.tasks; stage uuid; person uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      t := null;
      if r ? 'taskId' then
        select * into t from public.tasks where id = (r->>'taskId')::uuid and group_id = p_group_id;
      else
        select x.* into t from public.tasks x join public.task_plans p on p.id = x.plan_id
        where x.group_id = p_group_id and p.year = (r->>'year')::int and lower(x.import_code) = lower(r->>'code');
      end if;
      if t.id is null then raise exception 'acao_nao_encontrada'; end if;
      stage := null;
      if r ? 'stage' then
        select id into stage from public.task_stages where task_id = t.id and public.import_name_key(label) = public.import_name_key(r->>'stage');
        if stage is null then raise exception '%', public.err('etapa_nao_existe_na_acao', jsonb_build_array(r->>'stage')); end if;
      end if;
      person := case when r ? 'personId' or r ? 'person' then public.import_cited_associate(p_group_id, r) end;
      perform public.task_check_set(t.id, (r->>'period')::date, public.import_task_section(p_group_id, r), nullif(r->>'value', ''),
        (r->>'doneOn')::date, r->>'note', person, stage);
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_acompanhamento_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('marcas', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_events(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_organizer uuid;
  v_event uuid;
  v_saved uuid;
  v_code text;
  created integer := 0;
  updated integer := 0;
  organizers integer := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_eventos'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception '%', public.err('nao_ha_programa_de_grupo_de', jsonb_build_array(r->>'year')); end if;
      select id into v_organizer from public.task_organizers
      where group_id = p_group_id and lower(name) = lower(trim(r->>'organizer'));
      if v_organizer is null then
        v_organizer := public.task_organizer_save(p_group_id, null, trim(r->>'organizer'), null, true, false);
        organizers := organizers + 1;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_event := nullif(r->>'id', '')::uuid;
      -- id de outro banco (exportar tudo → importar): o evento novo nasce com ele
      perform public.import_set_id('task_events', (r->>'presetId')::uuid);
      if v_event is null and v_code is not null then
        select e.id into v_event from public.task_events e where e.plan_id = v_plan and lower(e.import_code) = lower(v_code);
      end if;
      if v_event is null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(trim(r->>'title')) and e.starts_on = (r->>'starts_on')::date
          and (v_code is null or e.import_code is null);
      end if;
      v_saved := public.task_event_save(p_group_id, v_event, v_plan, v_organizer, r->>'title', r->>'short',
        (r->>'starts_on')::date, nullif(r->>'ends_on', '')::date, r->>'time_text', r->>'location', r->>'theme',
        nullif(r->>'registration_until', '')::date, r->>'link', r->>'notes',
        public.import_task_section_ids(p_group_id, r->'section_ids'));
      if v_code is not null then
        update public.task_events set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      perform public.import_set_id('task_events', null);
      if r ? 'parts' then perform public.task_event_parts_set(v_saved, r->'parts'); end if;
      if r ? 'alternatives' then perform public.task_event_alternatives_set(v_saved, r->'alternatives'); end if;
      if r ? 'pending_fields' then
        perform public.task_pending_set('evento', v_saved, array(select jsonb_array_elements_text(r->'pending_fields')));
      end if;
      if r ? 'outcome' then perform public.task_event_outcome_set(v_saved, nullif(r->>'outcome', '')); end if;
      if r ? 'color' then perform public.task_event_color_set(v_saved, nullif(r->>'color', '')); end if;
      if r ? 'holiday' then perform public.task_event_holiday_set(v_saved, (r->>'holiday')::boolean); end if;
      -- supersábado: é do mês do plano (Plano do ano); o evento só o liga ou desliga na data em que começa
      if r ? 'super_saturday' then
        perform public.task_plan_super_saturday_set(v_plan, (r->>'starts_on')::date, (r->>'super_saturday')::boolean);
      end if;
      if v_event is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception '%', public.err('acoes_eventos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_new_areas(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  field text;
  ref jsonb;
  refs jsonb;
  v_name text;
  area uuid;
  out jsonb := '[]'::jsonb;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    field := case when r ? 'refs' then 'refs' when r ? 'responsibles' then 'responsibles' end;
    if field is null or jsonb_typeof(r->field) <> 'array'
      or not exists (select 1 from jsonb_array_elements(r->field) e where e.value ? 'new_area') then
      out := out || jsonb_build_array(r);
      continue;
    end if;
    refs := '[]'::jsonb;
    for ref in select value from jsonb_array_elements(r->field) loop
      if ref ? 'new_area' then
        v_name := public.tasks_clean(ref->>'new_area');
        if v_name is null or length(v_name) > 40 then raise exception 'area_nova_sem_sigla_valida'; end if;
        select a.id into area from public.task_areas a
        where a.group_id = p_group_id and (lower(a.short) = lower(v_name) or lower(a.name) = lower(v_name))
        order by lower(a.short) = lower(v_name) desc limit 1;
        if area is null then
          insert into public.task_areas(group_id, name, short, position)
          values (p_group_id, v_name, v_name,
            (select coalesce(max(position), -1) + 1 from public.task_areas where group_id = p_group_id))
          returning id into area;
          perform public.tasks_audit(p_group_id, 'task_area.saved', 'task_area', area,
            jsonb_build_object('name', v_name, 'short', v_name, 'members', '[]'::jsonb, 'reason', 'importação'));
        end if;
        ref := jsonb_build_object('area_id', area);
      end if;
      if not refs @> jsonb_build_array(ref) then refs := refs || jsonb_build_array(ref); end if;
    end loop;
    out := out || jsonb_build_array(jsonb_set(r, array[field], refs));
  end loop;
  return out;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_organizers(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; existing uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      existing := nullif(r->>'id', '')::uuid;
      if existing is null then
        select id into existing from public.task_organizers where group_id = p_group_id and lower(name) = lower(trim(r->>'name'));
      end if;
      perform public.task_organizer_save(p_group_id, existing, r->>'name', r->>'short',
        coalesce((r->>'external')::boolean, false), coalesce((r->>'commemorative')::boolean, false),
        coalesce((r->>'courses')::boolean, false));
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_orgaos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('órgãos', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_plan_rows(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  p public.task_plans;
  m public.task_plan_months;
  plans int := 0;
  months int := 0;
  d date;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select * into p from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if p.id is null or r ?| array['title', 'startsOn', 'status', 'planNotes'] then
        perform public.task_plan_save(p_group_id, p.id, (r->>'year')::int, coalesce(r->>'title', p.title),
          coalesce((r->>'startsOn')::date, p.starts_on, make_date((r->>'year')::int - 1, 11, 1)),
          coalesce(r->>'status', p.status), case when r ? 'planNotes' then r->>'planNotes' else p.notes end);
        plans := plans + 1;
        select * into p from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      end if;
      if r ? 'month' then
        select * into m from public.task_plan_months where plan_id = p.id and month = (r->>'month')::date;
        perform public.task_plan_month_save(p.id, (r->>'month')::date,
          coalesce(public.import_task_section(p_group_id, r, 'service'), m.service_section_id),
          case when r ? 'notes' then r->>'notes' else m.notes end,
          case when r ? 'superSaturday' then (r->>'superSaturday')::date else m.super_saturday end);
        -- a lista da linha substitui os locais do mês
        if r ? 'places' then
          for d in
            select s::date from generate_series((r->>'month')::date, ((r->>'month')::date + interval '1 month - 1 day'), interval '1 day') s
            where extract(isodow from s) = 6
          loop
            -- o plano pode começar no meio do mês; o que não veio na linha só é tirado se existir
            if r->'places' ? d::text or exists (select 1 from public.task_plan_saturdays where plan_id = p.id and saturday = d) then
              perform public.task_plan_saturday_place_set(p.id, d, r->'places'->>d::text);
            end if;
          end loop;
        end if;
        months := months + 1;
      end if;
    exception when others then
      raise exception '%', public.err('acoes_plano_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('planos', plans, 'meses', months);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_responsible_aliases(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  ref jsonb;
  saved integer := 0;
  before jsonb;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    if nullif(trim(r->>'source_key'), '') is null or nullif(trim(r->>'source'), '') is null then
      raise exception 'acoes_responsaveis_texto_do_responsavel_vazio';
    end if;
    if jsonb_typeof(coalesce(r->'refs', '[]')) <> 'array' then
      raise exception '%', public.err('acoes_responsaveis_vinculo_invalido_de', jsonb_build_array(r->>'source'));
    end if;
    for ref in select value from jsonb_array_elements(coalesce(r->'refs', '[]')) loop
      if ref ? 'area_id' then
        if not exists (select 1 from public.task_areas where id = (ref->>'area_id')::uuid and group_id = p_group_id) then
          raise exception '%', public.err('acoes_responsaveis_area_nao_encontrada_em', jsonb_build_array(r->>'source'));
        end if;
      elsif ref ? 'associate_id' then
        if not exists (select 1 from public.associates where id = (ref->>'associate_id')::uuid and group_id = p_group_id
          and branch = 'adulto') then
          raise exception '%', public.err('acoes_responsaveis_so_adultos_do_grupo_podem_ser', jsonb_build_array(r->>'source'));
        end if;
      elsif not coalesce((ref->>'service')::boolean, false) then
        raise exception '%', public.err('acoes_responsaveis_vinculo_invalido_de', jsonb_build_array(r->>'source'));
      end if;
    end loop;
    select to_jsonb(a) into before from public.task_responsible_aliases a
    where a.group_id = p_group_id and a.source_key = trim(r->>'source_key');
    insert into public.task_responsible_aliases(group_id, source_key, source, refs, pending, updated_at)
    values (p_group_id, trim(r->>'source_key'), trim(r->>'source'), coalesce(r->'refs', '[]'),
      coalesce((r->>'pending')::boolean, false), now())
    on conflict (group_id, source_key) do update
      set source = excluded.source, refs = excluded.refs, pending = excluded.pending, updated_at = now();
    perform public.tasks_audit(p_group_id, 'task_responsible_alias.saved', 'task_responsible_alias', null,
      jsonb_build_object('source', trim(r->>'source'), 'before', before, 'refs', coalesce(r->'refs', '[]'),
        'pending', coalesce((r->>'pending')::boolean, false)));
    saved := saved + 1;
  end loop;
  return jsonb_build_object('vínculos de responsáveis', saved);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_spaces(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      perform public.task_space_save(p_group_id, nullif(r->>'id', '')::uuid, r->>'name', (r->>'needsRequest')::boolean,
        r->>'requestUrl');
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_espacos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('espaços', done);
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
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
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

CREATE OR REPLACE FUNCTION public.my_group_ids(p_check text) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(m.group_id), '{}'::uuid[])
  from public.memberships m
  where m.user_id = auth.uid() and case p_check
    when 'read_finance' then public.can_read_finance(m.group_id)
    when 'read_tasks' then public.can_read_tasks(m.group_id)
    when 'read_spaces' then public.can_read_tasks(m.group_id) or public.has_permission(m.group_id, 'espacos:configurar')
      or public.has_permission(m.group_id, 'espacos:confirmar-reservas') or public.has_permission(m.group_id, 'espacos:reservar-para-todos')
    when 'read_associates' then public.can_read_associates(m.group_id)
    when 'read_inventory' then public.can_read_inventory(m.group_id)
    when 'edit_group' then public.can_edit_group(m.group_id)
    when 'member' then true
  end;
$$;

CREATE OR REPLACE FUNCTION public.task_area_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.task_areas%rowtype;
begin
  select * into a from public.task_areas where id = p_id;
  if a.id is null then raise exception 'area_nao_encontrada_2'; end if;
  perform public.tasks_require(a.group_id, 'acoes:configurar');
  if a.section_id is not null then raise exception 'a_area_de_uma_secao_sai_junto_com_a_secao'; end if;
  if a.members_from is not null then raise exception 'a_area_automatica_nao_pode_ser_excluida'; end if;
  if exists (select 1 from public.task_responsibles where area_id = a.id) then
    raise exception 'a_area_responde_por_acoes_troque_o_responsavel_delas_antes';
  end if;
  delete from public.task_areas where id = a.id;
  perform public.tasks_audit(a.group_id, 'task_area.deleted', 'task_area', a.id, jsonb_build_object('name', a.name));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_area_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid;
begin
  perform public.tasks_require(p_group_id, 'acoes:configurar');
  if public.tasks_clean(p_name) is null then raise exception 'informe_o_nome_da_area'; end if;
  if public.tasks_clean(p_short) is null then raise exception 'informe_a_sigla_da_area'; end if;
  if exists (select 1 from unnest(coalesce(p_member_ids, '{}')) m(id)
    where not exists (select 1 from public.associates a where a.id = m.id and a.group_id = p_group_id and a.branch = 'adulto')) then
    raise exception 'so_adultos_do_grupo_podem_ser_membros_de_uma_area';
  end if;
  if p_id is null then
    insert into public.task_areas(group_id, name, short, color, position)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), p_color,
      (select coalesce(max(position), -1) + 1 from public.task_areas where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_areas set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short), color = p_color
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'area_nao_encontrada_2'; end if;
  end if;
  -- Diretoria e Escotistas: os membros vêm das funções; não há lista para gravar
  if exists (select 1 from public.task_areas where id = saved and members_from is not null) then p_member_ids := '{}'; end if;
  delete from public.task_area_members where area_id = saved and associate_id <> all(coalesce(p_member_ids, '{}'));
  insert into public.task_area_members(area_id, associate_id, group_id, position)
  select saved, m.id, p_group_id, min(m.ordinality)::integer
  from unnest(p_member_ids) with ordinality m(id, ordinality)
  group by m.id
  on conflict (area_id, associate_id) do update set position = excluded.position
  where task_area_members.position is distinct from excluded.position;
  perform public.tasks_audit(p_group_id, 'task_area.saved', 'task_area', saved,
    jsonb_build_object('name', p_name, 'short', p_short, 'members', p_member_ids));
  return saved;
exception when unique_violation then raise exception 'ja_existe_uma_area_com_essa_sigla';
end;
$$;

CREATE OR REPLACE FUNCTION public.task_area_save_member_order(p_group_id uuid, p_id uuid, p_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  previous uuid[];
  selected uuid[];
begin
  perform public.tasks_require(p_group_id, 'acoes:configurar');
  select member_order into previous from public.task_areas
  where id = p_id and group_id = p_group_id and (section_id is not null or members_from is not null)
  for update;
  if not found then raise exception 'area_nao_encontrada_2'; end if;

  -- O formulário pode ter sido aberto antes de uma mudança nas funções. Só ordena membros atuais
  -- e mantém as posições relativas já registradas para quem estiver fora da lista atual.
  select coalesce(array_agg(m.id order by m.position), '{}') into selected
  from (
    select i.id, min(i.position) as position
    from unnest(p_ids) with ordinality i(id, position)
    join public.task_area_people(p_group_id) p on p.area_id = p_id and p.associate_id = i.id
    group by i.id
  ) m;
  selected := selected || array(
    select i.id from unnest(previous) i(id) where i.id <> all(selected)
  );
  if previous is distinct from selected then
    update public.task_areas set member_order = selected where id = p_id;
    perform public.tasks_audit(p_group_id, 'task_area.member_order_saved', 'task_area', p_id,
      jsonb_build_object('before', previous, 'after', selected));
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_area_save_home_settings(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[], p_modules text[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid;
  previous text[];
  selected text[];
begin
  perform public.tasks_require(p_group_id, 'acoes:configurar');
  if exists (
    select 1 from unnest(p_modules) m
    where m is null or m not in ('associados', 'acoes', 'financeiro', 'inventario', 'educativos')
  ) then raise exception 'escolha_um_tipo_de_aviso_valido'; end if;
  select coalesce(array_agg(distinct m order by m), '{}') into selected from unnest(p_modules) m where m <> 'acoes';
  saved := public.task_area_save_with_control(p_group_id, p_id, p_name, p_short, p_color, p_member_ids, p_directorates);
  select home_alert_modules into previous from public.task_areas where id = saved;
  if previous is distinct from selected then
    update public.task_areas set home_alert_modules = selected where id = saved;
    perform public.tasks_audit(p_group_id, 'task_area.home_alert_modules_saved', 'task_area', saved,
      jsonb_build_object('before', previous, 'after', selected));
  end if;
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_area_save_with_control(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text, p_member_ids uuid[], p_directorates public.directorate[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid;
  previous public.directorate[];
  selected public.directorate[];
begin
  perform public.tasks_require(p_group_id, 'acoes:configurar');
  select coalesce(array_agg(distinct d order by d), '{}') into selected
  from unnest(p_directorates) d where d is not null;
  saved := public.task_area_save(p_group_id, p_id, p_name, p_short, p_color, p_member_ids);
  select control_directorates into previous from public.task_areas where id = saved;
  if previous is distinct from selected then
    update public.task_areas set control_directorates = selected where id = saved;
    perform public.tasks_audit(p_group_id, 'task_area.control_directorates_saved', 'task_area', saved,
      jsonb_build_object('before', previous, 'after', selected));
  end if;
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_booking_can(p_group_id uuid, p_section_id uuid, p_area_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.has_permission(p_group_id, 'espacos:reservar-para-todos') or exists (
    select 1
    from public.memberships m
    join public.task_area_people(p_group_id) p on p.associate_id = m.associate_id
    join public.task_areas a on a.id = p.area_id
    where m.group_id = p_group_id and m.user_id = auth.uid()
      and case when p_area_id is null then a.section_id = p_section_id
        else p_section_id is null and a.id = p_area_id and a.members_from = 'dirigente' end);
$$;

CREATE OR REPLACE FUNCTION public.task_booking_delete(p_booking_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare b public.task_space_bookings%rowtype;
begin
  select * into b from public.task_space_bookings where id = p_booking_id for update;
  if b.id is null or not public.is_group_member(b.group_id) then raise exception 'reserva_nao_encontrada_ou_sem_permissao'; end if;
  if not public.task_booking_can(b.group_id, b.section_id, b.area_id) then raise exception 'reserva_so_pela_sua_secao'; end if;
  if not public.has_permission(b.group_id, 'espacos:reservar-para-todos') and b.booked_on < public.tasks_today() then
    raise exception 'reserva_de_sabado_passado';
  end if;
  delete from public.task_space_bookings where id = b.id;
  perform public.tasks_audit(b.group_id, 'task_booking.deleted', 'task_booking', b.id,
    jsonb_build_object('space_id', b.space_id, 'booked_on', b.booked_on));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_booking_save(p_group_id uuid, p_booking_id uuid, p_space_id uuid, p_booked_on date, p_starts_at time without time zone, p_ends_at time without time zone, p_event_id uuid, p_section_id uuid, p_area_id uuid, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- p_space_id nulo = "Fora da sede"
declare
  saved uuid; b public.task_space_bookings%rowtype; manager boolean := public.has_permission(p_group_id, 'espacos:reservar-para-todos');
  on_request boolean; new_status text;
begin
  if not public.is_group_member(p_group_id) then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  if not public.task_booking_can(p_group_id, p_section_id, p_area_id) then raise exception 'reserva_so_pela_sua_secao'; end if;
  if p_space_id is not null then
    select needs_request into on_request from public.task_spaces where id = p_space_id and group_id = p_group_id;
    if not found then raise exception 'escolha_o_espaco'; end if;
  end if;
  if p_booked_on is null then raise exception 'informe_a_data'; end if;
  if (p_starts_at is null) <> (p_ends_at is null) then raise exception 'informe_inicio_e_fim_ou_deixe_os_dois_vazios_dia_todo'; end if;
  if p_ends_at <= p_starts_at then raise exception 'o_fim_deve_ser_depois_do_inicio'; end if;
  perform public.tasks_section_of_group(p_group_id, p_section_id);
  if p_event_id is not null and not exists (select 1 from public.task_events where id = p_event_id and group_id = p_group_id) then
    raise exception 'evento_nao_encontrado_3';
  end if;
  if p_area_id is not null and not exists (select 1 from public.task_areas where id = p_area_id and group_id = p_group_id) then
    raise exception 'area_nao_encontrada_2';
  end if;
  if p_booking_id is not null then
    select * into b from public.task_space_bookings where id = p_booking_id and group_id = p_group_id for update;
    if b.id is null then raise exception 'reserva_nao_encontrada'; end if;
    if not public.task_booking_can(p_group_id, b.section_id, b.area_id) then raise exception 'reserva_so_pela_sua_secao'; end if;
  end if;
  if p_booked_on is distinct from b.booked_on and extract(isodow from p_booked_on) <> 6 then
    raise exception 'reserva_so_aos_sabados';
  end if;
  if not manager and least(p_booked_on, b.booked_on) < public.tasks_today() then raise exception 'reserva_de_sabado_passado'; end if;

  -- nos espaços "pedir", quem cede é que confirma: também a reserva de um Editor nasce como pedido. O que já foi confirmado
  -- continua assim enquanto espaço, dia e horário não mudam
  new_status := case
    when not coalesce(on_request, false) then 'confirmado'
    when b.id is not null and (b.space_id, b.booked_on, b.starts_at, b.ends_at)
      is not distinct from (p_space_id, p_booked_on, p_starts_at, p_ends_at) then b.status
    else 'pedido' end;
  if b.id is null then
    insert into public.task_space_bookings(group_id, space_id, booked_on, starts_at, ends_at, event_id, section_id, area_id,
      status, notes, created_by)
    values (p_group_id, p_space_id, p_booked_on, p_starts_at, p_ends_at, p_event_id, p_section_id, p_area_id,
      new_status, public.tasks_clean(p_notes), auth.uid())
    returning id into saved;
  else
    update public.task_space_bookings set space_id = p_space_id, booked_on = p_booked_on, starts_at = p_starts_at,
      ends_at = p_ends_at, event_id = p_event_id, section_id = p_section_id, area_id = p_area_id,
      notes = public.tasks_clean(p_notes), status = new_status
    where id = b.id returning id into saved;
  end if;
  perform public.tasks_audit(p_group_id, case when b.id is null then 'task_booking.created' else 'task_booking.updated' end,
    'task_booking', saved, jsonb_build_object('space_id', p_space_id, 'booked_on', p_booked_on, 'starts_at', p_starts_at,
    'ends_at', p_ends_at));
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_booking_set_status(p_booking_id uuid, p_status text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare b public.task_space_bookings%rowtype;
begin
  select * into b from public.task_space_bookings where id = p_booking_id for update;
  if b.id is null then raise exception 'reserva_nao_encontrada'; end if;
  perform public.tasks_require(b.group_id, 'espacos:confirmar-reservas');
  if p_status not in ('pedido', 'confirmado') then raise exception 'situacao_invalida'; end if;
  update public.task_space_bookings set status = p_status where id = b.id;
  perform public.tasks_audit(b.group_id, 'task_booking.status', 'task_booking', b.id, jsonb_build_object('from', b.status, 'to', p_status));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date, p_note text, p_associate_id uuid DEFAULT NULL::uuid, p_stage_id uuid DEFAULT NULL::uuid, p_quick boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  t public.tasks%rowtype; plan_year int; m date := date_trunc('month', p_period)::date; before jsonb;
  clean_note text := public.tasks_clean(p_note);
  -- data futura = prevista (a confirmar depois do dia); de quem não revisa, da fila sem sinal e do registro rápido = para revisar
  is_planned boolean := coalesce(p_done_on > public.tasks_today(), false);
  review text;
begin
  select * into t from public.tasks where id = p_task_id;
  if t.id is null or not public.can_read_tasks(t.group_id) then raise exception 'acao_nao_encontrada_ou_sem_permissao'; end if;
  if not (public.has_permission(t.group_id, 'acoes:marcar-todas') or (public.has_permission(t.group_id, 'acoes:marcar-minhas') and public.task_is_mine(t.id))) then
    raise exception 'so_quem_responde_pela_acao_ou_um_editor_das_acoes_marca_o';
  end if;
  select year into plan_year from public.task_plans where id = t.plan_id;
  if p_value is not null and p_value not in ('ok', 'nao', 'na') then raise exception 'marca_invalida'; end if;

  -- período
  if t.cadence in ('mensal', 'continua') and m is null then raise exception 'informe_o_mes'; end if;
  if t.cadence = 'continua' and extract(month from m)::smallint <> all(t.months) then
    raise exception 'a_acao_nao_e_acompanhada_nesse_mes';
  end if;
  if t.cadence = 'etapas' then
    if p_stage_id is null or not exists (select 1 from public.task_stages where id = p_stage_id and task_id = t.id) then
      raise exception 'informe_a_etapa';
    end if;
    m := null;
  elsif p_stage_id is not null then
    raise exception 'a_acao_nao_e_acompanhada_por_etapas';
  end if;
  if t.cadence = 'unica' then m := null; end if;

  -- unidade
  if p_section_id is not null and p_associate_id is not null then raise exception 'marque_uma_secao_ou_uma_pessoa'; end if;
  if t.unit = 'grupo' and (p_section_id is not null or p_associate_id is not null) then
    raise exception 'a_acao_e_acompanhada_pelo_grupo';
  end if;
  if t.unit = 'secao' then
    if p_associate_id is not null then raise exception 'a_acao_e_acompanhada_por_secao'; end if;
    if p_section_id is null and not t.group_line then raise exception 'escolha_a_secao'; end if;
    if p_section_id is not null and not exists (select 1 from public.task_sections where task_id = t.id and section_id = p_section_id) then
      raise exception 'a_acao_nao_e_acompanhada_nessa_secao';
    end if;
  end if;
  if t.unit = 'pessoa' then
    if p_section_id is not null then raise exception 'a_acao_e_acompanhada_por_pessoa'; end if;
    if p_associate_id is null or not exists (select 1 from public.task_people where task_id = t.id and associate_id = p_associate_id) then
      raise exception 'a_pessoa_nao_e_acompanhada_nesta_acao';
    end if;
  end if;
  if is_planned and p_value in ('nao', 'na') then raise exception 'data_futura_e_prevista_marque_ok_quando_acontecer'; end if;
  review := case when p_quick or not public.has_permission(t.group_id, 'acoes:revisar-acoes') then 'para_revisar' else 'revisado' end;

  select to_jsonb(c) - 'id' - 'group_id' into before from public.task_checks c
  where c.task_id = t.id and c.period is not distinct from m and c.stage_id is not distinct from p_stage_id
    and c.section_id is not distinct from p_section_id and c.associate_id is not distinct from p_associate_id;
  if p_value is null and p_done_on is null and clean_note is null then
    delete from public.task_checks
    where task_id = t.id and period is not distinct from m and stage_id is not distinct from p_stage_id
      and section_id is not distinct from p_section_id and associate_id is not distinct from p_associate_id;
  else
    insert into public.task_checks(task_id, group_id, period, stage_id, section_id, associate_id, value, done_on, note,
      updated_by, updated_at, planned, review_status, reviewed_by, reviewed_at)
    values (t.id, t.group_id, m, p_stage_id, p_section_id, p_associate_id, p_value, p_done_on, clean_note, auth.uid(), now(),
      is_planned, review, case when review = 'revisado' then auth.uid() end, case when review = 'revisado' then now() end)
    on conflict on constraint task_checks_unique do update set value = excluded.value, done_on = excluded.done_on,
      note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at, planned = excluded.planned,
      review_status = excluded.review_status, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at;
  end if;
  perform public.tasks_audit(t.group_id, 'task.checked', 'task', t.id, jsonb_build_object('period', m, 'stage_id', p_stage_id,
    'section_id', p_section_id, 'associate_id', p_associate_id, 'before', before,
    'after', jsonb_build_object('value', p_value, 'done_on', p_done_on, 'note', clean_note, 'planned', is_planned),
    'review_status', review, 'quick', p_quick));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_check_undo_review(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.task_checks;
  change jsonb;
  previous jsonb;
begin
  select * into c from public.task_checks where id = p_id for update;
  if not found or not public.has_permission(c.group_id, 'acoes:revisar-acoes') or c.review_status <> 'para_revisar' then
    raise exception 'marca_fora_da_revisao_ou_sem_permissao';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  select details into change from public.audit_events
  where group_id = c.group_id and entity_id = c.task_id::text and action = 'task.checked'
    and (details->>'period')::date is not distinct from c.period
    and (details->>'stage_id')::uuid is not distinct from c.stage_id
    and (details->>'section_id')::uuid is not distinct from c.section_id
    and (details->>'associate_id')::uuid is not distinct from c.associate_id
    and created_at = c.updated_at and actor_id is not distinct from c.updated_by
  order by id desc limit 1;
  if not found or change->'after' is distinct from jsonb_build_object(
    'value', c.value, 'done_on', c.done_on, 'note', c.note, 'planned', c.planned
  ) then raise exception 'sem_versao_anterior_confirmada_corrija_a_marca_no'; end if;
  previous := change->'before';
  if previous is null or previous = 'null'::jsonb then
    delete from public.task_checks where id = c.id;
  else
    update public.task_checks set value = previous->>'value', done_on = (previous->>'done_on')::date,
      note = previous->>'note', planned = (previous->>'planned')::boolean,
      updated_by = auth.uid(), updated_at = now(), review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
    where id = c.id;
  end if;
  perform public.tasks_audit(c.group_id, 'task.check_review_undone', 'task', c.task_id,
    jsonb_build_object('check_id', c.id, 'reason', trim(p_reason), 'before', change->'after', 'after', previous));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_edit_undo_review(p_id uuid, p_event boolean, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  target record;
  entity text := case when p_event then 'task_event' else 'task' end;
  change record;
  previous jsonb;
  current_state jsonb;
  restored_fields text[] := case when p_event then array['title', 'short', 'time_text', 'location', 'theme', 'link', 'notes']
    else array['title', 'short', 'date_text', 'notes'] end;
  review_fields text[] := array['review_status', 'reviewed_at', 'reviewed_by'];
begin
  if p_event then
    select group_id, review_status, updated_at, reviewed_at into target from public.task_events where id = p_id for update;
  else
    select group_id, review_status, updated_at, reviewed_at into target from public.tasks where id = p_id for update;
  end if;
  if not found or not public.has_permission(target.group_id, 'acoes:revisar-acoes') or target.review_status <> 'para_revisar' then
    raise exception 'registro_fora_da_revisao_ou_sem_permissao';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  select id, action, details, created_at into change from public.audit_events
  where group_id = target.group_id and entity_type = entity and entity_id = p_id::text
    and action in (entity || '.updated', 'task_event.outcome')
  order by id desc limit 1;
  if not found or change.created_at is distinct from target.updated_at or change.created_at <= target.reviewed_at then
    raise exception 'sem_versao_anterior_confirmada_corrija_o_registro_pelo';
  end if;
  previous := change.details->'before';
  if p_event and change.action = 'task_event.outcome' then
    perform public.task_event_outcome_set(p_id, change.details->>'before');
  else
    current_state := case when p_event then public.task_event_snapshot(p_id) else public.task_snapshot(p_id) end;
    if change.details->'after' is distinct from current_state or previous is null or previous = 'null'::jsonb
      or previous - (restored_fields || review_fields) is distinct from current_state - (restored_fields || review_fields) then
      raise exception 'esta_alteracao_requer_correcao_pelo_formulario';
    end if;
    if p_event then
      update public.task_events set title = previous->>'title', short = previous->>'short', time_text = previous->>'time_text',
        location = previous->>'location', theme = previous->>'theme', link = previous->>'link', notes = previous->>'notes',
        updated_at = now() where id = p_id;
    else
      update public.tasks set title = previous->>'title', short = previous->>'short',
        date_text = previous->>'date_text', notes = previous->>'notes', updated_at = now() where id = p_id;
    end if;
  end if;
  if p_event then
    perform public.tasks_review(target.group_id, null, array[p_id], null);
  else
    perform public.tasks_review(target.group_id, array[p_id], null, null);
  end if;
  perform public.tasks_audit(target.group_id, entity || '.review_undone', entity, p_id,
    jsonb_build_object('reason', trim(p_reason), 'audit_id', change.id));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_for_edit(p_event_id uuid) RETURNS public.task_events
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'acoes:criar') then raise exception 'evento_nao_encontrado_ou_sem_permissao'; end if;
  if not public.has_permission(e.group_id, 'acoes:editar-eventos') and e.created_by is distinct from auth.uid()
    and not exists (select 1 from public.tasks t where t.event_id = e.id and public.task_is_mine(t.id)) then
    raise exception 'so_quem_criou_o_evento_quem_responde_por_ele_ou_um_editor';
  end if;
  return e;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_outcome_set(p_event_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.can_read_tasks(e.group_id) then raise exception 'evento_nao_encontrado_ou_sem_permissao'; end if;
  -- quem revisa também: desfazer uma alteração devolve a situação anterior
  if not (public.has_permission(e.group_id, 'acoes:marcar-todas') or public.has_permission(e.group_id, 'acoes:revisar-acoes')
    or (public.has_permission(e.group_id, 'acoes:marcar-minhas') and public.task_event_is_mine(e.id))) then
    raise exception 'so_quem_responde_pelo_evento_ou_um_editor_das_acoes_confirma';
  end if;
  if p_outcome is not null and p_outcome not in ('realizado', 'cancelado') then raise exception 'situacao_invalida'; end if;
  if p_outcome = 'realizado' and e.starts_on > public.tasks_today() then
    raise exception 'o_evento_ainda_nao_comecou_para_mudar_a_data_edite_o_evento';
  end if;
  update public.task_events set outcome = p_outcome, outcome_by = auth.uid(), outcome_at = now(), updated_at = now()
  where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.outcome', 'task_event', e.id,
    jsonb_build_object('before', e.outcome, 'after', p_outcome));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_registration_until date, p_link text, p_notes text, p_section_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; before jsonb; e public.task_events%rowtype;
begin
  -- mudar um evento: task_event_for_edit confere
  if not public.has_permission(p_group_id, 'acoes:criar') then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  if not exists (select 1 from public.task_plans where id = p_plan_id and group_id = p_group_id) then
    raise exception 'plano_nao_encontrado';
  end if;
  if not exists (select 1 from public.task_organizers where id = p_organizer_id and group_id = p_group_id) then
    raise exception 'escolha_o_orgao_do_evento';
  end if;
  if public.tasks_clean(p_title) is null then raise exception 'informe_o_nome_do_evento'; end if;
  if p_starts_on is null then raise exception 'informe_a_data_do_evento'; end if;
  if p_ends_on is not null and p_ends_on < p_starts_on then raise exception 'o_fim_do_evento_deve_ser_depois_do_inicio'; end if;
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'secao_nao_encontrada_no_grupo';
  end if;
  if p_event_id is null then
    insert into public.task_events(group_id, plan_id, organizer_id, title, short, starts_on, ends_on, time_text, location,
      theme, registration_until, link, notes, created_by)
    values (p_group_id, p_plan_id, p_organizer_id, public.tasks_clean(p_title), public.tasks_clean(p_short), p_starts_on,
      nullif(p_ends_on, p_starts_on), public.tasks_clean(p_time_text), public.tasks_clean(p_location),
      public.tasks_clean(p_theme), p_registration_until, public.tasks_clean(p_link),
      app_private.clean_multiline_text(p_notes), auth.uid())
    returning id into saved;
  else
    e := public.task_event_for_edit(p_event_id);
    if e.group_id <> p_group_id then raise exception 'evento_nao_encontrado_3'; end if;
    before := public.task_event_snapshot(e.id);
    update public.task_events set plan_id = p_plan_id, organizer_id = p_organizer_id, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), starts_on = p_starts_on, ends_on = nullif(p_ends_on, p_starts_on),
      time_text = public.tasks_clean(p_time_text), location = public.tasks_clean(p_location),
      theme = public.tasks_clean(p_theme), registration_until = p_registration_until,
      link = public.tasks_clean(p_link), notes = app_private.clean_multiline_text(p_notes),
      updated_at = now()
    where id = e.id returning id into saved;
    -- as ações do evento acompanham a troca de plano
    update public.tasks set plan_id = p_plan_id where event_id = saved and plan_id <> p_plan_id;
  end if;
  delete from public.task_event_sections where event_id = saved and section_id <> all(coalesce(p_section_ids, '{}'));
  insert into public.task_event_sections(event_id, section_id, group_id)
  select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  perform public.tasks_audit(p_group_id, case when before is null then 'task_event.created' else 'task_event.updated' end,
    'task_event', saved, jsonb_build_object('before', before, 'after', public.task_event_snapshot(saved)));
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_for_edit(p_task_id uuid) RETURNS public.tasks
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if t.id is null or not public.has_permission(t.group_id, 'acoes:criar') then raise exception 'acao_nao_encontrada_ou_sem_permissao'; end if;
  if not public.has_permission(t.group_id, 'acoes:editar-acoes')
    -- a ação do evento é gravada junto com ele
    and not (t.kind = 'evento' and public.has_permission(t.group_id, 'acoes:editar-eventos'))
    and t.created_by is distinct from auth.uid() and not public.task_is_mine(t.id) then
    raise exception 'so_quem_responde_pela_acao_quem_a_criou_ou_um_editor_das';
  end if;
  return t;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_group_row_color_save(p_group_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform public.tasks_require(p_group_id, 'acoes:configurar');
  insert into public.task_display_settings(group_id, group_row_color) values (p_group_id, p_color)
  on conflict (group_id) do update set group_row_color = excluded.group_row_color;
  perform public.tasks_audit(p_group_id, 'task_group_row_color.saved', 'task_display_settings', p_group_id,
    jsonb_build_object('color', p_color));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_organizer_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare o public.task_organizers%rowtype;
begin
  select * into o from public.task_organizers where id = p_id;
  if o.id is null then raise exception 'orgao_nao_encontrado'; end if;
  perform public.tasks_require(o.group_id, 'acoes:configurar');
  if exists (select 1 from public.task_events where organizer_id = o.id) then
    raise exception 'o_orgao_tem_eventos_mude_os_eventos_de_orgao_antes_de_apagar';
  end if;
  delete from public.task_organizers where id = o.id;
  perform public.tasks_audit(o.group_id, 'task_organizer.deleted', 'task_organizer', o.id, jsonb_build_object('name', o.name));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean, p_commemorative boolean, p_courses boolean DEFAULT NULL::boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid;
begin
  perform public.tasks_require(p_group_id, 'acoes:configurar');
  if public.tasks_clean(p_name) is null then raise exception 'informe_o_nome_do_orgao'; end if;
  if p_id is null then
    insert into public.task_organizers(group_id, name, short, external, position, commemorative, courses)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), coalesce(p_external, true),
      (select coalesce(max(position), -1) + 1 from public.task_organizers where group_id = p_group_id),
      coalesce(p_commemorative, false), coalesce(p_courses, false))
    returning id into saved;
  else
    update public.task_organizers set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short),
      external = coalesce(p_external, external), commemorative = coalesce(p_commemorative, commemorative),
      courses = coalesce(p_courses, courses)
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'orgao_nao_encontrado'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_organizer.saved', 'task_organizer', saved,
    jsonb_build_object('name', p_name, 'commemorative', p_commemorative, 'courses', p_courses));
  return saved;
exception when unique_violation then raise exception 'ja_existe_um_orgao_com_esse_nome';
end;
$$;

CREATE OR REPLACE FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text, p_super_saturday date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans%rowtype; m date := date_trunc('month', p_month)::date;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'plano_nao_encontrado'; end if;
  perform public.tasks_require(p.group_id, 'acoes:planejar');
  perform public.tasks_section_of_group(p.group_id, p_service_section_id);
  if m is null then raise exception 'informe_o_mes'; end if;
  if p_super_saturday is not null
    and (extract(isodow from p_super_saturday) <> 6 or date_trunc('month', p_super_saturday)::date <> m) then
    raise exception 'o_supersabado_deve_ser_um_sabado_do_mes';
  end if;
  if p_service_section_id is null and public.tasks_clean(p_notes) is null and p_super_saturday is null then
    delete from public.task_plan_months where plan_id = p.id and month = m;
  else
    insert into public.task_plan_months(plan_id, month, group_id, service_section_id, notes, super_saturday)
    values (p.id, m, p.group_id, p_service_section_id, public.tasks_clean(p_notes), p_super_saturday)
    on conflict (plan_id, month) do update set service_section_id = excluded.service_section_id, notes = excluded.notes,
      super_saturday = excluded.super_saturday;
  end if;
  perform public.tasks_audit(p.group_id, 'task_plan.month_saved', 'task_plan', p.id,
    jsonb_build_object('month', m, 'service_section_id', p_service_section_id, 'super_saturday', p_super_saturday));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_plan_saturday_place_set(p_plan_id uuid, p_day date, p_place text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Onde é a atividade de um sábado do plano (sede, extrassede ou só adultos); vazio tira.
declare p public.task_plans%rowtype; v_place text := nullif(trim(coalesce(p_place, '')), ''); v_before text;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'plano_nao_encontrado'; end if;
  perform public.tasks_require(p.group_id, 'acoes:planejar');
  if p_day is null or extract(isodow from p_day) <> 6 or p_day < date_trunc('month', p.starts_on)::date
    or p_day > make_date(p.year, 12, 31) then
    raise exception 'o_dia_deve_ser_um_sabado_do_plano';
  end if;
  if v_place is not null and v_place <> all (array['sede', 'extrassede', 'adultos']) then
    raise exception 'local_do_sabado_invalido';
  end if;
  select place into v_before from public.task_plan_saturdays where plan_id = p.id and saturday = p_day;
  if v_before is not distinct from v_place then return; end if;
  if v_place is null then
    delete from public.task_plan_saturdays where plan_id = p.id and saturday = p_day;
  else
    insert into public.task_plan_saturdays(plan_id, saturday, group_id, place) values (p.id, p_day, p.group_id, v_place)
    on conflict (plan_id, saturday) do update set place = excluded.place;
  end if;
  perform public.tasks_audit(p.group_id, 'task_plan.saturday_saved', 'task_plan', p.id,
    jsonb_build_object('day', p_day, 'before', jsonb_build_object('place', v_before), 'after', jsonb_build_object('place', v_place)));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_status text, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; clean_title text := public.tasks_clean(p_title);
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  clean_title := coalesce(clean_title, 'Programa de Grupo ' || p_year);
  if p_starts_on is null then raise exception 'informe_o_inicio_do_acompanhamento'; end if;
  if p_starts_on > make_date(p_year, 12, 31) then raise exception 'o_acompanhamento_deve_comecar_ate_o_fim_do_ano_do_plano'; end if;
  if coalesce(p_status, 'rascunho') not in ('rascunho', 'em_execucao', 'encerrado') then raise exception 'situacao_invalida'; end if;
  if exists (select 1 from public.task_plans where group_id = p_group_id and year = p_year and id is distinct from p_plan_id) then
    raise exception '%', public.err('ja_existe_o_plano_de', jsonb_build_array(p_year));
  end if;
  if p_plan_id is null then
    insert into public.task_plans(group_id, year, title, starts_on, status, notes)
    values (p_group_id, p_year, clean_title, date_trunc('month', p_starts_on)::date, coalesce(p_status, 'rascunho'),
      app_private.clean_multiline_text(p_notes))
    returning id into saved;
    perform public.tasks_audit(p_group_id, 'task_plan.created', 'task_plan', saved, jsonb_build_object('year', p_year));
  else
    update public.task_plans set year = p_year, title = clean_title, starts_on = date_trunc('month', p_starts_on)::date,
      status = coalesce(p_status, status), notes = app_private.clean_multiline_text(p_notes), updated_at = now()
    where id = p_plan_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'plano_nao_encontrado'; end if;
    perform public.tasks_audit(p_group_id, 'task_plan.updated', 'task_plan', saved, jsonb_build_object('year', p_year, 'status', p_status));
  end if;
  return saved;
end;
$$;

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
  -- mudar uma ação: task_for_edit confere
  if not public.has_permission(p_group_id, 'acoes:criar') then raise exception 'sem_permissao_para_esta_alteracao'; end if;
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

CREATE OR REPLACE FUNCTION public.task_space_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s public.task_spaces%rowtype;
begin
  select * into s from public.task_spaces where id = p_id;
  if s.id is null then raise exception 'espaco_nao_encontrado_2'; end if;
  perform public.tasks_require(s.group_id, 'espacos:configurar');
  if exists (select 1 from public.task_space_bookings where space_id = s.id and booked_on >= public.tasks_today()) then
    raise exception 'o_espaco_tem_reservas_futuras_cancele_as_antes_de_apagar';
  end if;
  delete from public.task_spaces where id = s.id;
  perform public.tasks_audit(s.group_id, 'task_space.deleted', 'task_space', s.id, jsonb_build_object('name', s.name));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean, p_request_url text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- p_request_url: nulo = não muda; vazio = tira o link
declare saved uuid; url text := nullif(trim(p_request_url), '');
begin
  perform public.tasks_require(p_group_id, 'espacos:configurar');
  if public.tasks_clean(p_name) is null then raise exception 'informe_o_nome_do_espaco'; end if;
  if url !~ '^https://[^[:space:]]+$' or char_length(url) > 500 then raise exception 'link_do_pedido_invalido'; end if;
  if p_id is null then
    insert into public.task_spaces(group_id, name, needs_request, request_url, position)
    values (p_group_id, public.tasks_clean(p_name), coalesce(p_needs_request, false), url,
      (select coalesce(max(position), -1) + 1 from public.task_spaces where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_spaces set name = public.tasks_clean(p_name), needs_request = coalesce(p_needs_request, needs_request),
      request_url = case when p_request_url is null then request_url else url end
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'espaco_nao_encontrado_2'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_space.saved', 'task_space', saved, jsonb_build_object('name', p_name));
  return saved;
exception when unique_violation then raise exception 'ja_existe_um_espaco_com_esse_nome';
end;
$$;

CREATE OR REPLACE FUNCTION public.tasks_contributor_review() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_permission(new.group_id, 'acoes:revisar-acoes')
    and (public.has_permission(new.group_id, 'acoes:criar') or public.has_permission(new.group_id, 'acoes:marcar-minhas')) then
    new.review_status := 'para_revisar';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.tasks_order(p_group_id uuid, p_kind text, p_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare tbl text;
begin
  perform public.tasks_require(p_group_id, case when p_kind = 'espacos' then 'espacos:configurar' else 'acoes:configurar' end);
  tbl := case p_kind when 'orgaos' then 'task_organizers' when 'areas' then 'task_areas' when 'espacos' then 'task_spaces' end;
  if tbl is null then raise exception 'lista_invalida'; end if;
  execute format('update public.%I t set position = o.pos - 1 from unnest($2) with ordinality o(id, pos)
    where t.id = o.id and t.group_id = $1', tbl) using p_group_id, p_ids;
  perform public.tasks_audit(p_group_id, 'tasks.reordered', p_kind, null, jsonb_build_object('ids', p_ids));
end;
$_$;

CREATE OR REPLACE FUNCTION public.tasks_require(p_group_id uuid, p_permission text) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.has_permission(p_group_id, p_permission) then raise exception 'so_editores_das_acoes_podem_fazer_esta_alteracao'; end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.tasks_review(p_group_id uuid, p_task_ids uuid[], p_event_ids uuid[], p_check_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare total integer := 0; n integer;
begin
  if not public.has_permission(p_group_id, 'acoes:revisar-acoes') then raise exception 'so_um_editor_das_acoes_revisa'; end if;
  update public.tasks set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_task_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  update public.task_events set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_event_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  update public.task_checks set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_check_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  perform public.tasks_audit(p_group_id, 'tasks.reviewed', 'group', p_group_id, jsonb_build_object(
    'task_ids', coalesce(p_task_ids, '{}'), 'event_ids', coalesce(p_event_ids, '{}'), 'check_ids', coalesce(p_check_ids, '{}'),
    'count', total));
  return total;
end;
$$;

create or replace function public.attendance_forecast_set(p_group_id uuid, p_session_id uuid, p_associate_id uuid,
  p_date_revision integer, p_mark text, p_note text) returns void
language plpgsql security definer set search_path to ''
as $$
declare
  session public.attendance_sessions%rowtype;
  can_admin boolean;
  clean_note text := nullif(trim(p_note), '');
begin
  if not public.is_group_member(p_group_id) then raise exception 'sem_permissao_previsao'; end if;
  select * into session from public.attendance_sessions
    where id = p_session_id and group_id = p_group_id for update;
  if not found then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  can_admin := public.has_permission(p_group_id, 'presenca:responder-por-outros');
  if not can_admin and not exists (
      select 1 from public.memberships m
      where m.group_id = p_group_id and m.user_id = auth.uid() and m.associate_id = p_associate_id
    ) then raise exception 'sem_permissao_previsao'; end if;
  if not exists (select 1 from public.associates a where a.id = p_associate_id and a.group_id = p_group_id
      and a.branch = 'adulto' and a.deletion_due_on is null) then raise exception 'sem_permissao_previsao'; end if;
  if session.day is null or session.date_revision is distinct from p_date_revision then
    raise exception 'data_da_previsao_mudou';
  end if;
  if not can_admin and session.day < (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'previsao_passada';
  end if;
  -- sem marca = limpar: a célula volta a "sem resposta"
  if p_mark is null then
    delete from public.attendance_adult_forecasts f
    where f.session_id = session.id and f.associate_id = p_associate_id;
    if found then
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'attendance.forecast_cleared', 'attendance_session', session.id::text,
        jsonb_build_object('associate_id', p_associate_id, 'day', session.day));
    end if;
    return;
  end if;
  if p_mark not in ('sim', 'nao', 'na') or char_length(clean_note) > 500 then
    raise exception 'resposta_de_previsao_invalida';
  end if;
  insert into public.attendance_adult_forecasts as f (session_id, associate_id, mark, note)
  values (session.id, p_associate_id, p_mark, clean_note)
  on conflict (session_id, associate_id) do update
    set mark = excluded.mark, note = excluded.note, review_status = 'revisado'
    where (f.mark, f.note, f.review_status) is distinct from (excluded.mark, excluded.note, 'revisado');
  if found then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.forecast_set', 'attendance_session', session.id::text,
      jsonb_build_object('associate_id', p_associate_id, 'mark', p_mark, 'day', session.day));
  end if;
end;
$$;

create or replace function public.adjustable_permissions() returns text[]
language sql immutable set search_path to ''
as $$
  select array[
    'controle:editar', 'presenca:responder-por-outros',
    'acoes:ver', 'acoes:marcar-minhas', 'acoes:marcar-todas', 'acoes:criar', 'acoes:editar-acoes', 'acoes:editar-eventos',
    'acoes:revisar-acoes', 'acoes:planejar', 'acoes:configurar',
    'espacos:reservar-para-todos', 'espacos:confirmar-reservas', 'espacos:configurar',
    'usuarios:gerenciar', 'dados:exportar', 'dados:importar'
  ];
$$;

revoke all on function public.can_import_tasks(uuid) from public;
grant execute on function public.can_import_tasks(uuid) to authenticated;
revoke all on function public.tasks_require(uuid, text) from public;
revoke all on function public.adjustable_permissions() from public;

drop function if exists public.can_write_tasks(uuid);
drop function if exists public.can_manage_tasks(uuid);

-- quem cuida das reservas lê as tabelas mesmo sem ver as Ações; os outros, só por task_bookings_data
drop policy if exists "members read task_space_bookings" on public.task_space_bookings;
drop policy if exists "tasks readers read task_space_bookings" on public.task_space_bookings;
create policy "tasks readers read task_space_bookings" on public.task_space_bookings for select using (group_id = any ((select public.my_group_ids('read_spaces'::text))::uuid[]));
drop policy if exists "members read task_spaces" on public.task_spaces;
drop policy if exists "tasks readers read task_spaces" on public.task_spaces;
create policy "tasks readers read task_spaces" on public.task_spaces for select using (group_id = any ((select public.my_group_ids('read_spaces'::text))::uuid[]));

commit;
