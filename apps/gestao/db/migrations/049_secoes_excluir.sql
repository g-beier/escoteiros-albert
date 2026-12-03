-- 049: excluir seção, transferindo os vínculos para outra seção do mesmo ramo.
--
-- Uma seção é referenciada por: associados (seção e equipe), funções de escotista, histórico de passagens, equipes,
-- e nas Ações por ações acompanhadas por seção, marcas, eventos, mês de serviço, reservas de espaço e a área da seção
-- (com membros e responsáveis). `section_delete` move tudo para o destino numa transação:
--   * destino obrigatório quando há vínculo; mesmo grupo, mesmo ramo, ativo;
--   * vínculo que já existe no destino (ação ou evento ligado às duas) fica um só;
--   * marca da mesma ação/período nas duas seções: fica a do destino, a da origem é descartada (contada);
--   * equipe com o mesmo nome no destino: unidas (associados e passagens vão para a do destino);
--   * responsáveis pela área da origem passam para a área do destino; a área da origem some;
--   * escotista com função nas duas seções: `p_functions` decide — 'ambas' (padrão) mantém as duas; 'anterior'
--     mantém só a que já estava no destino e apaga a que vinha da origem (fica no registro de auditoria).
-- `section_delete_preview` dá a contagem por seção e as marcas que seriam descartadas para cada destino possível.

create or replace function public.section_link_counts(p_section_id uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'associates', (select count(*) from public.associates where section_id = p_section_id),
    'functions', (select count(*) from public.associate_functions where section_id = p_section_id),
    'moves', (select count(*) from public.associate_moves where from_section_id = p_section_id or to_section_id = p_section_id),
    'patrols', (select count(*) from public.patrols where section_id = p_section_id),
    'tasks', (select count(*) from public.task_sections where section_id = p_section_id),
    'checks', (select count(*) from public.task_checks where section_id = p_section_id),
    'events', (select count(*) from public.task_event_sections where section_id = p_section_id),
    'months', (select count(*) from public.task_plan_months where service_section_id = p_section_id),
    'bookings', (select count(*) from public.task_space_bookings where section_id = p_section_id),
    'responsibles', (select count(*) from public.task_responsibles r join public.task_areas a on a.id = r.area_id
                     where a.section_id = p_section_id)
  );
$$;
revoke all on function public.section_link_counts(uuid) from public;

-- Marcas da origem que colidem com marcas do destino (mesma ação, período, etapa e pessoa).
create or replace function public.section_check_conflicts(p_section_id uuid, p_target_id uuid) returns bigint
language sql stable security definer set search_path to '' as $$
  select count(*) from public.task_checks o
  where o.section_id = p_section_id and exists (
    select 1 from public.task_checks t
    where t.section_id = p_target_id and t.task_id = o.task_id and t.period is not distinct from o.period
      and t.stage_id is not distinct from o.stage_id and t.associate_id is not distinct from o.associate_id);
$$;
revoke all on function public.section_check_conflicts(uuid, uuid) from public;

-- Funções da origem cuja pessoa já tem função do mesmo tipo no destino (ficaria com duas na mesma seção).
create or replace function public.section_function_conflicts(p_section_id uuid, p_target_id uuid) returns setof uuid
language sql stable security definer set search_path to '' as $$
  select o.id from public.associate_functions o
  where o.section_id = p_section_id and exists (
    select 1 from public.associate_functions t
    where t.section_id = p_target_id and t.associate_id = o.associate_id and t.kind = o.kind);
$$;
revoke all on function public.section_function_conflicts(uuid, uuid) from public;

/** Para a tela de seções (Editor do Associados): vínculos de cada seção e marcas descartadas por destino. */
create or replace function public.section_delete_preview(p_group_id uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'Sem permissão para gerir seções'; end if;
  return jsonb_build_object(
    'links', coalesce((select jsonb_object_agg(s.id, public.section_link_counts(s.id))
                       from public.sections s where s.group_id = p_group_id), '{}'::jsonb),
    'conflicts', coalesce((select jsonb_object_agg(o.id::text || ':' || t.id::text, public.section_check_conflicts(o.id, t.id))
                           from public.sections o join public.sections t
                             on t.group_id = o.group_id and t.branch = o.branch and t.id <> o.id
                           where o.group_id = p_group_id), '{}'::jsonb),
    -- "origem:destino" → nomes de quem ficaria com duas funções na seção de destino
    'function_conflicts', coalesce((
      select jsonb_object_agg(pair, names) from (
        select o.id::text || ':' || t.id::text as pair,
          (select jsonb_agg(distinct a.name order by a.name) from public.section_function_conflicts(o.id, t.id) c(id)
             join public.associate_functions f on f.id = c.id join public.associates a on a.id = f.associate_id) as names
        from public.sections o join public.sections t
          on t.group_id = o.group_id and t.branch = o.branch and t.id <> o.id
        where o.group_id = p_group_id) pairs
      where names is not null), '{}'::jsonb));
end;
$$;
revoke all on function public.section_delete_preview(uuid) from public;
grant execute on function public.section_delete_preview(uuid) to authenticated;

drop function if exists public.section_delete(uuid, uuid);
create or replace function public.section_delete(p_section_id uuid, p_target_id uuid default null,
  p_functions text default 'ambas') returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  origin public.sections%rowtype;
  target public.sections%rowtype;
  links jsonb;
  has_links boolean;
  discarded bigint := 0;
  origin_area uuid;
  target_area uuid;
  patrol_map jsonb := '{}'::jsonb;
  assoc_patrols jsonb;
  p record;
  same_name uuid;
  dropped_functions jsonb := '[]'::jsonb;
begin
  if p_functions not in ('ambas', 'anterior') then raise exception 'Escolha o que fazer com as funções repetidas'; end if;
  select * into origin from public.sections where id = p_section_id;
  if origin.id is null or not public.can_manage_associates(origin.group_id) then
    raise exception 'Seção não encontrada ou sem permissão';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('section_delete:' || origin.group_id::text, 0));

  links := public.section_link_counts(origin.id);
  select exists (select 1 from jsonb_each_text(links) where value::bigint > 0) into has_links;

  if p_target_id is not null then
    select * into target from public.sections where id = p_target_id;
    if target.id is null or target.group_id <> origin.group_id then raise exception 'Seção de destino não encontrada'; end if;
    if target.id = origin.id then raise exception 'Escolha outra seção como destino'; end if;
    if target.branch <> origin.branch then raise exception 'O destino precisa ser do mesmo ramo (%)', origin.branch; end if;
    if not target.active then raise exception 'A seção de destino está inativa; reative-a antes'; end if;
  elsif has_links then
    raise exception 'A seção “%” tem vínculos: escolha a seção que vai recebê-los', origin.name;
  end if;

  if target.id is not null then
    -- Associados e equipes: a chave (patrol_id, section_id) obriga a soltar a equipe, mover e religar.
    select coalesce(jsonb_object_agg(id, patrol_id), '{}'::jsonb) into assoc_patrols
    from public.associates where section_id = origin.id and patrol_id is not null;
    update public.associates set patrol_id = null where section_id = origin.id and patrol_id is not null;
    update public.associates set section_id = target.id, updated_at = now() where section_id = origin.id;
    for p in select id, name from public.patrols where section_id = origin.id loop
      select id into same_name from public.patrols where section_id = target.id and lower(name) = lower(p.name);
      if same_name is null then
        update public.patrols set section_id = target.id where id = p.id;
        patrol_map := patrol_map || jsonb_build_object(p.id::text, p.id);
      else
        update public.associate_moves set to_patrol_id = same_name where to_patrol_id = p.id;
        patrol_map := patrol_map || jsonb_build_object(p.id::text, same_name);
      end if;
    end loop;
    update public.associates a set patrol_id = (patrol_map ->> (assoc_patrols ->> a.id::text))::uuid
    where assoc_patrols ? a.id::text;
    delete from public.patrols where section_id = origin.id;

    if p_functions = 'anterior' then
      select coalesce(jsonb_agg(to_jsonb(f) - 'group_id'), '[]'::jsonb) into dropped_functions
      from public.associate_functions f where f.id in (select public.section_function_conflicts(origin.id, target.id));
      delete from public.associate_functions where id in (select (x ->> 'id')::uuid from jsonb_array_elements(dropped_functions) x);
    end if;
    update public.associate_functions set section_id = target.id where section_id = origin.id;
    update public.associate_moves set from_section_id = target.id where from_section_id = origin.id;
    update public.associate_moves set to_section_id = target.id where to_section_id = origin.id;

    -- Ações: vínculos repetidos ficam um só; marcas em conflito, fica a do destino.
    delete from public.task_sections o where o.section_id = origin.id
      and exists (select 1 from public.task_sections t where t.section_id = target.id and t.task_id = o.task_id);
    update public.task_sections set section_id = target.id where section_id = origin.id;
    delete from public.task_event_sections o where o.section_id = origin.id
      and exists (select 1 from public.task_event_sections t where t.section_id = target.id and t.event_id = o.event_id);
    update public.task_event_sections set section_id = target.id where section_id = origin.id;
    discarded := public.section_check_conflicts(origin.id, target.id);
    delete from public.task_checks o where o.section_id = origin.id and exists (
      select 1 from public.task_checks t
      where t.section_id = target.id and t.task_id = o.task_id and t.period is not distinct from o.period
        and t.stage_id is not distinct from o.stage_id and t.associate_id is not distinct from o.associate_id);
    update public.task_checks set section_id = target.id where section_id = origin.id;
    update public.task_plan_months set service_section_id = target.id where service_section_id = origin.id;
    update public.task_space_bookings set section_id = target.id where section_id = origin.id;

    select id into origin_area from public.task_areas where section_id = origin.id;
    select id into target_area from public.task_areas where section_id = target.id;
    if origin_area is not null and target_area is not null then
      delete from public.task_responsibles o where o.area_id = origin_area
        and exists (select 1 from public.task_responsibles t where t.area_id = target_area and t.task_id = o.task_id);
      update public.task_responsibles set area_id = target_area where area_id = origin_area;
      delete from public.task_area_members o where o.area_id = origin_area
        and exists (select 1 from public.task_area_members t where t.area_id = target_area and t.associate_id = o.associate_id);
      update public.task_area_members set area_id = target_area where area_id = origin_area;
      delete from public.task_areas where id = origin_area;
    elsif origin_area is not null then
      update public.task_areas set section_id = target.id where id = origin_area;
    end if;
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (origin.group_id, auth.uid(), 'section.deleted', 'section', origin.id::text,
    jsonb_build_object('before', public.section_snapshot(origin.id), 'target_id', target.id, 'target', target.name,
      'links', links, 'discarded_checks', discarded, 'functions', p_functions, 'dropped_functions', dropped_functions));
  delete from public.sections where id = origin.id;
  return links || jsonb_build_object('discarded_checks', discarded, 'dropped_functions', jsonb_array_length(dropped_functions));
end;
$$;
revoke all on function public.section_delete(uuid, uuid, text) from public;
grant execute on function public.section_delete(uuid, uuid, text) to authenticated;
