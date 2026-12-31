-- Ações, etapa 5 do ano único (docs/acoes/plano-ano-unico.md): balanço, encerramento e montagem do ano seguinte.
begin;

alter table public.tasks add column if not exists continues_id uuid;
alter table public.task_events add column if not exists continues_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_continues_id_fkey') then
    alter table public.tasks add constraint tasks_continues_id_fkey foreign key (continues_id) references public.tasks(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'task_events_continues_id_fkey') then
    alter table public.task_events add constraint task_events_continues_id_fkey foreign key (continues_id) references public.task_events(id) on delete set null;
  end if;
end;
$$;
create index if not exists tasks_continues_idx on public.tasks using btree (continues_id);
create index if not exists task_events_continues_idx on public.task_events using btree (continues_id);

CREATE OR REPLACE FUNCTION public.task_responsibles_copy(p_task_id uuid, p_active boolean) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id, 'service', r.service)
    order by r.position), '[]') from public.task_responsibles r left join public.associates a on a.id = r.associate_id
  where r.task_id = p_task_id and (not p_active or a.id is null or (a.active and a.branch = 'adulto' and a.deletion_due_on is null));
$$;
REVOKE ALL ON FUNCTION public.task_responsibles_copy(p_task_id uuid, p_active boolean) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.task_people_copy(p_task_id uuid, p_active boolean) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select array(select p.associate_id from public.task_people p join public.associates a on a.id = p.associate_id
    where p.task_id = p_task_id and (not p_active or (a.active and a.deletion_due_on is null)) order by p.position);
$$;
REVOKE ALL ON FUNCTION public.task_people_copy(p_task_id uuid, p_active boolean) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.task_origins_copy(p_task_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(case when indicator_code is not null then jsonb_build_object('kind', 'indicador', 'code', indicator_code)
    else jsonb_build_object('kind', 'outra', 'name', label) end order by position), '[]')
  from public.task_origins where task_id = p_task_id;
$$;
REVOKE ALL ON FUNCTION public.task_origins_copy(p_task_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.task_event_copy(p_event_id uuid, p_plan_id uuid, p_day date, p_date_pending boolean, p_carry boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.task_events; t public.tasks; shift int; lead int; saved uuid; followed uuid; refs jsonb; people uuid[]; starts date;
begin
  select * into e from public.task_events where id = p_event_id;
  select * into t from public.tasks where event_id = e.id and kind = 'evento';
  shift := p_day - e.starts_on;
  saved := public.task_event_save(e.group_id, null, p_plan_id, e.organizer_id, e.title, e.short, p_day, e.ends_on + shift,
    e.time_text, e.location, null, null, null, null,
    array(select section_id from public.task_event_sections where event_id = e.id));
  perform public.task_pending_set('evento', saved, array(select f from unnest(e.pending_fields) f where f in ('horario', 'local'))
    || case when p_date_pending then array['data'] else '{}'::text[] end);
  perform public.task_event_color_set(saved, e.color);
  if e.holiday then perform public.task_event_holiday_set(saved, true); end if;
  if exists (select 1 from public.task_event_parts where event_id = e.id) then
    perform public.task_event_parts_set(saved, (select jsonb_agg(jsonb_build_object('mode', mode,
      'starts_on', starts_on + shift, 'ends_on', ends_on + shift, 'location', location) order by starts_on, position)
      from public.task_event_parts where event_id = e.id));
  end if;
  if p_carry then update public.task_events set continues_id = e.id where id = saved; end if;
  if t.id is null then return saved; end if;
  lead := (extract(year from age(date_trunc('month', e.starts_on), date_trunc('month', t.starts_on))) * 12
    + extract(month from age(date_trunc('month', e.starts_on), date_trunc('month', t.starts_on))))::int;
  starts := (date_trunc('month', p_day) - make_interval(months => greatest(coalesce(lead, 0), 0)))::date;
  if p_carry then starts := greatest(starts, (select date_trunc('month', starts_on)::date from public.task_plans where id = p_plan_id)); end if;
  refs := public.task_responsibles_copy(t.id, p_carry);
  people := public.task_people_copy(t.id, p_carry);
  followed := public.task_save(e.group_id, null, p_plan_id, 'evento', t.cadence, t.title, t.short, saved, starts, null, null, t.months,
    array(select section_id from public.task_sections where task_id = t.id), t.remind_days, null, refs, public.task_origins_copy(t.id),
    case when t.unit = 'pessoa' and cardinality(people) = 0 then 'grupo' else t.unit end, t.group_line, people, 'dia', '[]',
    case when 'responsavel' = any(t.pending_fields) or refs = '[]' then array['responsavel'] else '{}'::text[] end);
  if p_carry then update public.tasks set continues_id = t.id where id = followed; end if;
  return saved;
end;
$$;
REVOKE ALL ON FUNCTION public.task_event_copy(p_event_id uuid, p_plan_id uuid, p_day date, p_date_pending boolean, p_carry boolean) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.task_event_duplicate(p_event_id uuid, p_copies jsonb) RETURNS uuid[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.task_events; plan public.task_plans; item jsonb; day date; created uuid[] := '{}';
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.has_permission(e.group_id, 'acoes:criar') then raise exception 'evento_nao_encontrado_ou_sem_permissao'; end if;
  -- duas pessoas (ou dois cliques) duplicando ao mesmo tempo: a segunda espera e encontra as cópias da primeira
  select * into plan from public.task_plans where id = e.plan_id for update;
  if jsonb_typeof(coalesce(p_copies, '[]')) <> 'array' or jsonb_array_length(coalesce(p_copies, '[]')) = 0 then
    raise exception 'informe_a_data_de_cada_copia';
  end if;
  if jsonb_array_length(p_copies) > 24 then raise exception 'no_maximo_24_copias'; end if;
  for item in select value from jsonb_array_elements(p_copies) loop
    day := nullif(item->>'starts_on', '')::date;
    if day is null then raise exception 'informe_a_data_de_cada_copia'; end if;
    if day < plan.starts_on or day > make_date(plan.year, 12, 31) then
      raise exception '%', public.err('a_copia_fica_fora_do_ano', jsonb_build_array(plan.year));
    end if;
    -- nome e data distinguem os eventos na importação por CSV
    if exists (select 1 from public.task_events x where x.plan_id = e.plan_id and x.starts_on = day
      and lower(x.title) = lower(e.title)) then
      raise exception '%', public.err('ja_existe_este_evento_na_data', jsonb_build_array(to_char(day, 'DD/MM/YYYY')));
    end if;
    created := created || public.task_event_copy(e.id, e.plan_id, day, coalesce((item->>'date_pending')::boolean, false), false);
  end loop;
  return created;
end;
$$;
REVOKE ALL ON FUNCTION public.task_event_duplicate(p_event_id uuid, p_copies jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_duplicate(p_event_id uuid, p_copies jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.task_year_carry(p_plan_id uuid, p_task_ids uuid[], p_events jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  plan public.task_plans; e public.task_events; t public.tasks; item jsonb; day date; years int; same uuid; saved uuid;
  refs jsonb; people uuid[]; created int := 0;
begin
  select * into plan from public.task_plans where id = p_plan_id for update;
  if plan.id is null or not public.has_permission(plan.group_id, 'acoes:criar') then raise exception 'plano_nao_encontrado'; end if;
  perform public.task_year_check(plan.id, '{acoes:editar-acoes,acoes:editar-eventos}');
  for item in select value from jsonb_array_elements(coalesce(p_events, '[]')) loop
    select x.* into e from public.task_events x where x.id = (item->>'event_id')::uuid and x.group_id = plan.group_id;
    if e.id is null then raise exception 'evento_nao_encontrado_3'; end if;
    if (select year from public.task_plans where id = e.plan_id) >= plan.year then raise exception 'so_se_traz_de_um_ano_anterior'; end if;
    continue when exists (select 1 from public.task_events where plan_id = plan.id and continues_id = e.id);
    day := nullif(item->>'starts_on', '')::date;
    if day is null then raise exception 'informe_a_data_de_cada_copia'; end if;
    if day < plan.starts_on or day > make_date(plan.year, 12, 31) then
      raise exception '%', public.err('a_data_do_evento_fica_fora_do_ano', jsonb_build_array(e.title, plan.year));
    end if;
    select id into same from public.task_events where plan_id = plan.id and starts_on = day and lower(title) = lower(e.title);
    if same is null then
      saved := public.task_event_copy(e.id, plan.id, day, coalesce((item->>'date_pending')::boolean, false), true);
      if (item->>'to_review')::boolean then
        update public.task_events set review_status = 'para_revisar', reviewed_by = null, reviewed_at = null where id = saved;
      end if;
      created := created + 1;
    else
      update public.task_events set continues_id = e.id where id = same and continues_id is null;
    end if;
  end loop;
  for t in select x.* from public.tasks x where x.id = any(p_task_ids) order by x.position, x.created_at loop
    if t.group_id <> plan.group_id then raise exception 'acao_nao_encontrada'; end if;
    if t.kind = 'evento' then raise exception 'a_acao_do_evento_segue_o_evento'; end if;
    years := plan.year - (select year from public.task_plans where id = t.plan_id);
    if years <= 0 then raise exception 'so_se_traz_de_um_ano_anterior'; end if;
    continue when exists (select 1 from public.tasks where plan_id = plan.id and continues_id = t.id);
    select id into same from public.tasks where plan_id = plan.id and kind = t.kind and continues_id is null
      and lower(title) = lower(t.title) order by position limit 1;
    if same is not null then
      update public.tasks set continues_id = t.id where id = same;
      continue;
    end if;
    refs := public.task_responsibles_copy(t.id, true);
    people := public.task_people_copy(t.id, true);
    saved := public.task_save(plan.group_id, null, plan.id, t.kind, t.cadence, t.title, t.short,
      (select id from public.task_events where plan_id = plan.id and continues_id = t.event_id limit 1),
      case when t.starts_on is not null then greatest((t.starts_on + make_interval(years => years))::date, plan.starts_on) end,
      (t.due_on + make_interval(years => years))::date,
      -- "30.01" era do outro ano; "todo mês" continua valendo
      case when t.kind in ('continua', 'sem_data') and t.date_text !~ '[0-9]{4}' then t.date_text end,
      t.months, array(select section_id from public.task_sections where task_id = t.id), t.remind_days, t.notes, refs,
      public.task_origins_copy(t.id), case when t.unit = 'pessoa' and cardinality(people) = 0 then 'grupo' else t.unit end,
      t.group_line, people, t.due_kind,
      (select coalesce(jsonb_agg(jsonb_build_object('label', label,
        'starts_on', greatest((starts_on + make_interval(years => years))::date, plan.starts_on),
        'ends_on', greatest((ends_on + make_interval(years => years))::date, plan.starts_on)) order by position), '[]')
        from public.task_stages where task_id = t.id),
      case when 'responsavel' = any(t.pending_fields) or refs = '[]' then array['responsavel'] else '{}'::text[] end);
    if t.color is not null then perform public.task_color_set(saved, t.color); end if;
    update public.tasks set continues_id = t.id where id = saved;
    created := created + 1;
  end loop;
  return created;
end;
$$;
REVOKE ALL ON FUNCTION public.task_year_carry(p_plan_id uuid, p_task_ids uuid[], p_events jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_year_carry(p_plan_id uuid, p_task_ids uuid[], p_events jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.task_event_flag_review(p_event_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Sinalizar um evento para revisar: quem cria nas Ações, em qualquer evento, também com o ano aprovado (o evento não
-- muda). `updated_at` novo: "Desfazer" na revisão não volta uma alteração que já tinha sido aceita.
declare e public.task_events;
begin
  select * into e from public.task_events where id = p_event_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'acoes:criar') then raise exception 'evento_nao_encontrado_ou_sem_permissao'; end if;
  perform public.task_year_check(e.plan_id);
  if e.review_status = 'para_revisar' then return; end if;
  update public.task_events set review_status = 'para_revisar', reviewed_by = null, reviewed_at = null, updated_at = now() where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.flagged', 'task_event', e.id, jsonb_build_object('title', e.title));
end;
$$;
REVOKE ALL ON FUNCTION public.task_event_flag_review(p_event_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_flag_review(p_event_id uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.task_checks_settle(p_plan_id uuid, p_cells jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c jsonb; mark public.task_checks; done int := 0;
begin
  for c in select value from jsonb_array_elements(coalesce(p_cells, '[]')) loop
    if not exists (select 1 from public.tasks where id = (c->>'task_id')::uuid and plan_id = p_plan_id) then
      raise exception 'acao_nao_encontrada';
    end if;
    select x.* into mark from public.task_checks x where x.task_id = (c->>'task_id')::uuid
      and x.period is not distinct from (c->>'period')::date and x.stage_id is not distinct from (c->>'stage_id')::uuid
      and x.section_id is not distinct from (c->>'section_id')::uuid and x.associate_id is not distinct from (c->>'associate_id')::uuid;
    continue when mark.id is not null and not mark.planned and (mark.value is not null or mark.done_on is not null);
    perform public.task_check_set((c->>'task_id')::uuid, (c->>'period')::date, (c->>'section_id')::uuid, 'nao', null, mark.note,
      (c->>'associate_id')::uuid, (c->>'stage_id')::uuid);
    done := done + 1;
  end loop;
  return done;
end;
$$;
REVOKE ALL ON FUNCTION public.task_checks_settle(p_plan_id uuid, p_cells jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_checks_settle(p_plan_id uuid, p_cells jsonb) TO authenticated;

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
  links jsonb := '{}';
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
      if r ? 'continues' then links := links || jsonb_build_object(v_saved::text, r->>'continues'); end if;
    exception when others then
      raise exception '%', public.err('acoes_eventos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  -- por último: o evento do ano anterior pode vir depois no arquivo
  update public.task_events e set continues_id = o.id from jsonb_each_text(links) l join public.task_events o
    on o.id = nullif(l.value, '')::uuid and o.group_id = p_group_id where e.id = l.key::uuid;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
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
  links jsonb := '{}';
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
      if r ? 'outcome' then
        perform public.task_outcome_set(v_saved, nullif(r->>'outcome', ''), r->>'outcome_note', nullif(r->>'outcome_on', '')::date);
      end if;
      perform public.import_set_id('tasks', null);
      if v_task is null then created := created + 1; else updated := updated + 1; end if;
      if r ? 'continues' then links := links || jsonb_build_object(v_saved::text, r->>'continues'); end if;
    exception when others then
      raise exception '%', public.err('acoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  -- por último: a ação do ano anterior pode vir depois no arquivo
  update public.tasks t set continues_id = o.id from jsonb_each_text(links) l join public.tasks o
    on o.id = nullif(l.value, '')::uuid and o.group_id = p_group_id where t.id = l.key::uuid;
  return jsonb_build_object('ações novas', created, 'ações atualizadas', updated);
end;
$$;

commit;
