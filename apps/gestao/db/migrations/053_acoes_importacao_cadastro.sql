-- 053 — Ações: importação do CADASTRO do Doc 04.
--
-- 1. Responsável "Seção de serviço" (`task_responsibles.service`): em cada mês responde a seção de serviço do plano
--    (`task_plan_months.service_section_id`), o `{SERVIÇO}` da planilha. O rótulo por mês é resolvido nas telas;
--    `task_is_mine` conta quem é da seção de serviço de algum mês do plano.
-- 2. Código da planilha (`tasks.import_code`, `task_events.import_code`): chave da reimportação que sobrevive a
--    mudanças no título. Só a importação grava; a tela não mexe.
-- 3. Vínculos de responsáveis (`task_responsible_aliases`): o texto da planilha ("DME e chefias de seção") ligado a
--    áreas, adultos, seção de serviço ou "a definir", escolhido na prévia de /importar e guardado para as próximas
--    importações (arquivo `acoes-responsaveis` do lote).
-- 4. `tasks.date_text` até 120 letras (textos de DATA do Doc 04).

-- 1. Seção de serviço ---------------------------------------------------------------------------------------------------

alter table public.task_responsibles add column service boolean not null default false;
alter table public.task_responsibles drop constraint task_responsibles_one;
alter table public.task_responsibles add constraint task_responsibles_one
  check (num_nonnulls(associate_id, area_id) + service::int = 1);
drop index public.task_responsibles_unique;
create unique index task_responsibles_unique
  on public.task_responsibles(task_id, associate_id, area_id, service) nulls not distinct;

/** A ação é de quem está logado: ele, uma área dele ou a seção de serviço de algum mês do plano é uma seção dele. */
create or replace function public.task_is_mine(p_task_id uuid) returns boolean
  language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.tasks t join public.task_responsibles r on r.task_id = t.id
    where t.id = p_task_id and (
      r.associate_id = public.tasks_my_associate(t.group_id)
      or r.area_id = any(public.tasks_my_areas(t.group_id))
      or (r.service and exists (
        select 1 from public.task_plan_months pm
        join public.task_areas ar on ar.section_id = pm.service_section_id
        where pm.plan_id = t.plan_id and ar.id = any(public.tasks_my_areas(t.group_id))))));
$$;

/** Responsáveis de uma ação, com o nome curto (sigla da área ou apelido) e a cor da área. */
create or replace function public.task_responsibles_json(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
      'service', r.service,
      'label', case when r.service then 'Seção de serviço' else coalesce(ar.short, nullif(a.nickname, ''), a.name) end,
      'name', case when r.service then 'Seção de serviço' else coalesce(ar.name, a.name) end,
      'color', ar.color, 'section_id', ar.section_id) order by r.position), '[]')
  from public.task_responsibles r
  left join public.associates a on a.id = r.associate_id
  left join public.task_areas ar on ar.id = r.area_id
  where r.task_id = p_task_id and public.can_read_tasks(r.group_id);
$$;

create or replace function public.task_snapshot(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select to_jsonb(t) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object(
      'responsibles', (select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
        'service', r.service) order by r.position), '[]')
        from public.task_responsibles r where r.task_id = t.id),
      'origins', (select coalesce(jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position), '[]')
        from public.task_origins o where o.task_id = t.id),
      'sections', (select coalesce(jsonb_agg(s.section_id), '[]') from public.task_sections s where s.task_id = t.id),
      'people', (select coalesce(jsonb_agg(p.associate_id order by p.position), '[]') from public.task_people p where p.task_id = t.id),
      'stages', (select coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on)
        order by s.position), '[]') from public.task_stages s where s.task_id = t.id))
  from public.tasks t where t.id = p_task_id;
$$;

/**
 * Cria (sem `p_task_id`) ou altera uma ação; devolve o id (037 + 043 + 053). Responsáveis:
 * `[{"associate_id": …} | {"area_id": …} | {"service": true}]`. `p_pending_fields`: campos a definir (data,
 * responsavel), nulo mantém os de antes; com o responsável a definir, os responsáveis podem ficar vazios.
 */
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

-- 2. Código da planilha --------------------------------------------------------------------------------------------------

alter table public.tasks add column import_code text;
alter table public.tasks add constraint tasks_import_code check (char_length(import_code) between 1 and 40);
create unique index tasks_import_code_idx on public.tasks(plan_id, lower(import_code)) where import_code is not null;

alter table public.task_events add column import_code text;
alter table public.task_events add constraint task_events_import_code check (char_length(import_code) between 1 and 40);
create unique index task_events_import_code_idx on public.task_events(plan_id, lower(import_code))
  where import_code is not null;

-- 4. date_text ------------------------------------------------------------------------------------------------------------

alter table public.tasks drop constraint tasks_date_text;
alter table public.tasks add constraint tasks_date_text check (char_length(date_text) <= 120);

-- Importação -------------------------------------------------------------------------------------------------------------

create or replace function public.import_task_events(p_group_id uuid, p_rows jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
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
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam eventos'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception 'não há Programa de Grupo de %', r->>'year'; end if;
      select id into v_organizer from public.task_organizers
      where group_id = p_group_id and lower(name) = lower(trim(r->>'organizer'));
      if v_organizer is null then
        v_organizer := public.task_organizer_save(p_group_id, null, trim(r->>'organizer'), null, true, false);
        organizers := organizers + 1;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_event := nullif(r->>'id', '')::uuid;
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
        coalesce((r->>'highlight')::boolean, false), nullif(r->>'registration_until', '')::date, r->>'link',
        coalesce((r->>'attendance')::boolean, false), r->>'notes',
        coalesce(array(select jsonb_array_elements_text(r->'section_ids'))::uuid[], '{}'));
      if v_code is not null then
        update public.task_events set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      if v_event is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception 'acoes-eventos.csv, linha %: %', r->>'line', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
end;
$$;

/**
 * Ações do CSV. Acha a ação pelo `id`, senão pelo código da planilha, senão por plano + tipo + título + evento.
 * `responsible_pending` (presente quando a linha traz responsáveis) liga ou desliga o responsável "a definir" sem mexer
 * na data a definir; ausente, os campos a definir ficam como estão.
 */
create or replace function public.import_tasks(p_group_id uuid, p_rows jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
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
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam ações'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception 'não há Programa de Grupo de %', r->>'year'; end if;
      v_event := nullif(r->>'event_id', '')::uuid;
      if v_event is null and nullif(r->>'event_title', '') is not null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(r->>'event_title') and e.starts_on = (r->>'event_starts_on')::date;
        if v_event is null then raise exception 'evento "%" não encontrado', r->>'event_title'; end if;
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
      v_pending := null;
      if r ? 'responsible_pending' then
        select coalesce(pending_fields, '{}') into v_pending from public.tasks where id = v_task;
        v_pending := array(select f from unnest(coalesce(v_pending, '{}')) f where f <> 'responsavel');
        if (r->>'responsible_pending')::boolean then v_pending := v_pending || 'responsavel'::text; end if;
      end if;
      v_saved := public.task_save(p_group_id, v_task, v_plan, (r->>'kind')::public.task_kind,
        (r->>'cadence')::public.task_cadence, r->>'title', r->>'short', v_event, nullif(r->>'starts_on', '')::date,
        nullif(r->>'due_on', '')::date, r->>'date_text',
        coalesce(array(select jsonb_array_elements_text(r->'months'))::smallint[], '{}'),
        coalesce(array(select jsonb_array_elements_text(r->'section_ids'))::uuid[], '{}'),
        nullif(r->>'remind_days', '')::int, r->>'notes', r->'responsibles', coalesce(r->'origins', '[]'),
        coalesce(nullif(r->>'unit', ''), 'grupo'), coalesce((r->>'group_line')::boolean, false),
        coalesce(array(select jsonb_array_elements_text(r->'people'))::uuid[], '{}'),
        coalesce(nullif(r->>'due_kind', ''), 'dia'), coalesce(r->'stages', '[]'), v_pending);
      if v_code is not null then
        update public.tasks set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      if v_task is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception 'acoes.csv, linha %: %', r->>'line', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('ações novas', created, 'ações atualizadas', updated);
end;
$$;

-- 3. Vínculos de responsáveis ----------------------------------------------------------------------------------------------

create table public.task_responsible_aliases (
  group_id uuid not null references public.groups(id) on delete cascade,
  source_key text not null,
  source text not null,
  refs jsonb not null default '[]',
  pending boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (group_id, source_key),
  constraint task_responsible_aliases_source check (char_length(source) between 1 and 300),
  constraint task_responsible_aliases_refs check (jsonb_typeof(refs) = 'array'),
  constraint task_responsible_aliases_some check (pending or jsonb_array_length(refs) > 0)
);
alter table public.task_responsible_aliases enable row level security;
create policy "tasks readers read task_responsible_aliases" on public.task_responsible_aliases
  for select using (public.can_read_tasks(group_id));
grant select on public.task_responsible_aliases to authenticated;

/**
 * Grava os vínculos escolhidos na prévia: `[{source_key, source, refs: [{area_id}|{associate_id}|{service: true}],
 * pending}]`. Substitui o vínculo do mesmo texto.
 */
create function public.import_task_responsible_aliases(p_group_id uuid, p_rows jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
declare
  r jsonb;
  ref jsonb;
  saved integer := 0;
  before jsonb;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam ações'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    if nullif(trim(r->>'source_key'), '') is null or nullif(trim(r->>'source'), '') is null then
      raise exception 'acoes-responsaveis: texto do responsável vazio';
    end if;
    if jsonb_typeof(coalesce(r->'refs', '[]')) <> 'array' then
      raise exception 'acoes-responsaveis: vínculo inválido de "%"', r->>'source';
    end if;
    for ref in select value from jsonb_array_elements(coalesce(r->'refs', '[]')) loop
      if ref ? 'area_id' then
        if not exists (select 1 from public.task_areas where id = (ref->>'area_id')::uuid and group_id = p_group_id) then
          raise exception 'acoes-responsaveis: área não encontrada em "%"', r->>'source';
        end if;
      elsif ref ? 'associate_id' then
        if not exists (select 1 from public.associates where id = (ref->>'associate_id')::uuid and group_id = p_group_id
          and branch = 'adulto') then
          raise exception 'acoes-responsaveis: só adultos do grupo podem ser responsáveis ("%")', r->>'source';
        end if;
      elsif not coalesce((ref->>'service')::boolean, false) then
        raise exception 'acoes-responsaveis: vínculo inválido de "%"', r->>'source';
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

create or replace function public.import_batch(p_group_id uuid, p_files jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
declare
  f jsonb;
  kind text;
  rows jsonb;
  result jsonb := '{}'::jsonb;
  done jsonb;
begin
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then raise exception 'Nada para importar'; end if;
  for f in select value from jsonb_array_elements(p_files) loop
    kind := f->>'kind';
    rows := coalesce(f->'rows', '[]'::jsonb);
    if jsonb_typeof(rows) <> 'array' then raise exception '%: linhas inválidas', kind; end if;
    if jsonb_array_length(rows) > 5000 then raise exception '%.csv: no máximo 5.000 linhas', kind; end if;
    if jsonb_array_length(rows) = 0 then continue; end if;
    done := case kind
      when 'secoes' then public.import_sections(p_group_id, rows)
      when 'itens-controle' then public.import_control_items(p_group_id, rows)
      when 'pessoas' then public.import_people(p_group_id, rows)
      when 'funcoes' then public.import_functions(p_group_id, rows)
      when 'responsaveis' then public.import_relatives(p_group_id, rows)
      when 'controle' then public.import_controls(p_group_id, rows)
      when 'vida-escoteira' then public.import_life(p_group_id, rows)
      when 'inventario-lotes' then public.import_inventory_lots(p_group_id, rows)
      when 'inventario-pecas' then public.import_inventory_units(p_group_id, rows)
      when 'lancamentos' then public.import_ledger_entries(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      else null end;
    if done is null then raise exception 'A importação de %.csv não está disponível', kind; end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

revoke all on function public.import_tasks(uuid, jsonb) from public;
revoke all on function public.import_task_events(uuid, jsonb) from public;
revoke all on function public.import_task_responsible_aliases(uuid, jsonb) from public;
