begin;

create or replace function public.attendance_provisional_sessions(p_group_id uuid, p_year integer)
returns table(id uuid, label text, event_id uuid, provisional_day date)
language sql stable security definer set search_path to ''
as $$
  select s.id, s.label, s.event_id, planned.day
  from public.attendance_sessions s
  left join public.task_events e on e.id = s.event_id and e.group_id = s.group_id
  cross join lateral (
    select coalesce((select min(a.starts_on) from public.task_event_alternatives a where a.event_id = e.id),
      e.starts_on) as day
  ) planned
  where public.is_group_member(p_group_id)
    and s.group_id = p_group_id and s.day is null
    and coalesce(extract(year from planned.day)::integer, s.event_year) = p_year
  order by planned.day, s.label, s.id;
$$;

revoke all on function public.attendance_provisional_sessions(uuid, integer) from public;
grant execute on function public.attendance_provisional_sessions(uuid, integer) to authenticated;

create or replace function public.attendance_forecast_data(p_group_id uuid, p_year integer) returns jsonb
language sql stable security definer set search_path to ''
as $$
  with enabled as (select public.is_group_member(p_group_id) as ok),
  sessions as (
    select s.id, s.day, s.label, s.position, s.date_revision, s.event_id, null::date as provisional_day
    from public.attendance_sessions s, enabled
    where enabled.ok and s.group_id = p_group_id and extract(year from s.day) = p_year
    union all
    select s.id, s.day, s.label, s.position, s.date_revision, s.event_id, p.provisional_day
    from public.attendance_provisional_sessions(p_group_id, p_year) p
    join public.attendance_sessions s on s.id = p.id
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

commit;
