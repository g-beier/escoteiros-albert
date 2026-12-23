-- O órgão diz que o evento é um curso de formação (task_organizers.courses): sai o tipo de curso escolhido no evento, e
-- training_courses fica só com o valor.
begin;

alter table public.task_organizers add column if not exists courses boolean default false not null;
update public.task_organizers set courses = true where lower(name) = 'cursos'
  and to_regprocedure('public.training_course_set(uuid,text,text,text)') is not null;

drop function if exists public.task_organizer_save(uuid, uuid, text, text, boolean, boolean);
create or replace function public.task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean, p_commemorative boolean, p_courses boolean DEFAULT NULL::boolean) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'informe_o_nome_do_orgao'; end if;
  if p_id is null then
    insert into public.task_organizers(group_id, name, short, external, position, commemorative, courses)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), coalesce(p_external, true),
      (select coalesce(max(position), -1) + 1 from public.task_organizers where group_id = p_group_id),
      coalesce(p_commemorative, false), coalesce(p_courses, false))
    returning id into saved;
  else
    update public.task_organizers set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short),
      external = coalesce(p_external, external), commemorative = coalesce(p_commemorative, commemorative),
      courses = coalesce(p_courses, courses)
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'orgao_nao_encontrado'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_organizer.saved', 'task_organizer', saved,
    jsonb_build_object('name', p_name, 'commemorative', p_commemorative, 'courses', p_courses));
  return saved;
exception when unique_violation then raise exception 'ja_existe_um_orgao_com_esse_nome';
end;
$$;
revoke all on function public.task_organizer_save(uuid, uuid, text, text, boolean, boolean, boolean) from public;
grant all on function public.task_organizer_save(uuid, uuid, text, text, boolean, boolean, boolean) to authenticated;
create or replace function public.import_task_organizers(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; existing uuid; done int := 0;
begin
  perform public.tasks_require_manage(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      existing := nullif(r->>'id', '')::uuid;
      if existing is null then
        select id into existing from public.task_organizers where group_id = p_group_id and lower(name) = lower(trim(r->>'name'));
      end if;
      perform public.task_organizer_save(p_group_id, existing, r->>'name', r->>'short',
        coalesce((r->>'external')::boolean, false), coalesce((r->>'commemorative')::boolean, false),
        coalesce((r->>'courses')::boolean, false));
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_orgaos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('órgãos', done);
end;
$$;

create or replace function public.tasks_seed(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare s record; pos int := 0;
begin
  insert into public.task_organizers(group_id, name, short, external, position, commemorative, courses)
  select p_group_id, o.name, o.short, o.external, o.position, o.name = 'Datas especiais', o.name = 'Cursos'
  from (values ('GEAS', 'GEAS', false, 0), ('Diretoria', 'Dir.', false, 1), ('Comunidade e entorno', 'CML', true, 2),
    ('Distrito', 'Distr.', true, 3), ('Região', 'Reg.', true, 4), ('Cursos', 'Cursos', true, 5),
    ('Nacional', 'Nac.', true, 6), ('Mundial', 'Mund.', true, 7), ('Datas especiais', 'Datas', true, 8))
    as o(name, short, external, position)
  on conflict do nothing;

  insert into public.task_areas(group_id, name, short, color, position, members_from)
  select p_group_id, a.name, a.short, a.color, a.position, a.members_from
  from (values ('Presidência', 'Presidente', 'azul', 0, null), ('Diretoria', 'Diretoria', 'azul', 1, 'dirigente'),
    ('Diretoria de Métodos Educativos', 'DME', 'azul', 2, null), ('Diretoria Administrativa', 'DA', 'azul', 3, null),
    ('Diretoria Financeira', 'DF', 'azul', 4, null), ('Diretoria de Comunicação', 'Comunicação', 'azul', 5, null),
    ('Chefias de seção', 'chefias', 'lilas', 6, null), ('Escotistas', 'Escotistas', 'lilas', 7, 'escotista'))
    as a(name, short, color, position, members_from)
  on conflict do nothing;
  select coalesce(max(position), 0) + 1 into pos from public.task_areas where group_id = p_group_id;
  for s in select id, name from public.sections where group_id = p_group_id and active order by branch, name loop
    insert into public.task_areas(group_id, name, short, section_id, position)
    values (p_group_id, s.name, left(s.name, 16), s.id, pos)
    on conflict do nothing;
    pos := pos + 1;
  end loop;

  insert into public.task_spaces(group_id, name, needs_request, position)
  select p_group_id, e.name, e.needs_request, e.position
  from (values ('Quadra', false, 0), ('Saguão', false, 1), ('Sala dos confirmandos', true, 2), ('Pracinha', false, 3),
    ('Sala de reuniões', false, 4), ('Frente do salão', false, 5), ('Lado do sino', false, 6),
    ('Lá em cima (fundos)', false, 7), ('Salão', true, 8), ('Quadras do colégio', true, 9))
    as e(name, needs_request, position)
  on conflict do nothing;
end;
$$;

drop trigger if exists training_courses_guard on public.training_courses;
drop trigger if exists training_courses_guard on public.task_events;
drop function if exists public.training_course_set(uuid, text, text, text);
drop policy if exists "associates and tasks readers read training courses" on public.training_courses;
drop policy if exists "associates readers read training courses" on public.training_courses;
create policy "associates readers read training courses" on public.training_courses for select
  using ((group_id = any ((select public.my_group_ids('read_associates'::text) as my_group_ids)::uuid[])));
alter table public.training_participations drop constraint if exists training_participations_event_id_fkey;
alter table public.training_participations add constraint training_participations_event_id_fkey
  foreign key (event_id) references public.task_events(id) on delete cascade;
alter table public.training_courses drop column if exists category, drop column if exists line, drop column if exists branch;

-- O evento é um curso de formação quando o órgão dele é de cursos.
create or replace function public.training_course_event(p_event_id uuid) RETURNS public.task_events
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select e.* from public.task_events e join public.task_organizers o on o.id = e.organizer_id where e.id = p_event_id and o.courses;
$$;
REVOKE ALL ON FUNCTION public.training_course_event(p_event_id uuid) FROM PUBLIC;

-- Um curso com participação realizada não sai com o evento nem vai para um órgão que não é de cursos (o grupo inteiro
-- pode ser apagado).
create or replace function public.training_courses_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if (tg_op = 'DELETE' or not exists (select 1 from public.task_organizers where id = new.organizer_id and courses))
     and exists (select 1 from public.groups where id = old.group_id)
     and exists (select 1 from public.training_participations where event_id = old.id and status = 'realizado') then
    raise exception 'curso_com_participacao_realizada';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
REVOKE ALL ON FUNCTION public.training_courses_guard() FROM PUBLIC;
CREATE TRIGGER training_courses_guard BEFORE DELETE OR UPDATE OF organizer_id ON public.task_events FOR EACH ROW EXECUTE FUNCTION public.training_courses_guard();

create or replace function public.training_course_price_set(p_event_id uuid, p_price_cents integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; before integer;
begin
  e := public.training_course_event(p_event_id);
  if e.id is null or not public.can_manage_associates(e.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if p_price_cents < 0 or p_price_cents > 100000000 then raise exception 'curso_de_formacao_invalido'; end if;
  select price_cents into before from public.training_courses where event_id = e.id for update;
  if before is not distinct from p_price_cents then return; end if;
  insert into public.training_courses(event_id, group_id, price_cents, updated_by)
  values (e.id, e.group_id, p_price_cents, auth.uid())
  on conflict (event_id) do update
    set price_cents = excluded.price_cents, updated_by = excluded.updated_by, updated_at = now();
  perform public.training_audit(e.group_id, 'training.price_set', 'task_event', e.id, jsonb_build_object(
    'name', e.title,
    'before', jsonb_build_object('price_cents', before), 'after', jsonb_build_object('price_cents', p_price_cents)));
end;
$$;

create or replace function public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; old public.training_participations%rowtype; why text := nullif(trim(coalesce(p_reason, '')), '');
begin
  e := public.training_course_event(p_event_id);
  if e.id is null or not public.can_manage_associates(e.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if p_status is null or p_status <> all (array['previsto', 'inscrito', 'realizado', 'nao_realizado']) then
    raise exception 'situacao_de_curso_invalida';
  end if;
  if p_status <> 'nao_realizado' then why := null;
  elsif why is null or char_length(why) > 300 then raise exception 'informe_por_que_nao_realizou';
  end if;
  select * into old from public.training_participations where event_id = e.id and associate_id = p_associate_id for update;
  if old.event_id is null and not exists (
    select 1 from public.task_people p join public.tasks t on t.id = p.task_id
    join public.associates a on a.id = p.associate_id and a.deletion_due_on is null
    where t.event_id = e.id and t.kind = 'evento' and p.associate_id = p_associate_id
  ) then
    raise exception 'pessoa_fora_do_curso';
  end if;
  if coalesce(old.status, 'previsto') = p_status and old.reason is not distinct from why and coalesce(old.funded, false) = coalesce(p_funded, false) then
    return;
  end if;
  insert into public.training_participations(event_id, associate_id, group_id, status, reason, funded, updated_by)
  values (e.id, p_associate_id, e.group_id, p_status, why, coalesce(p_funded, false), auth.uid())
  on conflict (event_id, associate_id) do update
    set status = excluded.status, reason = excluded.reason, funded = excluded.funded, updated_by = excluded.updated_by, updated_at = now();
  perform public.training_audit(e.group_id, 'training.participation_set', 'associate', p_associate_id, jsonb_build_object(
    'course', e.title,
    'before', jsonb_build_object('training_status', coalesce(old.status, 'previsto'), 'reason', old.reason, 'funded', coalesce(old.funded, false)),
    'after', jsonb_build_object('training_status', p_status, 'reason', why, 'funded', coalesce(p_funded, false))));
end;
$$;

create or replace function public.training_year(p_group_id uuid, p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_on', e.starts_on, 'ends_on', e.ends_on, 'location', e.location,
    'registration_until', e.registration_until, 'date_pending', 'data' = any(e.pending_fields), 'outcome', e.outcome,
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
        and (l.associate_id is not null or k.status in ('realizado', 'nao_realizado'))), '[]'::jsonb)
  ) order by e.starts_on, e.title), '[]'::jsonb)
  from public.task_events e join public.task_organizers o on o.id = e.organizer_id and o.courses
  left join public.training_courses c on c.event_id = e.id
  where e.group_id = p_group_id and extract(year from e.starts_on) = p_year
    and (select public.can_read_associates(p_group_id));
$$;

commit;
