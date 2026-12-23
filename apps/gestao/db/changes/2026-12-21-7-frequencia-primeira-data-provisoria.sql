begin;

create or replace function public.attendance_provisional_sessions(p_group_id uuid, p_year integer)
returns table(id uuid, label text, event_id uuid, provisional_day date)
language sql stable security definer set search_path to ''
as $$
  select s.id, s.label, s.event_id, planned.day
  from public.attendance_sessions s
  left join public.task_events e on e.id = s.event_id and e.group_id = s.group_id
  cross join lateral (
    select least((select min(a.starts_on) from public.task_event_alternatives a where a.event_id = e.id),
      e.starts_on) as day
  ) planned
  where public.is_group_member(p_group_id)
    and s.group_id = p_group_id and s.day is null
    and coalesce(extract(year from planned.day)::integer, s.event_year) = p_year
  order by planned.day, s.label, s.id;
$$;

commit;
