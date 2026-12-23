-- Previsão da formação a partir da necessidade: ela guarda o mês e os cursos (eventos das Ações) que a atendem. Vários =
-- escolher; um = o curso; nenhum = a conclusão do nível. As ações individuais (`training_actions`) viram necessidades:
-- a conclusão de um nível, a do nível (com o mês); as outras, em texto. As não realizadas ficam só no histórico.
-- Roda depois de 2026-12-23-3-orgao-de-cursos.sql.
begin;

alter table public.training_needs add column if not exists month date;
alter table public.training_needs drop constraint if exists training_needs_month;
alter table public.training_needs add constraint training_needs_month CHECK ((month IS NULL) OR ((EXTRACT(day FROM month) = (1)::numeric) AND (month >= '2000-01-01'::date) AND (month <= '2100-12-01'::date)));

CREATE TABLE IF NOT EXISTS public.training_need_events (
    need_id uuid NOT NULL,
    event_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    "position" smallint DEFAULT 0 NOT NULL,
    reviewed boolean DEFAULT false NOT NULL,
    CONSTRAINT training_need_events_pkey PRIMARY KEY (need_id, event_id),
    CONSTRAINT training_need_events_need_id_fkey FOREIGN KEY (need_id) REFERENCES public.training_needs(id) ON DELETE CASCADE,
    CONSTRAINT training_need_events_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE CASCADE,
    CONSTRAINT training_need_events_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_need_events_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_need_events_event_idx ON public.training_need_events USING btree (event_id, associate_id);
ALTER TABLE public.training_need_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "associates readers read training need events" ON public.training_need_events;
CREATE POLICY "associates readers read training need events" ON public.training_need_events FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
GRANT SELECT ON TABLE public.training_need_events TO authenticated;

do $$
declare x record; v_month date; v_need uuid;
begin
  if to_regclass('public.training_actions') is null then return; end if;
  for x in execute $q$select a.* from public.training_actions a where a.status <> 'nao_realizado' order by a.created_at$q$ loop
    v_month := make_date(x.year, coalesce(x.month, 12), 1);
    if x.month is null then v_month := null; end if;
    insert into public.training_profiles(associate_id, group_id) values (x.associate_id, x.group_id) on conflict do nothing;
    v_need := null;
    if x.kind = 'concluir' then
      select n.id into v_need from public.training_needs n where n.associate_id = x.associate_id and n.level = x.level
        and n.line is not distinct from x.line and n.branch is not distinct from x.branch
        and n.done = (x.status = 'realizado') order by n.position limit 1;
    end if;
    if v_need is not null then
      update public.training_needs set month = coalesce(month, v_month) where id = v_need;
    else
      insert into public.training_needs(associate_id, group_id, line, branch, level, title, done, done_on, month, position)
      values (x.associate_id, x.group_id, x.line, x.branch, x.level, case when x.kind <> 'concluir' then left(x.title, 80) end,
        x.status = 'realizado', case when x.status = 'realizado' then (x.updated_at at time zone 'America/Sao_Paulo')::date end, v_month,
        (select coalesce(max(n.position) + 1, 0) from public.training_needs n where n.associate_id = x.associate_id));
    end if;
  end loop;
end $$;

drop function if exists public.training_action_save(uuid, uuid, text, text, text, text, integer, integer, integer);
drop function if exists public.training_action_status_set(uuid, text, text);
drop function if exists public.training_action_delete(uuid);
drop function if exists public.training_action_snapshot(uuid);
drop table if exists public.training_actions;
drop function if exists public.training_adult_save(uuid, uuid, text, jsonb, jsonb);

CREATE OR REPLACE FUNCTION public.training_need_text(p_id uuid) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select concat_ws(' ', coalesce(n.title, concat_ws(' ', n.line, n.branch, 'nível ' || n.level)),
    '· mês ' || to_char(n.month, 'MM/YYYY'),
    '· cursos: ' || (select string_agg(e.title || ' (' || to_char(e.starts_on, 'DD/MM/YYYY') || ')', ', ' order by x.position)
      from public.training_need_events x join public.task_events e on e.id = x.event_id where x.need_id = n.id),
    case when n.done then '(realizado)' end)
  from public.training_needs n where n.id = p_id;
$$;
REVOKE ALL ON FUNCTION public.training_need_text(p_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_adult_snapshot(p_associate_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'advisor', (select x.name from public.training_profiles p join public.associates x on x.id = p.advisor_id where p.associate_id = p_associate_id),
    'notes', (select p.notes from public.training_profiles p where p.associate_id = p_associate_id),
    'training_lines', coalesce((select jsonb_agg(concat_ws(' ', l.line, l.branch, 'nível ' || l.completed, case when l.course > 0 then 'curso ' || l.course end)
      order by l.position) from public.training_lines l where l.associate_id = p_associate_id), '[]'::jsonb),
    'training_needs', coalesce((select jsonb_agg(public.training_need_text(n.id)
      order by n.position) from public.training_needs n where n.associate_id = p_associate_id), '[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION public.training_adult_snapshot(p_associate_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_need_events_write(p_need_id uuid, p_event_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare n public.training_needs%rowtype; list uuid[] := coalesce(p_event_ids, '{}');
begin
  select * into n from public.training_needs where id = p_need_id;
  if cardinality(list) > 10 or exists (
    select 1 from unnest(list) x where not exists (
      select 1 from public.task_events e join public.task_organizers o on o.id = e.organizer_id and o.courses
      where e.id = x and e.group_id = n.group_id)
  ) then
    raise exception 'cursos_da_necessidade_invalidos';
  end if;
  delete from public.training_need_events where need_id = n.id and event_id <> all(list);
  insert into public.training_need_events(need_id, event_id, associate_id, group_id, position)
  select n.id, x.event_id, n.associate_id, n.group_id, (min(x.o) - 1)::smallint
  from unnest(list) with ordinality x(event_id, o) group by x.event_id
  on conflict (need_id, event_id) do update set position = excluded.position;
end;
$$;
REVOKE ALL ON FUNCTION public.training_need_events_write(p_need_id uuid, p_event_ids uuid[]) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb, p_version text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before jsonb; after jsonb; item jsonb; ord bigint; v_need uuid;
begin
  a := public.training_adult_for_edit(p_associate_id);
  if p_version is not null
     and p_version <> coalesce((select p.updated_at::text from public.training_profiles p where p.associate_id = a.id), '') then
    raise exception 'formacao_mudou';
  end if;
  if p_advisor_id = a.id then raise exception 'apf_de_si_mesmo'; end if;
  if p_advisor_id is not null and not exists (
    select 1 from public.associates x where x.id = p_advisor_id and x.group_id = a.group_id and x.branch = 'adulto' and x.deletion_due_on is null
  ) then
    raise exception 'apf_nao_encontrado';
  end if;
  before := public.training_adult_snapshot(a.id);
  insert into public.training_profiles(associate_id, group_id, advisor_id, notes, updated_by)
  values (a.id, a.group_id, p_advisor_id, nullif(trim(coalesce(p_notes, '')), ''), auth.uid())
  on conflict (associate_id) do update
    set advisor_id = excluded.advisor_id, notes = excluded.notes, updated_by = excluded.updated_by, updated_at = now();
  begin
    delete from public.training_lines where associate_id = a.id;
    insert into public.training_lines(associate_id, group_id, line, branch, completed, course, position)
    select a.id, a.group_id, v->>'line', nullif(v->>'branch', '')::public.scout_branch,
      coalesce((v->>'completed')::smallint, 0), coalesce((v->>'course')::smallint, 0), (o - 1)::smallint
    from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) with ordinality x(v, o);
    delete from public.training_needs n where n.associate_id = a.id and not exists (
      select 1 from jsonb_array_elements(coalesce(p_needs, '[]'::jsonb)) x where x->>'id' = n.id::text);
    for item, ord in select x.v, x.o from jsonb_array_elements(coalesce(p_needs, '[]'::jsonb)) with ordinality x(v, o) loop
      select n.id into v_need from public.training_needs n where n.associate_id = a.id and n.id::text = item->>'id';
      if v_need is null then
        insert into public.training_needs(associate_id, group_id, line, branch, level, title, done, done_on, month, position)
        values (a.id, a.group_id, nullif(item->>'line', ''), nullif(item->>'branch', '')::public.scout_branch, (item->>'level')::smallint,
          nullif(trim(coalesce(item->>'title', '')), ''), coalesce((item->>'done')::boolean, false), nullif(item->>'done_on', '')::date,
          nullif(item->>'month', '')::date, (ord - 1)::smallint)
        returning id into v_need;
      else
        update public.training_needs set line = nullif(item->>'line', ''), branch = nullif(item->>'branch', '')::public.scout_branch,
          level = (item->>'level')::smallint, title = nullif(trim(coalesce(item->>'title', '')), ''),
          done = coalesce((item->>'done')::boolean, false), done_on = nullif(item->>'done_on', '')::date,
          month = case when item ? 'month' then nullif(item->>'month', '')::date else month end, position = (ord - 1)::smallint
        where id = v_need;
      end if;
      if item ? 'events' then
        perform public.training_need_events_write(v_need, array(select jsonb_array_elements_text(item->'events')::uuid));
      end if;
    end loop;
  exception
    when unique_violation then raise exception 'linha_de_formacao_repetida';
    when check_violation or invalid_text_representation or not_null_violation or invalid_datetime_format or datetime_field_overflow then raise exception 'situacao_formativa_invalida';
  end;
  after := public.training_adult_snapshot(a.id);
  if before is distinct from after then
    perform public.training_audit(a.group_id, 'training.adult_saved', 'associate', a.id, jsonb_build_object('before', before, 'after', after));
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb, p_version text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb, p_version text) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) RETURNS void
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
  ) and not exists (
    select 1 from public.training_need_events x join public.associates a on a.id = x.associate_id and a.deletion_due_on is null
    where x.event_id = e.id and x.associate_id = p_associate_id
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
REVOKE ALL ON FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_need_for_edit(p_need_id uuid) RETURNS public.training_needs
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare n public.training_needs%rowtype;
begin
  select * into n from public.training_needs where id = p_need_id;
  if n.id is null then raise exception 'necessidade_nao_encontrada'; end if;
  perform public.training_adult_for_edit(n.associate_id);
  select * into n from public.training_needs where id = p_need_id for update;
  if n.id is null then raise exception 'necessidade_nao_encontrada'; end if;
  insert into public.training_profiles(associate_id, group_id, updated_by) values (n.associate_id, n.group_id, auth.uid())
  on conflict (associate_id) do update set updated_by = excluded.updated_by, updated_at = now();
  return n;
end;
$$;
REVOKE ALL ON FUNCTION public.training_need_for_edit(p_need_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_need_plan(p_need_id uuid, p_event_ids uuid[], p_month date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare n public.training_needs%rowtype; before text; after text;
begin
  n := public.training_need_for_edit(p_need_id);
  before := public.training_need_text(n.id);
  update public.training_needs set month = date_trunc('month', p_month)::date where id = n.id;
  perform public.training_need_events_write(n.id, p_event_ids);
  after := public.training_need_text(n.id);
  if before is distinct from after then
    perform public.training_audit(n.group_id, 'training.need_planned', 'associate', n.associate_id,
      jsonb_build_object('before', jsonb_build_object('training_need', before), 'after', jsonb_build_object('training_need', after)));
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.training_need_plan(p_need_id uuid, p_event_ids uuid[], p_month date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_need_plan(p_need_id uuid, p_event_ids uuid[], p_month date) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_need_mark(p_need_id uuid, p_done boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare n public.training_needs%rowtype; before text;
begin
  n := public.training_need_for_edit(p_need_id);
  if n.done = coalesce(p_done, false) then return; end if;
  before := public.training_need_text(n.id);
  update public.training_needs set done = coalesce(p_done, false), done_on = case when p_done then public.tasks_today() end where id = n.id;
  perform public.training_audit(n.group_id, 'training.need_marked', 'associate', n.associate_id,
    jsonb_build_object('before', jsonb_build_object('training_need', before),
      'after', jsonb_build_object('training_need', public.training_need_text(n.id))));
end;
$$;
REVOKE ALL ON FUNCTION public.training_need_mark(p_need_id uuid, p_done boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_need_mark(p_need_id uuid, p_done boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_need_reviewed(p_need_id uuid, p_event_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare n public.training_needs%rowtype;
begin
  n := public.training_need_for_edit(p_need_id);
  update public.training_need_events set reviewed = true where need_id = n.id and event_id = p_event_id and not reviewed;
  if found then
    perform public.training_audit(n.group_id, 'training.need_reviewed', 'associate', n.associate_id,
      jsonb_build_object('course', (select title from public.task_events where id = p_event_id)));
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.training_need_reviewed(p_need_id uuid, p_event_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_need_reviewed(p_need_id uuid, p_event_id uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_courses_of(p_group_id uuid, p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_on', e.starts_on, 'ends_on', e.ends_on, 'location', e.location,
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

CREATE OR REPLACE FUNCTION public.training_year(p_group_id uuid, p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when public.can_read_associates(p_group_id) then public.training_courses_of(p_group_id, p_year) else '[]'::jsonb end;
$$;
REVOKE ALL ON FUNCTION public.training_year(p_group_id uuid, p_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_year(p_group_id uuid, p_year integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_board(p_group_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when public.can_read_tasks(p_group_id) or public.can_read_associates(p_group_id) then jsonb_build_object(
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''),
        'lines', coalesce((select jsonb_agg(jsonb_build_object('line', l.line, 'branch', l.branch, 'completed', l.completed, 'course', l.course) order by l.position)
          from public.training_lines l where l.associate_id = a.id), '[]'::jsonb),
        'needs', (select jsonb_agg(jsonb_build_object('id', n.id, 'line', n.line, 'branch', n.branch, 'level', n.level, 'title', n.title,
            'done', n.done, 'done_on', n.done_on, 'month', n.month,
            'events', coalesce((select jsonb_agg(jsonb_build_object('id', x.event_id, 'reviewed', x.reviewed) order by x.position)
              from public.training_need_events x where x.need_id = n.id), '[]'::jsonb)) order by n.position)
          from public.training_needs n where n.associate_id = a.id)) order by a.name)
      from public.associates a where a.group_id = p_group_id and a.active and a.deletion_due_on is null
        and exists (select 1 from public.training_needs n where n.associate_id = a.id)), '[]'::jsonb),
    'courses', coalesce((select jsonb_agg((c - 'price_cents') || jsonb_build_object('people',
        coalesce((select jsonb_agg(p - 'funded' - 'reason') from jsonb_array_elements(c->'people') p), '[]'::jsonb)))
      from jsonb_array_elements(public.training_courses_of(p_group_id, null)) c), '[]'::jsonb)
  ) end;
$$;
REVOKE ALL ON FUNCTION public.training_board(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_board(p_group_id uuid) TO authenticated;

commit;
