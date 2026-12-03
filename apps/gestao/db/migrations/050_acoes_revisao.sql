-- 050: "para revisar" e "a confirmar" nas Ações.
--
-- Para revisar (como Financeiro, Associados e Inventário): ação, evento ou marca gravados por Colaborador das Ações, e as
-- marcas que chegam pela fila sem sinal (`p_quick`), ficam `para_revisar` até um Editor revisar (`tasks_review`).
-- A confirmar: marca com data futura é "prevista" (`task_checks.planned`); passado o dia, pede "aconteceu?" (gravar de
-- novo com a data já passada confirma). Evento do grupo cuja data passou sem `outcome` pede realizado ou cancelado
-- (`task_event_outcome_set`; adiar = mudar a data no evento). Quem responde pela ação ou um Editor confirma.

alter table public.tasks
  add column review_status text not null default 'revisado' check (review_status in ('para_revisar', 'revisado')),
  add column reviewed_by uuid references auth.users(id) on delete set null,
  add column reviewed_at timestamptz;
alter table public.task_events
  add column review_status text not null default 'revisado' check (review_status in ('para_revisar', 'revisado')),
  add column reviewed_by uuid references auth.users(id) on delete set null,
  add column reviewed_at timestamptz,
  add column outcome text check (outcome in ('realizado', 'cancelado')),
  add column outcome_by uuid references auth.users(id) on delete set null,
  add column outcome_at timestamptz;
alter table public.task_checks
  add column review_status text not null default 'revisado' check (review_status in ('para_revisar', 'revisado')),
  add column reviewed_by uuid references auth.users(id) on delete set null,
  add column reviewed_at timestamptz,
  add column planned boolean not null default false;

create index tasks_review_idx on public.tasks(group_id) where review_status = 'para_revisar';
create index task_events_review_idx on public.task_events(group_id) where review_status = 'para_revisar';
create index task_checks_review_idx on public.task_checks(group_id) where review_status = 'para_revisar';
create index task_checks_planned_idx on public.task_checks(group_id, done_on) where planned;

/** Ação ou evento gravado por Colaborador das Ações fica para revisar (o que um Editor grava não muda a situação). */
create function public.tasks_contributor_review() returns trigger
  language plpgsql security definer set search_path to '' as $$
begin
  if public.tasks_role_of(new.group_id) = 'contributor' then
    new.review_status := 'para_revisar';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function public.tasks_contributor_review() from public;
create trigger tasks_contributor_review before insert or update on public.tasks
  for each row execute function public.tasks_contributor_review();
create trigger task_events_contributor_review before insert or update on public.task_events
  for each row execute function public.tasks_contributor_review();

drop function public.task_check_set(uuid, date, uuid, text, date, text, uuid, uuid);
CREATE OR REPLACE FUNCTION public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date, p_note text, p_associate_id uuid DEFAULT NULL::uuid, p_stage_id uuid DEFAULT NULL::uuid, p_quick boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  t public.tasks%rowtype; plan_year int; m date := date_trunc('month', p_period)::date; before jsonb;
  clean_note text := public.tasks_clean(p_note);
  -- data futura = prevista (a confirmar depois do dia); Colaborador, fila sem sinal e registro rápido = para revisar
  is_planned boolean := coalesce(p_done_on > public.tasks_today(), false);
  review text;
begin
  select * into t from public.tasks where id = p_task_id;
  if t.id is null or not public.can_write_tasks(t.group_id) then raise exception 'Ação não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(t.group_id) and not public.task_is_mine(t.id) then
    raise exception 'Só quem responde pela ação ou um Editor das Ações marca o acompanhamento';
  end if;
  select year into plan_year from public.task_plans where id = t.plan_id;
  if p_value is not null and p_value not in ('ok', 'nao', 'na') then raise exception 'Marca inválida'; end if;

  -- período
  if t.cadence in ('mensal', 'continua') and m is null then raise exception 'Informe o mês'; end if;
  if t.cadence = 'continua' and extract(month from m)::smallint <> all(t.months) then
    raise exception 'A ação não é acompanhada nesse mês';
  end if;
  if t.cadence = 'etapas' then
    if p_stage_id is null or not exists (select 1 from public.task_stages where id = p_stage_id and task_id = t.id) then
      raise exception 'Informe a etapa';
    end if;
    m := null;
  elsif p_stage_id is not null then
    raise exception 'A ação não é acompanhada por etapas';
  end if;
  if t.cadence = 'unica' then m := null; end if;

  -- unidade
  if p_section_id is not null and p_associate_id is not null then raise exception 'Marque uma seção ou uma pessoa'; end if;
  if t.unit = 'grupo' and (p_section_id is not null or p_associate_id is not null) then
    raise exception 'A ação é acompanhada pelo grupo';
  end if;
  if t.unit = 'secao' then
    if p_associate_id is not null then raise exception 'A ação é acompanhada por seção'; end if;
    if p_section_id is null and not t.group_line then raise exception 'Escolha a seção'; end if;
    if p_section_id is not null and not exists (select 1 from public.task_sections where task_id = t.id and section_id = p_section_id) then
      raise exception 'A ação não é acompanhada nessa seção';
    end if;
  end if;
  if t.unit = 'pessoa' then
    if p_section_id is not null then raise exception 'A ação é acompanhada por pessoa'; end if;
    if p_associate_id is null or not exists (select 1 from public.task_people where task_id = t.id and associate_id = p_associate_id) then
      raise exception 'A pessoa não é acompanhada nesta ação';
    end if;
  end if;
  if is_planned and p_value in ('nao', 'na') then raise exception 'Data futura é prevista: marque OK quando acontecer'; end if;
  review := case when p_quick or public.tasks_role_of(t.group_id) = 'contributor' then 'para_revisar' else 'revisado' end;

  select to_jsonb(c) - 'id' - 'group_id' into before from public.task_checks c
  where c.task_id = t.id and c.period is not distinct from m and c.stage_id is not distinct from p_stage_id
    and c.section_id is not distinct from p_section_id and c.associate_id is not distinct from p_associate_id;
  if p_value is null and p_done_on is null and clean_note is null then
    delete from public.task_checks
    where task_id = t.id and period is not distinct from m and stage_id is not distinct from p_stage_id
      and section_id is not distinct from p_section_id and associate_id is not distinct from p_associate_id;
  else
    insert into public.task_checks(task_id, group_id, period, stage_id, section_id, associate_id, value, done_on, note,
      updated_by, updated_at, planned, review_status, reviewed_by, reviewed_at)
    values (t.id, t.group_id, m, p_stage_id, p_section_id, p_associate_id, p_value, p_done_on, clean_note, auth.uid(), now(),
      is_planned, review, case when review = 'revisado' then auth.uid() end, case when review = 'revisado' then now() end)
    on conflict on constraint task_checks_unique do update set value = excluded.value, done_on = excluded.done_on,
      note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at, planned = excluded.planned,
      review_status = excluded.review_status, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at;
  end if;
  perform public.tasks_audit(t.group_id, 'task.checked', 'task', t.id, jsonb_build_object('period', m, 'stage_id', p_stage_id,
    'section_id', p_section_id, 'associate_id', p_associate_id, 'before', before,
    'after', jsonb_build_object('value', p_value, 'done_on', p_done_on, 'note', clean_note, 'planned', is_planned),
    'review_status', review, 'quick', p_quick));
end;
$function$;
revoke all on function public.task_check_set(uuid, date, uuid, text, date, text, uuid, uuid, boolean) from public;
grant execute on function public.task_check_set(uuid, date, uuid, text, date, text, uuid, uuid, boolean) to authenticated;

/** Editor das Ações marca como revisados ações, eventos e marcas (ids de cada tipo); devolve quantos mudaram. */
create function public.tasks_review(p_group_id uuid, p_task_ids uuid[], p_event_ids uuid[], p_check_ids uuid[])
  returns integer language plpgsql security definer set search_path to '' as $$
declare total integer := 0; n integer;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só um Editor das Ações revisa'; end if;
  update public.tasks set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_task_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  update public.task_events set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_event_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  update public.task_checks set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
  where group_id = p_group_id and id = any(coalesce(p_check_ids, '{}')) and review_status = 'para_revisar';
  get diagnostics n = row_count; total := total + n;
  perform public.tasks_audit(p_group_id, 'tasks.reviewed', 'group', p_group_id, jsonb_build_object(
    'task_ids', coalesce(p_task_ids, '{}'), 'event_ids', coalesce(p_event_ids, '{}'), 'check_ids', coalesce(p_check_ids, '{}'),
    'count', total));
  return total;
end;
$$;
revoke all on function public.tasks_review(uuid, uuid[], uuid[], uuid[]) from public;
grant execute on function public.tasks_review(uuid, uuid[], uuid[], uuid[]) to authenticated;

/** O evento tem ação de acompanhamento pela qual a pessoa responde (direto ou pela área). */
create function public.task_event_is_mine(p_event_id uuid) returns boolean
  language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.tasks t where t.event_id = p_event_id and t.kind = 'evento' and public.task_is_mine(t.id));
$$;
revoke all on function public.task_event_is_mine(uuid) from public;
grant execute on function public.task_event_is_mine(uuid) to authenticated;

/** Realização do evento: 'realizado', 'cancelado' ou null (volta a previsto). Responsável pelo evento ou Editor. */
create function public.task_event_outcome_set(p_event_id uuid, p_outcome text) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.can_write_tasks(e.group_id) then raise exception 'Evento não encontrado ou sem permissão'; end if;
  if not public.can_manage_tasks(e.group_id) and not public.task_event_is_mine(e.id) then
    raise exception 'Só quem responde pelo evento ou um Editor das Ações confirma a realização';
  end if;
  if p_outcome is not null and p_outcome not in ('realizado', 'cancelado') then raise exception 'Situação inválida'; end if;
  if p_outcome = 'realizado' and e.starts_on > public.tasks_today() then
    raise exception 'O evento ainda não começou: para mudar a data, edite o evento';
  end if;
  update public.task_events set outcome = p_outcome, outcome_by = auth.uid(), outcome_at = now(), updated_at = now()
  where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.outcome', 'task_event', e.id,
    jsonb_build_object('before', e.outcome, 'after', p_outcome));
end;
$$;
revoke all on function public.task_event_outcome_set(uuid, text) from public;
grant execute on function public.task_event_outcome_set(uuid, text) to authenticated;

create or replace view public.task_rows with (security_invoker = true) as
 SELECT t.id,
    t.group_id,
    t.plan_id,
    p.year AS plan_year,
    t.kind,
    t.cadence,
    t.title,
    t.short,
    t.event_id,
    e.title AS event_title,
    e.short AS event_short,
    e.starts_on AS event_starts_on,
    e.ends_on AS event_ends_on,
    e.registration_until AS event_registration_until,
    e.organizer_id AS event_organizer_id,
    t.starts_on,
    t.due_on,
    t.date_text,
    t.months,
    t.remind_days,
    t.notes,
    t."position",
    t.created_by,
    t.created_at,
    t.updated_at,
    r.responsibles,
    t.unit,
    t.group_line,
    t.due_kind,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on) ORDER BY s."position") AS jsonb_agg
           FROM task_stages s
          WHERE s.task_id = t.id), '[]'::jsonb) AS stages,
    task_people_json(t.id) AS people,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) ORDER BY o."position") AS jsonb_agg
           FROM task_origins o
          WHERE o.task_id = t.id), '[]'::jsonb) AS origins,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM task_sections s
          WHERE s.task_id = t.id), '{}'::uuid[]) AS section_ids,
    task_is_mine(t.id) AS mine,
    inventory_search_normalize(concat_ws(' '::text, t.title, t.short, e.title, e.short, t.notes, ( SELECT string_agg(concat_ws(' '::text, x.value ->> 'label'::text, x.value ->> 'name'::text), ' '::text) AS string_agg
           FROM jsonb_array_elements(r.responsibles) x(value)))) AS search_text,
    t.pending_fields,
    COALESCE(e.pending_fields, '{}'::text[]) AS event_pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM task_event_alternatives a
          WHERE a.event_id = e.id), '[]'::jsonb) AS event_alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM task_event_parts p_1
          WHERE p_1.event_id = e.id), '[]'::jsonb) AS event_parts,
    t.review_status
   FROM tasks t
     JOIN task_plans p ON p.id = t.plan_id
     LEFT JOIN task_events e ON e.id = t.event_id
     CROSS JOIN LATERAL ( SELECT task_responsibles_json(t.id) AS responsibles) r;

create or replace view public.task_event_rows with (security_invoker = true) as
 SELECT e.id,
    e.group_id,
    e.plan_id,
    p.year AS plan_year,
    e.organizer_id,
    o.name AS organizer_name,
    o.short AS organizer_short,
    o.external,
    o."position" AS organizer_position,
    e.title,
    e.short,
    e.starts_on,
    e.ends_on,
    e.time_text,
    e.location,
    e.theme,
    e.highlight,
    e.registration_until,
    e.link,
    e.attendance,
    e.notes,
    e.created_by,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM task_event_sections s
          WHERE s.event_id = e.id), '{}'::uuid[]) AS section_ids,
    e.pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM task_event_alternatives a
          WHERE a.event_id = e.id), '[]'::jsonb) AS alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM task_event_parts p_1
          WHERE p_1.event_id = e.id), '[]'::jsonb) AS parts,
    e.review_status,
    e.outcome
   FROM task_events e
     JOIN task_plans p ON p.id = e.plan_id
     JOIN task_organizers o ON o.id = e.organizer_id;
