-- 043 — Ações: campos "a definir" em eventos e ações (apps/gestao/docs/acoes/modelo.md).
--
-- No Doc 04, o que ainda precisa ser decidido é pintado de vermelho, e só aquilo: a data do CDE que só tem a semana, o
-- responsável, o local. Aqui cada evento e cada ação guarda quais campos estão a definir (`pending_fields`); as telas e
-- os PDFs destacam só esses campos. A ação de um evento herda os do evento (`task_rows.event_pending_fields`).
--
-- Eventos: grava por uma função própria (`task_pending_set`), e a importação por CSV, que não traz a coluna, não apaga o
-- que está marcado. Ações: `task_save` grava junto (`p_pending_fields`, nulo mantém), porque "responsável a definir"
-- libera salvar sem responsável, e isso precisa valer na mesma transação.

alter table public.task_events add column pending_fields text[] not null default '{}',
  add constraint task_events_pending_fields check (pending_fields <@ array['data', 'horario', 'local', 'tema']);
alter table public.tasks add column pending_fields text[] not null default '{}',
  add constraint tasks_pending_fields check (pending_fields <@ array['data', 'responsavel']);

/**
 * Campos a definir de um evento (`p_kind` = 'evento': data, horario, local, tema) ou de uma ação ('acao': data,
 * responsavel). A lista substitui a anterior; vazia = tudo definido.
 */
create function public.task_pending_set(p_kind text, p_id uuid, p_fields text[]) returns void
  language plpgsql security definer set search_path to '' as $$
declare fields text[] := array(select distinct f from unnest(coalesce(p_fields, '{}')) f order by f);
  e public.task_events%rowtype; t public.tasks%rowtype;
begin
  if p_kind = 'evento' then
    if not fields <@ array['data', 'horario', 'local', 'tema'] then raise exception 'Campo a definir inválido'; end if;
    e := public.task_event_for_edit(p_id);
    if e.pending_fields = fields then return; end if;
    update public.task_events set pending_fields = fields, updated_at = now() where id = e.id;
    perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
      jsonb_build_object('before', jsonb_build_object('pending_fields', e.pending_fields),
        'after', jsonb_build_object('pending_fields', fields)));
  elsif p_kind = 'acao' then
    if not fields <@ array['data', 'responsavel'] then raise exception 'Campo a definir inválido'; end if;
    t := public.task_for_edit(p_id);
    if t.pending_fields = fields then return; end if;
    update public.tasks set pending_fields = fields, updated_at = now() where id = t.id;
    perform public.tasks_audit(t.group_id, 'task.updated', 'task', t.id,
      jsonb_build_object('before', jsonb_build_object('pending_fields', t.pending_fields),
        'after', jsonb_build_object('pending_fields', fields)));
  else
    raise exception 'Tipo inválido';
  end if;
end;
$$;

revoke all on function public.task_pending_set(text, uuid, text[]) from public;
grant execute on function public.task_pending_set(text, uuid, text[]) to authenticated;

-- task_save: grava os campos a definir junto (`p_pending_fields`; nulo mantém) e aceita ação sem responsável quando o
-- responsável está a definir.
drop function public.task_save(uuid, uuid, uuid, public.task_kind, public.task_cadence, text, text, uuid, date, date, text, smallint[], uuid[], integer, text, jsonb, jsonb, text, boolean, uuid[], text, jsonb);

/**
 * Cria (sem `p_task_id`) ou altera uma ação; devolve o id (037 + 043). `p_pending_fields`: campos a definir (data,
 * responsavel), nulo mantém os de antes; com o responsável a definir, os responsáveis podem ficar vazios.
 */
create function public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind,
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
  elsif p_kind = 'evento' then
    raise exception 'Escolha o evento que a ação acompanha';
  end if;
  if p_cadence = 'continua' and coalesce(cardinality(p_months), 0) = 0 then raise exception 'Marque os meses acompanhados'; end if;
  if jsonb_typeof(coalesce(p_stages, '[]')) <> 'array' then raise exception 'Etapas inválidas'; end if;
  if p_cadence = 'etapas' and jsonb_array_length(coalesce(p_stages, '[]')) = 0 then raise exception 'Informe as etapas'; end if;
  if v_unit = 'secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'Escolha as seções acompanhadas'; end if;
  if v_unit = 'pessoa' and coalesce(cardinality(p_people), 0) = 0 then raise exception 'Escolha as pessoas acompanhadas'; end if;
  if v_due_kind = 'mes' and due is null then raise exception 'Escolha o mês da ação'; end if;
  if v_due_kind = 'mes' then due := (date_trunc('month', due) + interval '1 month - 1 day')::date; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if due is not null and starts is not null and due < starts then raise exception 'A data da ação deve ser depois do início'; end if;
  -- campos a definir (043): nulo mantém os de antes (a importação não os traz)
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
      starts, due, public.tasks_clean(p_date_text), case when p_cadence = 'continua' then coalesce(p_months, '{}') else '{}' end,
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
      months = case when p_cadence = 'continua' then coalesce(p_months, '{}') else '{}' end, remind_days = p_remind_days,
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

revoke all on function public.task_save(uuid,uuid,uuid,public.task_kind,public.task_cadence,text,text,uuid,date,date,text,smallint[],uuid[],integer,text,jsonb,jsonb,text,boolean,uuid[],text,jsonb,text[]) from public;
grant execute on function public.task_save(uuid,uuid,uuid,public.task_kind,public.task_cadence,text,text,uuid,date,date,text,smallint[],uuid[],integer,text,jsonb,jsonb,text,boolean,uuid[],text,jsonb,text[]) to authenticated;

drop view if exists public.task_event_rows;
create view public.task_event_rows with (security_invoker = true) as
select e.id, e.group_id, e.plan_id, p.year as plan_year, e.organizer_id, o.name as organizer_name,
  o.short as organizer_short, o.external, o.position as organizer_position, e.title, e.short, e.starts_on, e.ends_on,
  e.time_text, e.location, e.theme, e.highlight, e.registration_until, e.link, e.attendance, e.notes, e.created_by,
  coalesce((select array_agg(s.section_id) from public.task_event_sections s where s.event_id = e.id), '{}') as section_ids,
  e.pending_fields
from public.task_events e
join public.task_plans p on p.id = e.plan_id
join public.task_organizers o on o.id = e.organizer_id;
grant select on public.task_event_rows to authenticated;

drop view if exists public.task_rows;
create view public.task_rows with (security_invoker = true) as
select t.id, t.group_id, t.plan_id, p.year as plan_year, t.kind, t.cadence, t.title, t.short, t.event_id,
  e.title as event_title, e.short as event_short, e.starts_on as event_starts_on, e.ends_on as event_ends_on,
  e.registration_until as event_registration_until, e.organizer_id as event_organizer_id,
  t.starts_on, t.due_on, t.date_text, t.months, t.remind_days, t.notes, t.position, t.created_by, t.created_at,
  t.updated_at, r.responsibles, t.unit, t.group_line, t.due_kind,
  coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on)
    order by s.position) from public.task_stages s where s.task_id = t.id), '[]') as stages,
  public.task_people_json(t.id) as people,
  coalesce((select jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position)
    from public.task_origins o where o.task_id = t.id), '[]') as origins,
  coalesce((select array_agg(s.section_id) from public.task_sections s where s.task_id = t.id), '{}') as section_ids,
  public.task_is_mine(t.id) as mine,
  public.inventory_search_normalize(concat_ws(' ', t.title, t.short, e.title, e.short, t.notes,
    (select string_agg(concat_ws(' ', x->>'label', x->>'name'), ' ') from jsonb_array_elements(r.responsibles) x)))
    as search_text,
  t.pending_fields, coalesce(e.pending_fields, '{}') as event_pending_fields
from public.tasks t
join public.task_plans p on p.id = t.plan_id
left join public.task_events e on e.id = t.event_id
cross join lateral (select public.task_responsibles_json(t.id) as responsibles) r;
grant select on public.task_rows to authenticated;
