-- 045 — Ações: partes EAD / Presencial de um evento (apps/gestao/docs/acoes/modelo.md).
--
-- Um curso (ou qualquer evento) pode ter partes EAD e Presencial, em qualquer ordem e combinação, cada uma com início,
-- fim e local. O evento continua um só (uma preparação, um acompanhamento); a data dele é a do começo da primeira parte
-- até o fim da última (a action calcula). Grava por função própria: a importação por CSV não mexe nas partes.

create table public.task_event_parts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.task_events(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  mode text not null check (mode in ('ead', 'presencial')),
  starts_on date not null,
  ends_on date,
  location text not null default '',
  position int not null default 0,
  constraint task_event_parts_range check (ends_on is null or ends_on > starts_on)
);
create index task_event_parts_event_idx on public.task_event_parts(event_id, starts_on);
alter table public.task_event_parts enable row level security;
create policy "tasks readers read task_event_parts" on public.task_event_parts
  for select using (public.can_read_tasks(group_id));
grant select on public.task_event_parts to authenticated;

/**
 * Partes de um evento: `[{"mode": "ead", "starts_on": "2027-02-24", "ends_on": "2027-04-03", "location": ""}]`. A lista
 * substitui a anterior; vazia = evento sem partes. Evento com partes não tem datas alternativas.
 */
create function public.task_event_parts_set(p_event_id uuid, p_parts jsonb) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype; item jsonb; s date; f date; m text; pos int := 0; before jsonb; after jsonb;
begin
  e := public.task_event_for_edit(p_event_id);
  if jsonb_typeof(coalesce(p_parts, '[]')) <> 'array' then raise exception 'Partes inválidas'; end if;
  if jsonb_array_length(coalesce(p_parts, '[]')) > 6 then raise exception 'No máximo 6 partes'; end if;
  if jsonb_array_length(coalesce(p_parts, '[]')) > 0
    and exists (select 1 from public.task_event_alternatives where event_id = e.id) then
    raise exception 'Evento com partes não tem datas alternativas';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('mode', mode, 'starts_on', starts_on, 'ends_on', ends_on,
    'location', location) order by starts_on, position), '[]') into before
    from public.task_event_parts where event_id = e.id;
  delete from public.task_event_parts where event_id = e.id;
  for item in select value from jsonb_array_elements(coalesce(p_parts, '[]')) loop
    m := item->>'mode';
    s := nullif(item->>'starts_on', '')::date;
    f := nullif(nullif(item->>'ends_on', '')::date, s);
    if m is null or m not in ('ead', 'presencial') then raise exception 'Modalidade da parte inválida'; end if;
    if s is null then raise exception 'Informe o início de cada parte'; end if;
    if f is not null and f < s then raise exception 'O fim da parte deve ser depois do início'; end if;
    insert into public.task_event_parts(event_id, group_id, mode, starts_on, ends_on, location, position)
      values (e.id, e.group_id, m, s, f, left(coalesce(item->>'location', ''), 120), pos);
    pos := pos + 1;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('mode', mode, 'starts_on', starts_on, 'ends_on', ends_on,
    'location', location) order by starts_on, position), '[]') into after
    from public.task_event_parts where event_id = e.id;
  if before <> after then
    perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
      jsonb_build_object('before', jsonb_build_object('parts', before), 'after', jsonb_build_object('parts', after)));
  end if;
end;
$$;

revoke all on function public.task_event_parts_set(uuid, jsonb) from public;
grant execute on function public.task_event_parts_set(uuid, jsonb) to authenticated;

-- e o contrário: evento com partes não recebe datas alternativas
create or replace function public.task_event_alternatives_set(p_event_id uuid, p_dates jsonb) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype; item jsonb; s date; f date; before jsonb; after jsonb;
begin
  e := public.task_event_for_edit(p_event_id);
  if jsonb_typeof(coalesce(p_dates, '[]')) <> 'array' then raise exception 'Datas alternativas inválidas'; end if;
  if jsonb_array_length(coalesce(p_dates, '[]')) > 5 then raise exception 'No máximo 5 datas alternativas'; end if;
  if jsonb_array_length(coalesce(p_dates, '[]')) > 0
    and exists (select 1 from public.task_event_parts where event_id = e.id) then
    raise exception 'Evento com partes não tem datas alternativas';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('starts_on', starts_on, 'ends_on', ends_on) order by starts_on), '[]')
    into before from public.task_event_alternatives where event_id = e.id;
  delete from public.task_event_alternatives where event_id = e.id;
  for item in select value from jsonb_array_elements(coalesce(p_dates, '[]')) loop
    s := nullif(item->>'starts_on', '')::date;
    f := nullif(nullif(item->>'ends_on', '')::date, s);
    if s is null then raise exception 'Informe cada data alternativa'; end if;
    if f is not null and f < s then raise exception 'O fim da data alternativa deve ser depois do início'; end if;
    if s = e.starts_on and f is not distinct from e.ends_on then continue; end if;
    if exists (select 1 from public.task_event_alternatives where event_id = e.id and starts_on = s
      and ends_on is not distinct from f) then continue; end if;
    insert into public.task_event_alternatives(event_id, group_id, starts_on, ends_on) values (e.id, e.group_id, s, f);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('starts_on', starts_on, 'ends_on', ends_on) order by starts_on), '[]')
    into after from public.task_event_alternatives where event_id = e.id;
  -- havendo alternativa, a data está a definir
  if after <> '[]' and not 'data' = any(e.pending_fields) then
    update public.task_events set pending_fields = (select array_agg(x.v order by x.v) from unnest(e.pending_fields || 'data'::text) as x(v))
      where id = e.id;
  end if;
  if before <> after then
    perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
      jsonb_build_object('before', jsonb_build_object('alternatives', before), 'after', jsonb_build_object('alternatives', after)));
  end if;
end;
$$;

drop view if exists public.task_event_rows;
create view public.task_event_rows with (security_invoker = true) as
select e.id, e.group_id, e.plan_id, p.year as plan_year, e.organizer_id, o.name as organizer_name,
  o.short as organizer_short, o.external, o.position as organizer_position, e.title, e.short, e.starts_on, e.ends_on,
  e.time_text, e.location, e.theme, e.highlight, e.registration_until, e.link, e.attendance, e.notes, e.created_by,
  coalesce((select array_agg(s.section_id) from public.task_event_sections s where s.event_id = e.id), '{}') as section_ids,
  e.pending_fields,
  coalesce((select jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) order by a.starts_on)
    from public.task_event_alternatives a where a.event_id = e.id), '[]') as alternatives,
  coalesce((select jsonb_agg(jsonb_build_object('mode', p.mode, 'starts_on', p.starts_on, 'ends_on', p.ends_on,
    'location', p.location) order by p.starts_on, p.position)
    from public.task_event_parts p where p.event_id = e.id), '[]') as parts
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
  t.pending_fields, coalesce(e.pending_fields, '{}') as event_pending_fields,
  coalesce((select jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) order by a.starts_on)
    from public.task_event_alternatives a where a.event_id = e.id), '[]') as event_alternatives,
  coalesce((select jsonb_agg(jsonb_build_object('mode', p.mode, 'starts_on', p.starts_on, 'ends_on', p.ends_on,
    'location', p.location) order by p.starts_on, p.position)
    from public.task_event_parts p where p.event_id = e.id), '[]') as event_parts
from public.tasks t
join public.task_plans p on p.id = t.plan_id
left join public.task_events e on e.id = t.event_id
cross join lateral (select public.task_responsibles_json(t.id) as responsibles) r;
grant select on public.task_rows to authenticated;
