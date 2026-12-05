-- Ações: adulto responsável aparece pelo apelido ou, sem apelido, pelo primeiro nome (nunca o nome completo), como nas
-- linhas por pessoa e na previsão de presença. O nome completo continua em `name`.

create or replace function public.task_responsibles_json(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
      'service', r.service,
      'label', case when r.service then 'Seção de serviço' else coalesce(ar.short, nullif(trim(a.nickname), ''), split_part(trim(a.name), ' ', 1)) end,
      'name', case when r.service then 'Seção de serviço' else coalesce(ar.name, a.name) end,
      'color', ar.color, 'section_id', ar.section_id) order by r.position), '[]')
  from public.task_responsibles r
  left join public.associates a on a.id = r.associate_id
  left join public.task_areas ar on ar.id = r.area_id
  where r.task_id = p_task_id and public.can_read_tasks(r.group_id);
$$;
