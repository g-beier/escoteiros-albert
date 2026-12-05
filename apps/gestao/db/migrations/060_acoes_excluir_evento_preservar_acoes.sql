-- Preserva a ação mensal, suas caixas e o último mês de acompanhamento ao remover o evento.
alter table public.tasks drop constraint tasks_event_kind;
alter table public.tasks add constraint tasks_event_kind
  check (kind <> 'evento' or event_id is not null or due_on is not null);

create or replace function public.task_event_delete(p_event_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype; before jsonb; task_before jsonb; t record;
begin
  e := public.task_event_for_edit(p_event_id);
  before := public.task_event_snapshot(e.id);

  for t in select x.id from public.tasks x where x.event_id = e.id for update loop
    task_before := public.task_snapshot(t.id);
    update public.tasks set
      event_id = null,
      due_on = case when kind = 'evento' then coalesce(due_on, e.ends_on, e.starts_on) else due_on end,
      updated_at = now()
    where id = t.id;
    perform public.tasks_audit(e.group_id, 'task.updated', 'task', t.id,
      jsonb_build_object('before', task_before, 'after', public.task_snapshot(t.id), 'reason', 'evento excluído'));
  end loop;

  delete from public.task_events where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.deleted', 'task_event', e.id, jsonb_build_object('before', before));
end;
$$;

-- Uma ação de evento desvinculada pode continuar sendo editada com seu prazo registrado.
create or replace function public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind,
  p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date,
  p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text,
  p_responsibles jsonb, p_origins jsonb, p_unit text default 'grupo', p_group_line boolean default false,
  p_people uuid[] default '{}', p_due_kind text default 'dia', p_stages jsonb default '[]',
  p_pending_fields text[] default null) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on; due date := p_due_on; stage_ids uuid[] := '{}';
  st_id uuid; st_label text; st_from date; st_to date;
  v_unit text := coalesce(p_unit, 'grupo'); v_due_kind text := coalesce(p_due_kind, 'dia'); v_pending text[];
  v_months smallint[] := '{}';
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'Sem permissão para esta alteração'; end if;
  select * into plan from public.task_plans where id = p_plan_id and group_id = p_group_id;
  if plan.id is null then raise exception 'Plano não encontrado'; end if;
  if p_kind is null then raise exception 'Escolha o tipo da ação'; end if;
  if p_cadence is null then raise exception 'Escolha como a ação é acompanhada'; end if;
  if v_unit not in ('grupo', 'secao', 'pessoa') then raise exception 'Escolha por onde a ação é acompanhada'; end if;
  if v_due_kind not in ('dia', 'ate', 'mes') then raise exception 'Prazo inválido'; end if;
  if public.tasks_clean(p_title) is null then raise exception 'Informe o que é a ação'; end if;
  if p_event_id is not null then
    select * into ev from public.task_events where id = p_event_id and group_id = p_group_id;
    if ev.id is null then raise exception 'Evento não encontrado'; end if;
  elsif p_kind = 'evento' and not exists (
    select 1 from public.tasks
    where id = p_task_id and group_id = p_group_id and kind = 'evento' and event_id is null
  ) then
    raise exception 'Escolha o evento que a ação acompanha';
  end if;
  if p_cadence = 'continua' or (p_kind = 'sem_data' and p_cadence = 'unica') then
    v_months := array(select distinct m from unnest(p_months) m where m between 1 and 12 order by m);
  end if;
  if p_cadence = 'continua' and cardinality(v_months) = 0 then raise exception 'Marque os meses acompanhados'; end if;
  if jsonb_typeof(coalesce(p_stages, '[]')) <> 'array' then raise exception 'Etapas inválidas'; end if;
  if p_cadence = 'etapas' and jsonb_array_length(coalesce(p_stages, '[]')) = 0 then raise exception 'Informe as etapas'; end if;
  if v_unit = 'secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'Escolha as seções acompanhadas'; end if;
  if v_unit = 'pessoa' and coalesce(cardinality(p_people), 0) = 0 then raise exception 'Escolha as pessoas acompanhadas'; end if;
  if v_due_kind = 'mes' and due is null then raise exception 'Escolha o mês da ação'; end if;
  if v_due_kind = 'mes' then due := (date_trunc('month', due) + interval '1 month - 1 day')::date; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if due is not null and starts is not null and due < starts then raise exception 'A data da ação deve ser depois do início'; end if;
  -- campos a definir (043): nulo mantém os de antes
  if p_pending_fields is null then
    select pending_fields into v_pending from public.tasks where id = p_task_id;
    v_pending := coalesce(v_pending, '{}');
  else
    v_pending := array(select distinct f from unnest(p_pending_fields) f order by f);
    if not v_pending <@ array['data', 'responsavel'] then raise exception 'Campo a definir inválido'; end if;
  end if;
  if jsonb_typeof(coalesce(p_responsibles, '[]')) <> 'array' then raise exception 'Responsáveis inválidos'; end if;
  -- sem responsável só com o responsável marcado a definir
  if jsonb_array_length(coalesce(p_responsibles, '[]')) = 0 and not 'responsavel' = any(v_pending) then
    raise exception 'Escolha pelo menos um responsável ou marque o responsável como a definir';
  end if;

  if p_task_id is null then
    insert into public.tasks(group_id, plan_id, kind, cadence, title, short, event_id, starts_on, due_on, date_text, months,
      remind_days, notes, position, created_by, unit, group_line, due_kind, pending_fields)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, due, public.tasks_clean(p_date_text), v_months,
      p_remind_days, public.tasks_clean(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid(),
      v_unit, v_unit = 'secao' and coalesce(p_group_line, false), v_due_kind, v_pending)
    returning id into saved;
  else
    t := public.task_for_edit(p_task_id);
    if t.group_id <> p_group_id then raise exception 'Ação não encontrada'; end if;
    before := public.task_snapshot(t.id);
    update public.tasks set plan_id = p_plan_id, kind = p_kind, cadence = p_cadence, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), event_id = p_event_id, starts_on = starts, due_on = due,
      date_text = public.tasks_clean(p_date_text),
      months = v_months, remind_days = p_remind_days,
      notes = public.tasks_clean(p_notes), unit = v_unit, group_line = v_unit = 'secao' and coalesce(p_group_line, false),
      due_kind = v_due_kind, pending_fields = v_pending,
      updated_at = now()
    where id = t.id returning id into saved;
    delete from public.task_responsibles where task_id = saved;
    delete from public.task_origins where task_id = saved;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_responsibles, '[]')) loop
    if item ? 'associate_id' and nullif(item->>'associate_id', '') is not null then
      if not exists (select 1 from public.associates where id = (item->>'associate_id')::uuid and group_id = p_group_id
        and branch = 'adulto') then
        raise exception 'Só adultos do grupo podem ser responsáveis';
      end if;
      insert into public.task_responsibles(task_id, group_id, associate_id, position)
      values (saved, p_group_id, (item->>'associate_id')::uuid, pos) on conflict do nothing;
    elsif item ? 'area_id' and nullif(item->>'area_id', '') is not null then
      if not exists (select 1 from public.task_areas where id = (item->>'area_id')::uuid and group_id = p_group_id) then
        raise exception 'Área não encontrada';
      end if;
      insert into public.task_responsibles(task_id, group_id, area_id, position)
      values (saved, p_group_id, (item->>'area_id')::uuid, pos) on conflict do nothing;
    elsif coalesce((item->>'service')::boolean, false) then
      insert into public.task_responsibles(task_id, group_id, service, position)
      values (saved, p_group_id, true, pos) on conflict do nothing;
    else
      raise exception 'Responsável inválido';
    end if;
    pos := pos + 1;
  end loop;

  pos := 0;
  for item in select value from jsonb_array_elements(coalesce(p_origins, '[]')) loop
    if item->>'kind' = 'indicador' then
      if not exists (select 1 from public.planning_indicators where code = item->>'code') then
        raise exception 'Indicador % não existe no catálogo', item->>'code';
      end if;
      insert into public.task_origins(task_id, group_id, kind, indicator_code, position)
      values (saved, p_group_id, 'indicador', item->>'code', pos);
    elsif item->>'kind' = 'calendario' then
      insert into public.task_origins(task_id, group_id, kind, position) values (saved, p_group_id, 'calendario', pos);
    elsif item->>'kind' = 'documento' then
      if public.tasks_clean(item->>'label') is null then raise exception 'Informe o documento de origem'; end if;
      insert into public.task_origins(task_id, group_id, kind, label, position)
      values (saved, p_group_id, 'documento', left(public.tasks_clean(item->>'label'), 40), pos);
    else
      raise exception 'Origem inválida';
    end if;
    pos := pos + 1;
  end loop;

  -- seções (unidade seção) e pessoas (unidade pessoa); o resto some
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'Seção não encontrada no grupo';
  end if;
  delete from public.task_sections where task_id = saved
    and (v_unit <> 'secao' or section_id <> all(coalesce(p_section_ids, '{}')));
  if v_unit = 'secao' then
    insert into public.task_sections(task_id, section_id, group_id)
    select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  end if;
  if exists (select 1 from unnest(coalesce(p_people, '{}')) p(id)
    where not exists (select 1 from public.associates a where a.id = p.id and a.group_id = p_group_id)) then
    raise exception 'Pessoa não encontrada no grupo';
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
      if st_label is null or char_length(st_label) > 40 then raise exception 'Informe o nome de cada etapa (até 40 letras)'; end if;
      if st_from is null or st_to is null then raise exception 'Informe os meses da etapa %', st_label; end if;
      if st_to < st_from then raise exception 'A etapa % termina antes de começar', st_label; end if;
      if st_from < date_trunc('month', plan.starts_on)::date or st_to > make_date(plan.year, 12, 1) then
        raise exception 'A etapa % fica fora do plano', st_label;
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
