-- Frequência dos adultos ligada a eventos do Ações e previsão de presença (respostas por adulto e revisão ao remarcar).
begin;

alter table public.attendance_sessions
  alter column day drop not null,
  add column if not exists event_id uuid unique references public.task_events(id) on delete set null,
  add column if not exists event_year integer,
  add column if not exists date_revision integer not null default 0,
  drop constraint if exists attendance_sessions_date_check,
  add constraint attendance_sessions_date_check check (day is not null or event_year is not null);

create table if not exists public.attendance_adult_forecasts (
  session_id uuid not null references public.attendance_sessions(id) on delete cascade,
  associate_id uuid not null references public.associates(id) on delete cascade,
  mark text not null check (mark in ('sim', 'nao')),
  note text check (char_length(note) <= 500),
  review_status text not null default 'revisado' check (review_status in ('revisado', 'para_revisar')),
  primary key (session_id, associate_id)
);

alter table public.attendance_adult_forecasts enable row level security;

create or replace function public.attendance_session_events(p_group_id uuid, p_year integer)
returns table(id uuid, title text, day date, session_id uuid)
language sql stable security definer set search_path to ''
as $$
  select e.id, e.title, case when not ('data' = any(e.pending_fields)) then e.starts_on end, s.id
  from public.task_events e
  join public.task_plans p on p.id = e.plan_id
  left join public.attendance_sessions s on s.event_id = e.id
  where public.can_manage_associates(p_group_id) and e.group_id = p_group_id
    and (p.year = p_year or extract(year from e.starts_on) = p_year)
  order by e.starts_on, e.title, e.id;
$$;

create or replace function public.attendance_session_link(p_group_id uuid, p_event_id uuid, p_session_id uuid)
returns uuid
language plpgsql security definer set search_path to ''
as $$
declare
  event public.task_events%rowtype;
  session public.attendance_sessions%rowtype;
  linked_id uuid;
  event_day date;
  plan_year integer;
  event_label text;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  select * into event from public.task_events where id = p_event_id and group_id = p_group_id for update;
  if not found then raise exception 'evento_de_frequencia_nao_encontrado'; end if;
  select id into linked_id from public.attendance_sessions where event_id = event.id;
  if linked_id is not null then
    if p_session_id is null or p_session_id = linked_id then return linked_id; end if;
    raise exception 'evento_ja_vinculado_a_frequencia';
  end if;

  event_day := case when not ('data' = any(event.pending_fields)) then event.starts_on end;
  select year into plan_year from public.task_plans where id = event.plan_id;
  event_label := left(upper(coalesce(event.short, event.title)), 40);
  if p_session_id is null then
    insert into public.attendance_sessions (group_id, day, label, event_id, event_year, position, created_by)
    values (p_group_id, event_day, event_label, event.id, plan_year,
      coalesce((select max(position) + 1 from public.attendance_sessions
        where group_id = p_group_id and day = event_day), 0), auth.uid())
    returning id into linked_id;
  else
    select * into session from public.attendance_sessions
    where id = p_session_id and group_id = p_group_id for update;
    if not found then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
    if session.event_id is not null then raise exception 'evento_ja_vinculado_a_frequencia'; end if;
    update public.attendance_sessions set event_id = event.id, event_year = plan_year,
      day = event_day, label = coalesce(session.label, event_label)
    where id = session.id returning id into linked_id;
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.session_linked', 'attendance_session', linked_id::text,
    jsonb_build_object('event_id', event.id, 'day', event_day));
  return linked_id;
end;
$$;

create or replace function public.attendance_event_sync() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare event_day date;
begin
  event_day := case when not ('data' = any(new.pending_fields)) then new.starts_on end;
  update public.attendance_sessions set day = event_day,
    event_year = (select year from public.task_plans where id = new.plan_id)
  where event_id = new.id and (day is distinct from event_day or old.plan_id is distinct from new.plan_id);
  return new;
end;
$$;

create or replace trigger attendance_event_sync
after update of starts_on, pending_fields, plan_id on public.task_events
for each row execute function public.attendance_event_sync();

create or replace function public.attendance_session_date_changed() returns trigger
language plpgsql security definer set search_path to ''
as $$
begin
  new.date_revision := old.date_revision + 1;
  new.position := coalesce((select max(position) + 1 from public.attendance_sessions
    where group_id = new.group_id and day = new.day), 0);
  update public.attendance_adult_forecasts set review_status = 'para_revisar'
  where session_id = old.id and review_status <> 'para_revisar';
  return new;
end;
$$;

create or replace trigger attendance_session_date_changed
before update of day on public.attendance_sessions
for each row when (old.day is distinct from new.day)
execute function public.attendance_session_date_changed();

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
  can_admin := public.associates_role_of(p_group_id) = 'admin' or public.tasks_role_of(p_group_id) = 'admin';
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
  if p_mark is null or p_mark not in ('sim', 'nao') or char_length(clean_note) > 500 then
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

create or replace function public.attendance_forecast_data(p_group_id uuid, p_year integer) returns jsonb
language sql stable security definer set search_path to ''
as $$
  with enabled as (select public.is_group_member(p_group_id) as ok),
  sessions as (
    select s.id, s.day, s.label, s.position, s.date_revision
    from public.attendance_sessions s, enabled
    where enabled.ok and s.group_id = p_group_id
      and (extract(year from s.day) = p_year or (s.day is null and s.event_year = p_year))
  ), adults as (
    select a.id, a.name, a.nickname, a.active, a.branch, a.section_id, a.joined_on, a.transition_started_on,
      p.left_on, '[]'::jsonb as moves, '[]'::jsonb as movements
    from public.associates a
    join public.associate_profile_rows p on p.id = a.id
    cross join enabled
    where enabled.ok and a.group_id = p_group_id and a.branch = 'adulto' and a.deletion_due_on is null
  )
  select jsonb_build_object(
    'sessions', coalesce((select jsonb_agg(s order by s.day, s.position, s.id) from sessions s), '[]'),
    'people', coalesce((select jsonb_agg(a) from adults a), '[]'),
    'responses', coalesce((select jsonb_agg(f) from public.attendance_adult_forecasts f
      join sessions s on s.id = f.session_id join adults a on a.id = f.associate_id), '[]'),
    'functions', coalesce((select jsonb_agg(jsonb_build_object(
      'associate_id', f.associate_id, 'kind', f.kind, 'section_id', f.section_id,
      'started_on', f.started_on, 'ended_on', f.ended_on))
      from public.associate_function_rows f join adults a on a.id = f.associate_id), '[]'),
    'sections', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'branch', s.branch, 'active', s.active))
      from public.sections s, enabled where enabled.ok and s.group_id = p_group_id), '[]'),
    'areas', coalesce((select jsonb_agg(jsonb_build_object('area_id', a.id, 'name', a.name, 'short', a.short,
      'position', a.position, 'color', a.color, 'associate_id', m.associate_id, 'members_from', a.members_from))
      from public.task_areas a left join public.task_area_members m on m.area_id = a.id and a.members_from is null, enabled
      where enabled.ok and a.group_id = p_group_id and (a.members_from is not null
        or (a.section_id is null and m.associate_id in (select id from adults)))), '[]')
  );
$$;

create or replace function public.attendance_forecast_pending(p_group_id uuid) returns integer
language sql stable security definer set search_path to ''
as $$
  select count(*)::integer
  from public.memberships m
  join public.associates a on a.id = m.associate_id and a.group_id = m.group_id
  join public.attendance_sessions s on s.group_id = m.group_id
  left join public.attendance_adult_forecasts f on f.session_id = s.id and f.associate_id = a.id
  where m.group_id = p_group_id and m.user_id = auth.uid()
    and a.branch = 'adulto' and a.deletion_due_on is null and a.active
    and s.day between (now() at time zone 'America/Sao_Paulo')::date
      and (now() at time zone 'America/Sao_Paulo')::date + 30
    and f.session_id is null;
$$;

revoke all on function public.attendance_session_events(uuid, integer),
  public.attendance_session_link(uuid, uuid, uuid), public.attendance_forecast_data(uuid, integer),
  public.attendance_forecast_set(uuid, uuid, uuid, integer, text, text),
  public.attendance_forecast_pending(uuid), public.attendance_event_sync(),
  public.attendance_session_date_changed() from public;
grant execute on function public.attendance_session_events(uuid, integer),
  public.attendance_session_link(uuid, uuid, uuid), public.attendance_forecast_data(uuid, integer),
  public.attendance_forecast_set(uuid, uuid, uuid, integer, text, text),
  public.attendance_forecast_pending(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.attendance_session_save(p_group_id uuid, p_id uuid, p_day date, p_label text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- rótulo sempre em maiúsculas ("CDE", "REUNIÃO DE CHEFIA"): tela, importação e PDF iguais
declare s public.attendance_sessions%rowtype; clean_label text := nullif(upper(trim(coalesce(p_label, ''))), ''); new_id uuid;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  if p_day is null then raise exception 'informe_a_data'; end if;
  if char_length(clean_label) > 40 then raise exception 'rotulo_do_lancamento_longo'; end if;
  if p_id is null then
    insert into public.attendance_sessions (group_id, day, label, position, created_by)
    values (p_group_id, p_day, clean_label,
      coalesce((select max(position) + 1 from public.attendance_sessions where group_id = p_group_id and day = p_day), 0),
      auth.uid())
    returning id into new_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'attendance.session_created', 'attendance_session', new_id::text,
      jsonb_build_object('day', p_day, 'label', clean_label));
    return new_id;
  end if;
  select * into s from public.attendance_sessions where id = p_id and group_id = p_group_id for update;
  if s.id is null then raise exception 'lancamento_de_frequencia_nao_encontrado'; end if;
  if s.event_id is not null and s.day is distinct from p_day then
    raise exception 'altere_a_data_no_evento';
  end if;
  if s.day is not distinct from p_day and s.label is not distinct from clean_label then return s.id; end if;
  update public.attendance_sessions set day = p_day, label = clean_label
  where id = s.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'attendance.session_updated', 'attendance_session', s.id::text,
    jsonb_build_object('before', jsonb_build_object('day', s.day, 'label', s.label),
                       'after', jsonb_build_object('day', p_day, 'label', clean_label)));
  return s.id;
end;
$$;

commit;
