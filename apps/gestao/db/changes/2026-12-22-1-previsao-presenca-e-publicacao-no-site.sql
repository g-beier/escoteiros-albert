-- Mudança única do deploy de 2026-12-22 (reúne as 11 mudanças de 2026-12-21 e 2026-12-22):
--   1. a previsão de presença sai do Ações: some a tabela task_attendance, COM as respostas que estiverem nela;
--   2. frequência dos adultos ligada a eventos, previsão de presença, observação e ordem pelas áreas do Ações;
--   3. publicação no site: contas do Financeiro e contagem de associados (API /publico/*, papel anon).
-- Idempotente e numa transação só. Aplicar junto com o deploy do app: o app antigo ainda usa o que sai no item 1.
begin;
-- as funções citam umas às outras: o corpo só é conferido no uso
set local check_function_bodies = off;

-- ===== Previsão de presença e frequência dos adultos =====

drop view if exists public.task_event_rows;

drop function if exists public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_registration_until date, p_link text, p_attendance boolean, p_notes text, p_section_ids uuid[]);

drop function if exists public.task_attendance_set(p_event_id uuid, p_associate_id uuid, p_answer text, p_code text);

drop function if exists public.import_task_attendance(p_group_id uuid, p_rows jsonb);

drop table if exists public.task_attendance;

alter table public.task_events drop column if exists attendance;

CREATE VIEW public.task_event_rows WITH (security_invoker='true') AS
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
    ((NOT o.external) AND (NOT o.commemorative) AND (EXISTS ( SELECT 1
           FROM public.task_plan_months pm
          WHERE ((pm.plan_id = e.plan_id) AND ((pm.super_saturday = e.starts_on) OR (EXISTS ( SELECT 1
                   FROM public.task_event_parts pt
                  WHERE ((pt.event_id = e.id) AND (pt.starts_on = pm.super_saturday))))))))) AS super_saturday,
    e.registration_until,
    e.link,
    e.notes,
    e.created_by,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_event_sections s
          WHERE (s.event_id = e.id)), '{}'::uuid[]) AS section_ids,
    e.pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS parts,
    e.review_status,
    e.outcome,
    e.color
   FROM ((public.task_events e
     JOIN public.task_plans p ON ((p.id = e.plan_id)))
     JOIN public.task_organizers o ON ((o.id = e.organizer_id)));

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE public.task_event_rows TO authenticated;

CREATE OR REPLACE FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_registration_until date, p_link text, p_notes text, p_section_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; before jsonb; e public.task_events%rowtype;
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  if not exists (select 1 from public.task_plans where id = p_plan_id and group_id = p_group_id) then
    raise exception 'plano_nao_encontrado';
  end if;
  if not exists (select 1 from public.task_organizers where id = p_organizer_id and group_id = p_group_id) then
    raise exception 'escolha_o_orgao_do_evento';
  end if;
  if public.tasks_clean(p_title) is null then raise exception 'informe_o_nome_do_evento'; end if;
  if p_starts_on is null then raise exception 'informe_a_data_do_evento'; end if;
  if p_ends_on is not null and p_ends_on < p_starts_on then raise exception 'o_fim_do_evento_deve_ser_depois_do_inicio'; end if;
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'secao_nao_encontrada_no_grupo';
  end if;
  if p_event_id is null then
    insert into public.task_events(group_id, plan_id, organizer_id, title, short, starts_on, ends_on, time_text, location,
      theme, registration_until, link, notes, created_by)
    values (p_group_id, p_plan_id, p_organizer_id, public.tasks_clean(p_title), public.tasks_clean(p_short), p_starts_on,
      nullif(p_ends_on, p_starts_on), public.tasks_clean(p_time_text), public.tasks_clean(p_location),
      public.tasks_clean(p_theme), p_registration_until, public.tasks_clean(p_link),
      app_private.clean_multiline_text(p_notes), auth.uid())
    returning id into saved;
  else
    e := public.task_event_for_edit(p_event_id);
    if e.group_id <> p_group_id then raise exception 'evento_nao_encontrado_3'; end if;
    before := public.task_event_snapshot(e.id);
    update public.task_events set plan_id = p_plan_id, organizer_id = p_organizer_id, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), starts_on = p_starts_on, ends_on = nullif(p_ends_on, p_starts_on),
      time_text = public.tasks_clean(p_time_text), location = public.tasks_clean(p_location),
      theme = public.tasks_clean(p_theme), registration_until = p_registration_until,
      link = public.tasks_clean(p_link), notes = app_private.clean_multiline_text(p_notes),
      updated_at = now()
    where id = e.id returning id into saved;
    -- as ações do evento acompanham a troca de plano
    update public.tasks set plan_id = p_plan_id where event_id = saved and plan_id <> p_plan_id;
  end if;
  delete from public.task_event_sections where event_id = saved and section_id <> all(coalesce(p_section_ids, '{}'));
  insert into public.task_event_sections(event_id, section_id, group_id)
  select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  perform public.tasks_audit(p_group_id, case when before is null then 'task_event.created' else 'task_event.updated' end,
    'task_event', saved, jsonb_build_object('before', before, 'after', public.task_event_snapshot(saved)));
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_events(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_organizer uuid;
  v_event uuid;
  v_saved uuid;
  v_code text;
  created integer := 0;
  updated integer := 0;
  organizers integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_eventos'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception '%', public.err('nao_ha_programa_de_grupo_de', jsonb_build_array(r->>'year')); end if;
      select id into v_organizer from public.task_organizers
      where group_id = p_group_id and lower(name) = lower(trim(r->>'organizer'));
      if v_organizer is null then
        v_organizer := public.task_organizer_save(p_group_id, null, trim(r->>'organizer'), null, true, false);
        organizers := organizers + 1;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_event := nullif(r->>'id', '')::uuid;
      -- id de outro banco (exportar tudo → importar): o evento novo nasce com ele
      perform public.import_set_id('task_events', (r->>'presetId')::uuid);
      if v_event is null and v_code is not null then
        select e.id into v_event from public.task_events e where e.plan_id = v_plan and lower(e.import_code) = lower(v_code);
      end if;
      if v_event is null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(trim(r->>'title')) and e.starts_on = (r->>'starts_on')::date
          and (v_code is null or e.import_code is null);
      end if;
      v_saved := public.task_event_save(p_group_id, v_event, v_plan, v_organizer, r->>'title', r->>'short',
        (r->>'starts_on')::date, nullif(r->>'ends_on', '')::date, r->>'time_text', r->>'location', r->>'theme',
        nullif(r->>'registration_until', '')::date, r->>'link', r->>'notes',
        public.import_task_section_ids(p_group_id, r->'section_ids'));
      if v_code is not null then
        update public.task_events set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      perform public.import_set_id('task_events', null);
      if r ? 'parts' then perform public.task_event_parts_set(v_saved, r->'parts'); end if;
      if r ? 'alternatives' then perform public.task_event_alternatives_set(v_saved, r->'alternatives'); end if;
      if r ? 'pending_fields' then
        perform public.task_pending_set('evento', v_saved, array(select jsonb_array_elements_text(r->'pending_fields')));
      end if;
      if r ? 'outcome' then perform public.task_event_outcome_set(v_saved, nullif(r->>'outcome', '')); end if;
      if r ? 'color' then perform public.task_event_color_set(v_saved, nullif(r->>'color', '')); end if;
      -- supersábado: é do mês do plano (Plano do ano); o evento só o liga ou desliga na data em que começa
      if r ? 'super_saturday' then
        perform public.task_plan_super_saturday_set(v_plan, (r->>'starts_on')::date, (r->>'super_saturday')::boolean);
      end if;
      if v_event is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception '%', public.err('acoes_eventos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  f jsonb;
  kind text;
  rows jsonb;
  result jsonb := '{}'::jsonb;
  done jsonb;
begin
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then raise exception 'nada_para_importar'; end if;
  -- A carga do inventário limpa uma vez por envio (import_inventory_wipe).
  perform set_config('geas.inventory_wiped', '', true);
  perform set_config('geas.import_inactive', '', true);
  -- Durante o envio, regras novas não barram dados antigos que voltam como estavam (control_status_check).
  perform set_config('geas.importing', 'on', true);
  for f in select value from jsonb_array_elements(p_files) loop
    kind := f->>'kind';
    rows := coalesce(f->'rows', '[]'::jsonb);
    if jsonb_typeof(rows) <> 'array' then raise exception '%', public.err('linhas_invalidas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) > 50000 then raise exception '%', public.err('csv_no_maximo_50_000_linhas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) = 0 then continue; end if;
    if kind in ('acoes', 'acoes-responsaveis') then rows := public.import_task_new_areas(p_group_id, rows); end if;
    if kind in ('acoes-eventos', 'acoes') then perform public.import_task_plans(p_group_id, rows); end if;
    done := case kind
      when 'secoes' then public.import_sections(p_group_id, rows)
      when 'itens-controle' then public.import_control_items(p_group_id, rows)
      when 'pessoas' then public.import_people(p_group_id, rows)
      when 'movimentacoes' then public.import_movements(p_group_id, rows)
      when 'funcoes' then public.import_functions(p_group_id, rows)
      when 'responsaveis' then public.import_relatives(p_group_id, rows)
      when 'controle' then public.import_controls(p_group_id, rows)
      when 'vida-escoteira' then public.import_life(p_group_id, rows)
      when 'frequencia-jovens' then public.import_attendance_youth(p_group_id, rows)
      when 'frequencia-adultos' then public.import_attendance_adult(p_group_id, rows)
      when 'frequencia-config' then public.import_attendance_config(p_group_id, rows)
      when 'inventario-familias' then public.import_inventory_families(p_group_id, rows)
      when 'inventario-divisoes' then public.import_inventory_divisions(p_group_id, rows)
      when 'inventario-lotes' then public.import_inventory_lots(p_group_id, rows)
      when 'inventario-pecas' then public.import_inventory_units(p_group_id, rows)
      when 'rubricas' then public.import_categories(p_group_id, rows)
      when 'contas' then public.import_accounts(p_group_id, rows)
      when 'formas-pagamento' then public.import_payment_methods(p_group_id, rows)
      when 'mensalidades-config' then public.import_fee_config(p_group_id, rows)
      when 'mensalidades-associados' then public.import_fee_people(p_group_id, rows)
      when 'mensalidades' then public.import_fee_records(p_group_id, rows)
      when 'dividas' then public.import_debts(p_group_id, rows)
      when 'lancamentos' then public.import_ledger_entries(p_group_id, rows)
      when 'acoes-plano' then public.import_task_plan_rows(p_group_id, rows)
      when 'acoes-orgaos' then public.import_task_organizers(p_group_id, rows)
      when 'acoes-areas' then public.import_task_areas(p_group_id, rows)
      when 'acoes-espacos' then public.import_task_spaces(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      when 'acoes-acompanhamento' then public.import_task_checks(p_group_id, rows)
      when 'acoes-reservas' then public.import_task_bookings(p_group_id, rows)
      else null end;
    if done is null then raise exception '%', public.err('a_importacao_de_csv_nao_esta_disponivel', jsonb_build_array(kind)); end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  perform public.import_finish_inactive(p_group_id);
  perform set_config('geas.importing', '', true);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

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

create or replace function public.attendance_adult_mark_check_date() returns trigger
language plpgsql security definer set search_path to ''
as $$
declare
  session public.attendance_sessions%rowtype;
begin
  select * into session from public.attendance_sessions where id = new.session_id for share;
  if session.day is null then
    raise exception 'frequencia_de_evento_ainda_indisponivel';
  end if;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.attendance_session_save(p_group_id uuid, p_id uuid, p_day date, p_label text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- rótulo sempre em maiúsculas ("CDE", "REUNIÃO DE CHEFIA"): tela, importação e PDF iguais
declare s public.attendance_sessions%rowtype; clean_label text := nullif(upper(trim(coalesce(p_label, ''))), ''); new_id uuid;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  if char_length(clean_label) > 40 then raise exception 'rotulo_do_lancamento_longo'; end if;
  if p_id is null then
    if p_day is null then raise exception 'informe_a_data'; end if;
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
  p_day := coalesce(p_day, s.day);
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
  -- sem marca = limpar: a célula volta a "sem resposta"
  if p_mark is null then
    delete from public.attendance_adult_forecasts f
    where f.session_id = session.id and f.associate_id = p_associate_id;
    if found then
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'attendance.forecast_cleared', 'attendance_session', session.id::text,
        jsonb_build_object('associate_id', p_associate_id, 'day', session.day));
    end if;
    return;
  end if;
  if p_mark not in ('sim', 'nao') or char_length(clean_note) > 500 then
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

alter table public.attendance_adult_marks add column if not exists note text;

alter table public.attendance_adult_marks drop constraint if exists attendance_adult_marks_note_check;

alter table public.attendance_adult_marks
  add constraint attendance_adult_marks_note_check check (char_length(note) <= 500);

create or replace function public.attendance_adult_note(p_group_id uuid, p_session_id uuid, p_associate_id uuid,
  p_mark text, p_note text) returns void
language plpgsql security definer set search_path to ''
as $$
declare clean_note text := nullif(trim(p_note), '');
begin
  -- a observação acompanha a marca; permissão, célula e marca são conferidas em attendance_adult_set
  if p_mark is null then raise exception 'marca_de_frequencia_invalida'; end if;
  if char_length(clean_note) > 500 then raise exception 'observacao_de_frequencia_longa'; end if;
  perform public.attendance_adult_set(p_group_id,
    jsonb_build_array(jsonb_build_object('session_id', p_session_id, 'associate_id', p_associate_id)), p_mark);
  update public.attendance_adult_marks set note = clean_note, updated_by = auth.uid(), updated_at = now()
  where session_id = p_session_id and associate_id = p_associate_id and note is distinct from clean_note;
  if found then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    select p_group_id, auth.uid(), 'attendance.adult_note', 'attendance', p_group_id::text, jsonb_build_object(
      'mark', p_mark, 'count', 1,
      'sessions', jsonb_build_array(jsonb_build_object('day', s.day, 'label', s.label)),
      'names', jsonb_build_array(a.name))
    from public.attendance_sessions s, public.associates a
    where s.id = p_session_id and a.id = p_associate_id;
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_attendance_adult(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb; v_session uuid; v_day date; v_label text; v_person uuid; v_mark text;
  cells jsonb := '{}'::jsonb; notes jsonb := '[]'::jsonb; chunk jsonb; marks int := 0; created int := 0;
begin
  if not public.can_manage_associates(p_group_id) then raise exception 'sem_permissao_frequencia'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_day := (r->>'date')::date;
      if v_day is null then raise exception 'informe_a_data'; end if;
      v_label := nullif(trim(coalesce(r->>'label', '')), '');
      select s.id into v_session from public.attendance_sessions s
        where s.group_id = p_group_id and s.day = v_day
          and lower(coalesce(s.label, '')) = lower(coalesce(v_label, ''))
        order by s.position limit 1;
      if v_session is null then
        v_session := public.attendance_session_save(p_group_id, null, v_day, v_label);
        created := created + 1;
      end if;
      v_mark := nullif(r->>'mark', '');
      if v_mark is not null then
        if v_mark not in ('sim', 'nao', 'na') then raise exception 'marca_de_frequencia_invalida'; end if;
        v_person := public.import_cited_associate(p_group_id, r);
        cells := jsonb_set(cells, array[v_mark], coalesce(cells->v_mark, '[]'::jsonb)
          || jsonb_build_array(jsonb_build_object('session_id', v_session, 'associate_id', v_person)));
        -- observação vazia não muda a que está no app
        if nullif(trim(r->>'note'), '') is not null then
          if char_length(trim(r->>'note')) > 500 then raise exception 'observacao_de_frequencia_longa'; end if;
          notes := notes || jsonb_build_array(jsonb_build_object('session_id', v_session, 'associate_id', v_person, 'note', trim(r->>'note')));
        end if;
      end if;
    exception when others then
      raise exception '%', public.err('frequencia_adultos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  for v_mark in select jsonb_object_keys(cells) loop
    for chunk in
      select jsonb_agg(value) from (select value, (ordinality - 1) / 5000 as part
        from jsonb_array_elements(cells->v_mark) with ordinality) x group by part
    loop
      marks := marks + public.attendance_adult_set(p_group_id, chunk, v_mark);
    end loop;
  end loop;
  update public.attendance_adult_marks m set note = n.note, updated_by = auth.uid(), updated_at = now()
  from jsonb_to_recordset(notes) as n(session_id uuid, associate_id uuid, note text)
  where m.group_id = p_group_id and m.session_id = n.session_id and m.associate_id = n.associate_id
    and m.note is distinct from n.note;
  return jsonb_build_object('lancamentos', created, 'marcas', marks);
end;
$$;

-- novas colunas no retorno: precisa recriar
drop function if exists public.attendance_adult_areas(uuid);

CREATE OR REPLACE FUNCTION public.attendance_adult_areas(p_group_id uuid) RETURNS TABLE(area_id uuid, name text, short text, "position" integer, color text, associate_id uuid, members_from text, section_id uuid, member_position integer, member_order uuid[])
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  -- Áreas de seção e com membros automáticos vêm numa linha sem pessoa, com a ordem escolhida no Ações: a grade usa as
  -- funções do ano (não só as de hoje). As de lista própria, uma linha por pessoa com a posição dela.
  select a.id, a.name, a.short, a.position, a.color, m.associate_id, null::text, null::uuid, m.position, null::uuid[]
  from public.task_areas a
  join public.task_area_members m on m.area_id = a.id
  where public.can_read_associates(p_group_id) and a.group_id = p_group_id and a.section_id is null and a.members_from is null
  union all
  select a.id, a.name, a.short, a.position, a.color, null::uuid, a.members_from, a.section_id, null::integer, a.member_order
  from public.task_areas a
  where public.can_read_associates(p_group_id) and a.group_id = p_group_id
    and (a.members_from is not null or a.section_id is not null)
  order by 4, 2;
$$;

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
      'position', a.position, 'color', a.color, 'associate_id', m.associate_id, 'members_from', a.members_from,
      'section_id', a.section_id, 'member_position', m.position,
      'member_order', case when m.associate_id is null then to_jsonb(a.member_order) end))
      from public.task_areas a left join public.task_area_members m
        on m.area_id = a.id and a.members_from is null and a.section_id is null, enabled
      where enabled.ok and a.group_id = p_group_id and (a.members_from is not null or a.section_id is not null
        or m.associate_id in (select id from adults))), '[]')
  );
$$;

create or replace trigger attendance_event_sync
after update of starts_on, pending_fields, plan_id on public.task_events
for each row execute function public.attendance_event_sync();

create or replace trigger attendance_session_date_changed
before update of day on public.attendance_sessions
for each row when (old.day is distinct from new.day)
execute function public.attendance_session_date_changed();

create or replace trigger attendance_adult_mark_check_date
before insert or update of mark on public.attendance_adult_marks
for each row execute function public.attendance_adult_mark_check_date();

REVOKE ALL ON FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_registration_until date, p_link text, p_notes text, p_section_ids uuid[]) FROM PUBLIC;

GRANT ALL ON FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_registration_until date, p_link text, p_notes text, p_section_ids uuid[]) TO authenticated;

revoke all on function public.attendance_session_events(uuid, integer),
  public.attendance_session_link(uuid, uuid, uuid), public.attendance_forecast_data(uuid, integer),
  public.attendance_forecast_set(uuid, uuid, uuid, integer, text, text),
  public.attendance_forecast_pending(uuid), public.attendance_event_sync(),
  public.attendance_session_date_changed() from public;

grant execute on function public.attendance_session_events(uuid, integer),
  public.attendance_session_link(uuid, uuid, uuid), public.attendance_forecast_data(uuid, integer),
  public.attendance_forecast_set(uuid, uuid, uuid, integer, text, text),
  public.attendance_forecast_pending(uuid) to authenticated;

revoke all on function public.attendance_adult_mark_check_date() from public;

revoke all on function public.attendance_provisional_sessions(uuid, integer) from public;

grant execute on function public.attendance_provisional_sessions(uuid, integer) to authenticated;

revoke all on function public.attendance_adult_note(uuid, uuid, uuid, text, text) from public;

grant execute on function public.attendance_adult_note(uuid, uuid, uuid, text, text) to authenticated;

revoke all on function public.attendance_adult_areas(uuid) from public;

grant execute on function public.attendance_adult_areas(uuid) to authenticated;

-- ===== Publicação no site =====

CREATE TABLE IF NOT EXISTS public.site_publication (
    group_id uuid NOT NULL,
    finance_until date,
    associates_count boolean DEFAULT false NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT site_publication_pkey PRIMARY KEY (group_id),
    CONSTRAINT site_publication_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE,
    CONSTRAINT site_publication_month_end CHECK (extract(day from finance_until + 1) = 1)
);

ALTER TABLE public.site_publication ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "module readers read site publication" ON public.site_publication;

CREATE POLICY "module readers read site publication" ON public.site_publication FOR SELECT TO authenticated
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[]))
    OR (group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));

REVOKE ALL ON TABLE public.site_publication FROM authenticated;

GRANT SELECT ON TABLE public.site_publication TO authenticated;

-- Último mês das contas no site (nulo = nada publicado).
CREATE OR REPLACE FUNCTION public.finance_publication_set(p_group_id uuid, p_until date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old date;
begin
  if not public.can_admin_finance(p_group_id) then raise exception 'so_o_administrador_do_financeiro_publica_as_contas'; end if;
  -- só mês encerrado: o mês corrente ainda recebe lançamentos
  if p_until is not null and (extract(day from p_until + 1) <> 1
      or p_until >= date_trunc('month', now() at time zone 'America/Sao_Paulo')::date) then
    raise exception 'publique_ate_um_mes_encerrado';
  end if;
  select finance_until into old from public.site_publication where group_id = p_group_id for update;
  if old is not distinct from p_until then return; end if;
  insert into public.site_publication(group_id, finance_until) values (p_group_id, p_until)
  on conflict (group_id) do update set finance_until = excluded.finance_until, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'finance_publication.set', 'group', p_group_id::text,
    jsonb_build_object('before', jsonb_build_object('finance_until', old),
                       'after', jsonb_build_object('finance_until', p_until)));
end;
$$;

-- Contagem de associados no site, ligada ou desligada.
CREATE OR REPLACE FUNCTION public.associates_publication_set(p_group_id uuid, p_enabled boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old boolean;
begin
  if not coalesce(public.associates_role_of(p_group_id) >= 'admin', false) then
    raise exception 'so_o_administrador_do_associados_publica_a_contagem';
  end if;
  select associates_count into old from public.site_publication where group_id = p_group_id for update;
  if coalesce(old, false) = coalesce(p_enabled, false) then return; end if;
  insert into public.site_publication(group_id, associates_count) values (p_group_id, p_enabled)
  on conflict (group_id) do update set associates_count = excluded.associates_count, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associates_publication.set', 'group', p_group_id::text,
    jsonb_build_object('before', jsonb_build_object('associates_count', coalesce(old, false)),
                       'after', jsonb_build_object('associates_count', p_enabled)));
end;
$$;

-- Leitura pública (API /publico/* do Gestão): as duas únicas funções do papel `anon`. Só somas, só o que foi publicado.
CREATE OR REPLACE FUNCTION public.public_finance(p_group_name text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with site as (
    select p.group_id, p.finance_until
    from public.site_publication p join public.groups g on g.id = p.group_id
    where g.name = p_group_name and p.finance_until is not null
    order by g.created_at limit 1
  ), sums as (
    select extract(year from e.entry_date)::int as year, s.category_id,
      extract(month from e.entry_date)::int as month, sum(s.amount_cents)::bigint as amount_cents
    from site
    join public.ledger_entries e on e.group_id = site.group_id and e.entry_date <= site.finance_until
    join public.entry_splits s on s.entry_id = e.id
    group by 1, 2, 3
  )
  select jsonb_build_object(
    'until', site.finance_until,
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'active', c.active,
      'code', c.code, 'kind', c.kind, 'parent_id', c.parent_id)) from public.categories c where c.group_id = site.group_id), '[]'),
    'sums', coalesce((select jsonb_agg(to_jsonb(sums)) from sums), '[]'))
  from site;
$$;

CREATE OR REPLACE FUNCTION public.public_associates(p_group_name text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with site as (
    select p.group_id
    from public.site_publication p join public.groups g on g.id = p.group_id
    where g.name = p_group_name and p.associates_count
    order by g.created_at limit 1
  )
  select jsonb_build_object(
    'youth', count(a.id) filter (where a.branch <> 'adulto'),
    'adults', count(a.id) filter (where a.branch = 'adulto'))
  from site left join public.associates a on a.group_id = site.group_id and a.active and a.deletion_due_on is null
  group by site.group_id;
$$;

GRANT USAGE ON SCHEMA public TO anon;

CREATE OR REPLACE FUNCTION public.audit_module(p_action text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select case
    when p_action like 'inventory.%' then 'inventario'
    when p_action like 'task%' then 'acoes'
    when split_part(p_action, '.', 1) in ('ledger_entry', 'account', 'category', 'debt', 'debt_account', 'fee', 'payment_method',
      'reconciliation', 'statement', 'statement_line', 'import_profile', 'donation_signature', 'donation_receipt', 'registration',
      'finance_publication') then 'financeiro'
    when split_part(p_action, '.', 1) in ('associate', 'associates', 'relative', 'control_status', 'control_item', 'control_items', 'section',
      'patrol', 'attendance', 'enrollment', 'associates_publication') then 'associados'
    else 'geral'
  end;
$$;

-- o papel de login do app passa a poder trocar para `anon` (bancos novos: scripts/db.mjs)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'geas_app') then grant anon to geas_app; end if;
end $$;

REVOKE ALL ON FUNCTION public.finance_publication_set(p_group_id uuid, p_until date) FROM PUBLIC;

GRANT ALL ON FUNCTION public.finance_publication_set(p_group_id uuid, p_until date) TO authenticated;

REVOKE ALL ON FUNCTION public.associates_publication_set(p_group_id uuid, p_enabled boolean) FROM PUBLIC;

GRANT ALL ON FUNCTION public.associates_publication_set(p_group_id uuid, p_enabled boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.public_finance(p_group_name text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.public_finance(p_group_name text) TO anon;

REVOKE ALL ON FUNCTION public.public_associates(p_group_name text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.public_associates(p_group_name text) TO anon;

-- `anon` só alcança as duas funções acima: estas ainda herdavam o EXECUTE de PUBLIC.
REVOKE ALL ON FUNCTION public.is_group_member(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.is_group_member(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.control_item_create(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, public.control_value_kind, boolean, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.control_item_create(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, public.control_value_kind, boolean, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.control_item_update(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, boolean, public.control_value_kind, boolean, text, text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.control_item_update(uuid, text, public.control_item_kind, public.directorate, jsonb, integer, boolean, boolean, public.control_value_kind, boolean, text, text) TO authenticated;

commit;
