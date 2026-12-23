-- Cursos da formação com o nome curto do evento (`short`), para os campos estreitos.
-- Roda depois de 2026-12-23-4-previsao-por-necessidade.sql.
begin;

CREATE OR REPLACE FUNCTION public.training_courses_of(p_group_id uuid, p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'short', e.short, 'starts_on', e.starts_on, 'ends_on', e.ends_on, 'location', e.location,
    'registration_until', e.registration_until, 'date_pending', 'data' = any(e.pending_fields), 'outcome', e.outcome,
    'tracked', exists (select 1 from public.tasks t where t.event_id = e.id and t.kind = 'evento'),
    'alternatives', coalesce((select jsonb_agg(jsonb_build_object('starts_on', x.starts_on, 'ends_on', x.ends_on) order by x.starts_on)
      from public.task_event_alternatives x where x.event_id = e.id), '[]'::jsonb),
    'price_cents', c.price_cents,
    'people', coalesce((select jsonb_agg(jsonb_build_object('associate_id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''),
        'status', coalesce(k.status, 'previsto'), 'reason', k.reason, 'funded', coalesce(k.funded, false), 'listed', l.associate_id is not null) order by a.name)
      from public.associates a
      left join (select distinct p.associate_id from public.task_people p join public.tasks t on t.id = p.task_id
        where t.event_id = e.id and t.kind = 'evento') l on l.associate_id = a.id
      left join public.training_participations k on k.event_id = e.id and k.associate_id = a.id
      where a.group_id = e.group_id and a.deletion_due_on is null
        and (l.associate_id is not null or k.status in ('realizado', 'nao_realizado')
          or (k.event_id is not null and exists (select 1 from public.training_need_events x
            join public.training_needs n on n.id = x.need_id and not n.done
            where x.event_id = e.id and x.associate_id = a.id)))), '[]'::jsonb)
  ) order by e.starts_on, e.title), '[]'::jsonb)
  from public.task_events e join public.task_organizers o on o.id = e.organizer_id and o.courses
  left join public.training_courses c on c.event_id = e.id
  where e.group_id = p_group_id and (p_year is null or extract(year from e.starts_on) = p_year);
$$;
REVOKE ALL ON FUNCTION public.training_courses_of(p_group_id uuid, p_year integer) FROM PUBLIC;

commit;
