-- Mudança única do deploy de 2026-12-23. Leva o banco da versão anterior (mudanças até 2026-12-20-3) à atual, nesta ordem:
--   1. previsão de presença fora do Ações, frequência ligada a eventos e publicação no site (API /publico/*);
--   2. plano de formação de adultos no Associados;
--   3. tom areia na paleta das Ações e das divisões do Inventário.
-- ATENÇÃO: apaga a tabela task_attendance, COM as respostas da previsão de presença antiga.
-- Aplicar logo depois do deploy do app: o app antigo ainda usa essa tabela. Tudo numa transação só: um erro não deixa
-- nada pela metade. Não é para repetir: num banco já atualizado, a conferência abaixo recusa sem alterar nada.
begin;
-- as funções citam umas às outras: o corpo só é conferido no uso
set local check_function_bodies = off;

do $$
begin
  if to_regclass('public.training_profiles') is not null or to_regclass('public.attendance_adult_forecasts') is not null then
    raise exception 'Mudança já aplicada neste banco: nada foi alterado.';
  end if;
  if to_regclass('public.task_attendance') is null
    or not exists (select 1 from information_schema.columns where table_schema = 'public'
      and table_name = 'task_plan_months' and column_name = 'super_saturday')
    or exists (select 1 from information_schema.columns where table_schema = 'public'
      and table_name = 'task_events' and column_name = 'highlight') then
    raise exception 'Faltam mudanças anteriores (até 2026-12-20-3-supersabado-pela-data.sql): nada foi alterado.';
  end if;
end $$;

-- ===== previsao presenca e publicacao no site =====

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

-- ===== plano de formacao =====
-- Plano de formação de adultos (Doc 19) no Associados: tabelas e funções training_*.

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
      'patrol', 'attendance', 'enrollment', 'associates_publication', 'training') then 'associados'
    else 'geral'
  end;
$$;

--
-- Plano de formação de adultos (Doc 19): APF, situação formativa e necessidades de cada adulto (retrato atual), cursos
-- (eventos de Ações com uma linha em training_courses), a participação de cada pessoa e as ações individuais do ano.
-- Níveis (smallint): escotista e dirigente 1 = Preliminar, 2 = Intermediário, 3 = Avançado; formador 1 e 2 = CNGA-1 e 2;
-- programa 1 e 2 = CNGPE-1 e 2. 0 = nenhum.
--

CREATE TABLE IF NOT EXISTS public.training_profiles (
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    advisor_id uuid,
    notes text,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_profiles_pkey PRIMARY KEY (associate_id),
    CONSTRAINT training_profiles_advisor CHECK ((advisor_id <> associate_id)),
    CONSTRAINT training_profiles_notes CHECK ((char_length(notes) <= 500)),
    CONSTRAINT training_profiles_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_profiles_advisor_id_fkey FOREIGN KEY (advisor_id) REFERENCES public.associates(id) ON DELETE SET NULL,
    CONSTRAINT training_profiles_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_profiles_advisor_idx ON public.training_profiles USING btree (advisor_id);

CREATE TABLE IF NOT EXISTS public.training_lines (
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    line text NOT NULL,
    branch public.scout_branch,
    completed smallint DEFAULT 0 NOT NULL,
    course smallint DEFAULT 0 NOT NULL,
    "position" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT training_lines_key UNIQUE NULLS NOT DISTINCT (associate_id, line, branch),
    CONSTRAINT training_lines_line CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text]))),
    CONSTRAINT training_lines_branch CHECK ((((line = 'escotista'::text) = (branch IS NOT NULL)) AND ((branch IS NULL) OR (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_lines_levels CHECK (((completed >= 0) AND (course >= 0) AND (GREATEST(completed, course) <= CASE WHEN (line = ANY (ARRAY['formador'::text, 'programa'::text])) THEN 2 ELSE 3 END) AND ((course = 0) OR (course > completed)))),
    CONSTRAINT training_lines_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_lines_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.training_needs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    line text,
    branch public.scout_branch,
    level smallint,
    title text,
    done boolean DEFAULT false NOT NULL,
    done_on date,
    "position" smallint DEFAULT 0 NOT NULL,
    CONSTRAINT training_needs_pkey PRIMARY KEY (id),
    CONSTRAINT training_needs_what CHECK ((((title IS NOT NULL) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL)) OR ((title IS NULL) AND (level IS NOT NULL) AND (line IS NOT NULL)))),
    CONSTRAINT training_needs_line CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text]))),
    CONSTRAINT training_needs_branch CHECK (((branch IS NULL) OR ((line = 'escotista'::text) AND (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_needs_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = ANY (ARRAY['formador'::text, 'programa'::text])) THEN 2 ELSE 3 END))),
    CONSTRAINT training_needs_title CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80))),
    CONSTRAINT training_needs_done CHECK ((done OR (done_on IS NULL))),
    CONSTRAINT training_needs_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_needs_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_needs_associate_idx ON public.training_needs USING btree (associate_id);

CREATE TABLE IF NOT EXISTS public.training_courses (
    event_id uuid NOT NULL,
    group_id uuid NOT NULL,
    category text NOT NULL,
    line text,
    branch public.scout_branch,
    price_cents integer,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_courses_pkey PRIMARY KEY (event_id),
    CONSTRAINT training_courses_category CHECK ((category = ANY (ARRAY['preliminar'::text, 'intermediario'::text, 'avancado'::text, 'cnga1'::text, 'cnga2'::text, 'cngpe1'::text, 'cngpe2'::text, 'encontro'::text, 'tecnico'::text, 'ead'::text]))),
    CONSTRAINT training_courses_line CHECK (((line IS NULL) OR ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text])) AND (category = ANY (ARRAY['preliminar'::text, 'intermediario'::text, 'avancado'::text]))))),
    CONSTRAINT training_courses_branch CHECK (((branch IS NULL) OR ((line = 'escotista'::text) AND (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_courses_price CHECK (((price_cents >= 0) AND (price_cents <= 100000000))),
    CONSTRAINT training_courses_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.task_events(id) ON DELETE CASCADE,
    CONSTRAINT training_courses_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);

-- Sem vínculo com task_people: task_save apaga e regrava aquela lista a cada edição do evento.
CREATE TABLE IF NOT EXISTS public.training_participations (
    event_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    group_id uuid NOT NULL,
    status text DEFAULT 'previsto'::text NOT NULL,
    reason text,
    funded boolean DEFAULT false NOT NULL,
    updated_by uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_participations_pkey PRIMARY KEY (event_id, associate_id),
    CONSTRAINT training_participations_status CHECK ((status = ANY (ARRAY['previsto'::text, 'inscrito'::text, 'realizado'::text, 'nao_realizado'::text]))),
    CONSTRAINT training_participations_reason CHECK (((status = 'nao_realizado'::text) = (reason IS NOT NULL)) AND (char_length(reason) <= 300)),
    CONSTRAINT training_participations_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.training_courses(event_id) ON DELETE CASCADE,
    CONSTRAINT training_participations_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_participations_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_participations_associate_idx ON public.training_participations USING btree (associate_id);

CREATE TABLE IF NOT EXISTS public.training_actions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    group_id uuid NOT NULL,
    associate_id uuid NOT NULL,
    kind text NOT NULL,
    title text NOT NULL,
    line text,
    branch public.scout_branch,
    level smallint,
    year smallint NOT NULL,
    month smallint,
    status text DEFAULT 'previsto'::text NOT NULL,
    reason text,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT training_actions_pkey PRIMARY KEY (id),
    CONSTRAINT training_actions_kind CHECK ((kind = ANY (ARRAY['concluir'::text, 'curso'::text, 'averiguar'::text, 'outra'::text]))),
    CONSTRAINT training_actions_title CHECK (((char_length(title) >= 2) AND (char_length(title) <= 200))),
    CONSTRAINT training_actions_target CHECK ((((kind = 'concluir'::text) AND (level IS NOT NULL) AND (line IS NOT NULL)) OR ((kind <> 'concluir'::text) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL)))),
    CONSTRAINT training_actions_line CHECK ((line = ANY (ARRAY['escotista'::text, 'dirigente'::text, 'formador'::text, 'programa'::text]))),
    CONSTRAINT training_actions_branch CHECK (((branch IS NULL) OR ((line = 'escotista'::text) AND (branch::text <> 'adulto'::text)))),
    CONSTRAINT training_actions_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = ANY (ARRAY['formador'::text, 'programa'::text])) THEN 2 ELSE 3 END))),
    CONSTRAINT training_actions_when CHECK (((year >= 2000) AND (year <= 2100) AND ((month IS NULL) OR ((month >= 1) AND (month <= 12))))),
    CONSTRAINT training_actions_status CHECK ((status = ANY (ARRAY['previsto'::text, 'realizado'::text, 'nao_realizado'::text]))),
    CONSTRAINT training_actions_reason CHECK (((status = 'nao_realizado'::text) = (reason IS NOT NULL)) AND (char_length(reason) <= 300)),
    CONSTRAINT training_actions_associate_id_fkey FOREIGN KEY (associate_id) REFERENCES public.associates(id) ON DELETE CASCADE,
    CONSTRAINT training_actions_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS training_actions_group_year_idx ON public.training_actions USING btree (group_id, year);
CREATE INDEX IF NOT EXISTS training_actions_associate_idx ON public.training_actions USING btree (associate_id);

ALTER TABLE public.training_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_needs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_participations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.training_actions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "associates readers read training profiles" ON public.training_profiles;
CREATE POLICY "associates readers read training profiles" ON public.training_profiles FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training lines" ON public.training_lines;
CREATE POLICY "associates readers read training lines" ON public.training_lines FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training needs" ON public.training_needs;
CREATE POLICY "associates readers read training needs" ON public.training_needs FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training participations" ON public.training_participations;
CREATE POLICY "associates readers read training participations" ON public.training_participations FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
DROP POLICY IF EXISTS "associates readers read training actions" ON public.training_actions;
CREATE POLICY "associates readers read training actions" ON public.training_actions FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) AND (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[])))));
-- O diálogo do evento (Ações) também lê o tipo de curso.
DROP POLICY IF EXISTS "associates and tasks readers read training courses" ON public.training_courses;
CREATE POLICY "associates and tasks readers read training courses" ON public.training_courses FOR SELECT
  USING (((group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])) OR (group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[]))));
GRANT SELECT ON TABLE public.training_profiles, public.training_lines, public.training_needs, public.training_courses,
  public.training_participations, public.training_actions TO authenticated;

--
-- Name: training_audit; Type: FUNCTION; Schema: public; Owner: -
-- Uso interno das funções training_* (sem acesso pelo app).
--

CREATE OR REPLACE FUNCTION public.training_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), p_action, p_type, p_id::text, p_details);
$$;
REVOKE ALL ON FUNCTION public.training_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb) FROM PUBLIC;

-- Adulto do grupo que o Editor do Associados pode alterar no plano (com trava).
CREATE OR REPLACE FUNCTION public.training_adult_for_edit(p_associate_id uuid) RETURNS public.associates
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype;
begin
  select * into a from public.associates where id = p_associate_id for update;
  if a.id is null or not public.can_manage_associates(a.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if a.branch <> 'adulto' or a.deletion_due_on is not null then raise exception 'formacao_so_de_adultos'; end if;
  return a;
end;
$$;
REVOKE ALL ON FUNCTION public.training_adult_for_edit(p_associate_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_adult_snapshot(p_associate_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object(
    'advisor', (select x.name from public.training_profiles p join public.associates x on x.id = p.advisor_id where p.associate_id = p_associate_id),
    'notes', (select p.notes from public.training_profiles p where p.associate_id = p_associate_id),
    'training_lines', coalesce((select jsonb_agg(concat_ws(' ', l.line, l.branch, 'nível ' || l.completed, case when l.course > 0 then 'curso ' || l.course end)
      order by l.position) from public.training_lines l where l.associate_id = p_associate_id), '[]'::jsonb),
    'training_needs', coalesce((select jsonb_agg(concat_ws(' ', coalesce(n.title, concat_ws(' ', n.line, n.branch, 'nível ' || n.level)), case when n.done then '(realizado)' end)
      order by n.position) from public.training_needs n where n.associate_id = p_associate_id), '[]'::jsonb));
$$;
REVOKE ALL ON FUNCTION public.training_adult_snapshot(p_associate_id uuid) FROM PUBLIC;

--
-- Name: training_adult_save; Type: FUNCTION; Schema: public; Owner: -
-- Grava de uma vez APF, observação, situação por linha/ramo e necessidades (as listas substituem as anteriores).
--

CREATE OR REPLACE FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before jsonb; after jsonb;
begin
  a := public.training_adult_for_edit(p_associate_id);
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
    delete from public.training_needs where associate_id = a.id;
    insert into public.training_needs(associate_id, group_id, line, branch, level, title, done, done_on, position)
    select a.id, a.group_id, nullif(v->>'line', ''), nullif(v->>'branch', '')::public.scout_branch, (v->>'level')::smallint,
      nullif(trim(coalesce(v->>'title', '')), ''), coalesce((v->>'done')::boolean, false), nullif(v->>'done_on', '')::date, (o - 1)::smallint
    from jsonb_array_elements(coalesce(p_needs, '[]'::jsonb)) with ordinality x(v, o);
  exception
    when unique_violation then raise exception 'linha_de_formacao_repetida';
    when check_violation or invalid_text_representation or not_null_violation then raise exception 'situacao_formativa_invalida';
  end;
  after := public.training_adult_snapshot(a.id);
  if before is distinct from after then
    perform public.training_audit(a.group_id, 'training.adult_saved', 'associate', a.id, jsonb_build_object('before', before, 'after', after));
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_adult_save(p_associate_id uuid, p_advisor_id uuid, p_notes text, p_lines jsonb, p_needs jsonb) TO authenticated;

-- Tira do plano o que foi registrado do adulto (APF, situação e necessidades); cursos e ações ficam.
CREATE OR REPLACE FUNCTION public.training_adult_remove(p_associate_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; before jsonb;
begin
  a := public.training_adult_for_edit(p_associate_id);
  before := public.training_adult_snapshot(a.id);
  delete from public.training_lines where associate_id = a.id;
  delete from public.training_needs where associate_id = a.id;
  delete from public.training_profiles where associate_id = a.id;
  if found then
    perform public.training_audit(a.group_id, 'training.adult_removed', 'associate', a.id, jsonb_build_object('before', before));
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.training_adult_remove(p_associate_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_adult_remove(p_associate_id uuid) TO authenticated;

-- Um curso com participação realizada não deixa de ser curso nem sai com o evento (o grupo inteiro pode ser apagado).
CREATE OR REPLACE FUNCTION public.training_courses_guard() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if exists (select 1 from public.groups where id = old.group_id)
     and exists (select 1 from public.training_participations where event_id = old.event_id and status = 'realizado') then
    raise exception 'curso_com_participacao_realizada';
  end if;
  return old;
end;
$$;
REVOKE ALL ON FUNCTION public.training_courses_guard() FROM PUBLIC;
CREATE OR REPLACE TRIGGER training_courses_guard BEFORE DELETE ON public.training_courses FOR EACH ROW EXECUTE FUNCTION public.training_courses_guard();

--
-- Name: training_course_set; Type: FUNCTION; Schema: public; Owner: -
-- Quem edita o evento (Ações) diz que ele é um curso e de quê; sem categoria, deixa de ser.
--

CREATE OR REPLACE FUNCTION public.training_course_set(p_event_id uuid, p_category text, p_line text, p_branch text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype; old public.training_courses%rowtype; cat text := nullif(p_category, ''); before jsonb; after jsonb;
begin
  e := public.task_event_for_edit(p_event_id);
  select * into old from public.training_courses where event_id = e.id for update;
  if cat is null then
    if old.event_id is null then return; end if;
    delete from public.training_courses where event_id = e.id;
  else
    if old.event_id is not null and old.category = cat and old.line is not distinct from nullif(p_line, '')
       and old.branch::text is not distinct from nullif(p_branch, '') then
      return;
    end if;
    begin
      insert into public.training_courses(event_id, group_id, category, line, branch, updated_by)
      values (e.id, e.group_id, cat, nullif(p_line, ''), nullif(p_branch, '')::public.scout_branch, auth.uid())
      on conflict (event_id) do update
        set category = excluded.category, line = excluded.line, branch = excluded.branch, updated_by = excluded.updated_by, updated_at = now();
    exception when check_violation or invalid_text_representation then raise exception 'curso_de_formacao_invalido';
    end;
    after := jsonb_build_object('training_category', cat, 'training_line', nullif(p_line, ''), 'branch', nullif(p_branch, ''));
  end if;
  if old.event_id is not null then
    before := jsonb_build_object('training_category', old.category, 'training_line', old.line, 'branch', old.branch);
  end if;
  perform public.training_audit(e.group_id, 'training.course_set', 'task_event', e.id,
    jsonb_build_object('name', e.title, 'before', before, 'after', after));
end;
$$;
REVOKE ALL ON FUNCTION public.training_course_set(p_event_id uuid, p_category text, p_line text, p_branch text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_course_set(p_event_id uuid, p_category text, p_line text, p_branch text) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_course_price_set(p_event_id uuid, p_price_cents integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.training_courses%rowtype;
begin
  select * into c from public.training_courses where event_id = p_event_id for update;
  if c.event_id is null or not public.can_manage_associates(c.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if p_price_cents < 0 or p_price_cents > 100000000 then raise exception 'curso_de_formacao_invalido'; end if;
  if c.price_cents is not distinct from p_price_cents then return; end if;
  update public.training_courses set price_cents = p_price_cents, updated_by = auth.uid(), updated_at = now() where event_id = c.event_id;
  perform public.training_audit(c.group_id, 'training.price_set', 'task_event', c.event_id, jsonb_build_object(
    'name', (select title from public.task_events where id = c.event_id),
    'before', jsonb_build_object('price_cents', c.price_cents), 'after', jsonb_build_object('price_cents', p_price_cents)));
end;
$$;
REVOKE ALL ON FUNCTION public.training_course_price_set(p_event_id uuid, p_price_cents integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_course_price_set(p_event_id uuid, p_price_cents integer) TO authenticated;

--
-- Name: training_participation_set; Type: FUNCTION; Schema: public; Owner: -
-- Situação e custeio de uma pessoa no curso. Só de quem está na lista do evento, ou de quem já tinha registro.
--

CREATE OR REPLACE FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare c public.training_courses%rowtype; old public.training_participations%rowtype; why text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into c from public.training_courses where event_id = p_event_id;
  if c.event_id is null or not public.can_manage_associates(c.group_id) then raise exception 'sem_permissao_formacao'; end if;
  if p_status is null or p_status <> all (array['previsto', 'inscrito', 'realizado', 'nao_realizado']) then
    raise exception 'situacao_de_curso_invalida';
  end if;
  if p_status <> 'nao_realizado' then why := null;
  elsif why is null or char_length(why) > 300 then raise exception 'informe_por_que_nao_realizou';
  end if;
  select * into old from public.training_participations where event_id = c.event_id and associate_id = p_associate_id for update;
  if old.event_id is null and not exists (
    select 1 from public.task_people p join public.tasks t on t.id = p.task_id
    join public.associates a on a.id = p.associate_id and a.deletion_due_on is null
    where t.event_id = c.event_id and t.kind = 'evento' and p.associate_id = p_associate_id
  ) then
    raise exception 'pessoa_fora_do_curso';
  end if;
  if coalesce(old.status, 'previsto') = p_status and old.reason is not distinct from why and coalesce(old.funded, false) = coalesce(p_funded, false) then
    return;
  end if;
  insert into public.training_participations(event_id, associate_id, group_id, status, reason, funded, updated_by)
  values (c.event_id, p_associate_id, c.group_id, p_status, why, coalesce(p_funded, false), auth.uid())
  on conflict (event_id, associate_id) do update
    set status = excluded.status, reason = excluded.reason, funded = excluded.funded, updated_by = excluded.updated_by, updated_at = now();
  perform public.training_audit(c.group_id, 'training.participation_set', 'associate', p_associate_id, jsonb_build_object(
    'course', (select title from public.task_events where id = c.event_id),
    'before', jsonb_build_object('training_status', coalesce(old.status, 'previsto'), 'reason', old.reason, 'funded', coalesce(old.funded, false)),
    'after', jsonb_build_object('training_status', p_status, 'reason', why, 'funded', coalesce(p_funded, false))));
end;
$$;
REVOKE ALL ON FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_action_snapshot(p_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select jsonb_build_object('title', x.title, 'year', x.year, 'month', x.month, 'training_status', x.status, 'reason', x.reason)
  from public.training_actions x where x.id = p_id;
$$;
REVOKE ALL ON FUNCTION public.training_action_snapshot(p_id uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.training_action_save(p_id uuid, p_associate_id uuid, p_kind text, p_title text, p_line text, p_branch text, p_level integer, p_year integer, p_month integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates%rowtype; saved uuid := p_id; before jsonb;
begin
  a := public.training_adult_for_edit(p_associate_id);
  begin
    if p_id is null then
      insert into public.training_actions(group_id, associate_id, kind, title, line, branch, level, year, month, updated_by)
      values (a.group_id, a.id, p_kind, trim(p_title), nullif(p_line, ''), nullif(p_branch, '')::public.scout_branch, p_level, p_year, p_month, auth.uid())
      returning id into saved;
    else
      if not exists (select 1 from public.training_actions where id = p_id and associate_id = a.id) then
        raise exception 'acao_de_formacao_nao_encontrada';
      end if;
      before := public.training_action_snapshot(p_id);
      update public.training_actions set kind = p_kind, title = trim(p_title), line = nullif(p_line, ''),
        branch = nullif(p_branch, '')::public.scout_branch, level = p_level, year = p_year, month = p_month,
        updated_by = auth.uid(), updated_at = now()
      where id = p_id;
    end if;
  exception when check_violation or invalid_text_representation or not_null_violation then raise exception 'acao_de_formacao_invalida';
  end;
  perform public.training_audit(a.group_id, 'training.action_saved', 'associate', a.id,
    jsonb_build_object('before', before, 'after', public.training_action_snapshot(saved)));
  return saved;
end;
$$;
REVOKE ALL ON FUNCTION public.training_action_save(p_id uuid, p_associate_id uuid, p_kind text, p_title text, p_line text, p_branch text, p_level integer, p_year integer, p_month integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_action_save(p_id uuid, p_associate_id uuid, p_kind text, p_title text, p_line text, p_branch text, p_level integer, p_year integer, p_month integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_action_status_set(p_id uuid, p_status text, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare x public.training_actions%rowtype; before jsonb; why text := nullif(trim(coalesce(p_reason, '')), '');
begin
  select * into x from public.training_actions where id = p_id for update;
  if x.id is null or not public.can_manage_associates(x.group_id) then raise exception 'acao_de_formacao_nao_encontrada'; end if;
  if p_status is null or p_status <> all (array['previsto', 'realizado', 'nao_realizado']) then raise exception 'situacao_de_curso_invalida'; end if;
  if p_status <> 'nao_realizado' then why := null;
  elsif why is null or char_length(why) > 300 then raise exception 'informe_por_que_nao_realizou';
  end if;
  if x.status = p_status and x.reason is not distinct from why then return; end if;
  before := public.training_action_snapshot(x.id);
  update public.training_actions set status = p_status, reason = why, updated_by = auth.uid(), updated_at = now() where id = x.id;
  perform public.training_audit(x.group_id, 'training.action_status', 'associate', x.associate_id,
    jsonb_build_object('before', before, 'after', public.training_action_snapshot(x.id)));
end;
$$;
REVOKE ALL ON FUNCTION public.training_action_status_set(p_id uuid, p_status text, p_reason text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_action_status_set(p_id uuid, p_status text, p_reason text) TO authenticated;

CREATE OR REPLACE FUNCTION public.training_action_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare x public.training_actions%rowtype; before jsonb;
begin
  select * into x from public.training_actions where id = p_id for update;
  if x.id is null or not public.can_manage_associates(x.group_id) then raise exception 'acao_de_formacao_nao_encontrada'; end if;
  before := public.training_action_snapshot(x.id);
  delete from public.training_actions where id = x.id;
  perform public.training_audit(x.group_id, 'training.action_deleted', 'associate', x.associate_id, jsonb_build_object('before', before));
end;
$$;
REVOKE ALL ON FUNCTION public.training_action_delete(p_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_action_delete(p_id uuid) TO authenticated;

--
-- Name: training_year; Type: FUNCTION; Schema: public; Owner: -
-- Cursos do ano com as pessoas, para quem lê o Associados mesmo sem acesso às Ações. A pessoa vem da lista do evento
-- (sem registro = previsto) ou, se saiu dela, do registro que deixou de ser só previsto.
--

CREATE OR REPLACE FUNCTION public.training_year(p_group_id uuid, p_year integer) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', e.id, 'title', e.title, 'starts_on', e.starts_on, 'ends_on', e.ends_on, 'location', e.location,
    'registration_until', e.registration_until, 'date_pending', 'data' = any(e.pending_fields), 'outcome', e.outcome,
    'alternatives', coalesce((select jsonb_agg(jsonb_build_object('starts_on', x.starts_on, 'ends_on', x.ends_on) order by x.starts_on)
      from public.task_event_alternatives x where x.event_id = e.id), '[]'::jsonb),
    'category', c.category, 'line', c.line, 'branch', c.branch, 'price_cents', c.price_cents,
    'people', coalesce((select jsonb_agg(jsonb_build_object('associate_id', a.id, 'name', a.name, 'nickname', nullif(a.nickname, ''),
        'status', coalesce(k.status, 'previsto'), 'reason', k.reason, 'funded', coalesce(k.funded, false), 'listed', l.associate_id is not null) order by a.name)
      from public.associates a
      left join (select distinct p.associate_id from public.task_people p join public.tasks t on t.id = p.task_id
        where t.event_id = e.id and t.kind = 'evento') l on l.associate_id = a.id
      left join public.training_participations k on k.event_id = e.id and k.associate_id = a.id
      where a.group_id = e.group_id and a.deletion_due_on is null
        and (l.associate_id is not null or k.status in ('realizado', 'nao_realizado'))), '[]'::jsonb)
  ) order by e.starts_on, e.title), '[]'::jsonb)
  from public.training_courses c join public.task_events e on e.id = c.event_id
  where c.group_id = p_group_id and extract(year from e.starts_on) = p_year
    and (select public.can_read_associates(p_group_id));
$$;
REVOKE ALL ON FUNCTION public.training_year(p_group_id uuid, p_year integer) FROM PUBLIC;
GRANT ALL ON FUNCTION public.training_year(p_group_id uuid, p_year integer) TO authenticated;

-- ===== ecf formador =====
-- Formador de adultos: o ECF (Encontro de Capacitação de Formadores) entra antes dos CNGA. Na linha formador, os níveis
-- passam a ser 1 = ECF, 2 = CNGA-1, 3 = CNGA-2; o que já estava gravado sobe um nível, uma vez só (enquanto a restrição
-- ainda é a antiga). Novo tipo de curso `ecf`.

do $$
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.training_lines'::regclass
      and conname = 'training_lines_levels' and pg_get_constraintdef(oid) like '%formador%') then
    alter table public.training_lines drop constraint training_lines_levels;
    alter table public.training_needs drop constraint training_needs_level;
    alter table public.training_actions drop constraint training_actions_level;
    update public.training_lines set completed = case when completed > 0 then completed + 1 else 0 end,
      course = case when course > 0 then course + 1 else 0 end
    where line = 'formador';
    update public.training_needs set level = level + 1 where line = 'formador';
    update public.training_actions set level = level + 1 where line = 'formador';
  end if;
end;
$$;

alter table public.training_lines drop constraint if exists training_lines_levels;
alter table public.training_lines add CONSTRAINT training_lines_levels CHECK (((completed >= 0) AND (course >= 0) AND (GREATEST(completed, course) <= CASE WHEN (line = 'programa'::text) THEN 2 ELSE 3 END) AND ((course = 0) OR (course > completed))));
alter table public.training_needs drop constraint if exists training_needs_level;
alter table public.training_needs add CONSTRAINT training_needs_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = 'programa'::text) THEN 2 ELSE 3 END)));
alter table public.training_courses drop constraint if exists training_courses_category;
alter table public.training_courses add CONSTRAINT training_courses_category CHECK ((category = ANY (ARRAY['preliminar'::text, 'intermediario'::text, 'avancado'::text, 'ecf'::text, 'cnga1'::text, 'cnga2'::text, 'cngpe1'::text, 'cngpe2'::text, 'encontro'::text, 'tecnico'::text, 'ead'::text])));
alter table public.training_actions drop constraint if exists training_actions_level;
alter table public.training_actions add CONSTRAINT training_actions_level CHECK (((level >= 1) AND (level <= CASE WHEN (line = 'programa'::text) THEN 2 ELSE 3 END)));

-- ===== preliminar sem linha =====
-- O Preliminar não se divide por linha/ramo: a necessidade e a ação de concluí-lo ficam sem linha e sem ramo.

alter table public.training_needs drop constraint if exists training_needs_what;
alter table public.training_actions drop constraint if exists training_actions_target;

-- Quem tinha o Preliminar em mais de uma linha fica com um só: o que ainda está em aberto, senão o primeiro.
delete from public.training_needs n using (
  select id, row_number() over (partition by associate_id order by done, position) as n
  from public.training_needs where level = 1 and (line is null or line in ('escotista', 'dirigente'))
) r where r.id = n.id and r.n > 1;
update public.training_needs set line = null, branch = null where level = 1 and line in ('escotista', 'dirigente');
update public.training_actions set line = null, branch = null where level = 1 and line in ('escotista', 'dirigente');
update public.training_courses set line = null, branch = null where category = 'preliminar' and line is not null;

alter table public.training_needs add CONSTRAINT training_needs_what CHECK ((((title IS NOT NULL) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL)) OR ((title IS NULL) AND (level IS NOT NULL) AND (((line IS NULL) AND (branch IS NULL) AND (level = 1)) OR ((line IS NOT NULL) AND ((level > 1) OR (line = ANY (ARRAY['formador'::text, 'programa'::text]))))))));
alter table public.training_actions add CONSTRAINT training_actions_target CHECK ((((kind = 'concluir'::text) AND (level IS NOT NULL) AND (((line IS NULL) AND (branch IS NULL) AND (level = 1)) OR ((line IS NOT NULL) AND ((level > 1) OR (line = ANY (ARRAY['formador'::text, 'programa'::text])))))) OR ((kind <> 'concluir'::text) AND (level IS NULL) AND (line IS NULL) AND (branch IS NULL))));

-- ===== orgao de cursos =====
-- O órgão diz que o evento é um curso de formação (task_organizers.courses): sai o tipo de curso escolhido no evento, e
-- training_courses fica só com o valor.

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

-- ===== previsao por necessidade =====
-- Previsão da formação a partir da necessidade: ela guarda o mês e os cursos (eventos das Ações) que a atendem. Vários =
-- escolher; um = o curso; nenhum = a conclusão do nível. As ações individuais (`training_actions`) viram necessidades:
-- a conclusão de um nível, a do nível (com o mês); as outras, em texto. As não realizadas ficam só no histórico.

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

-- ===== nome curto do curso =====
-- Cursos da formação com o nome curto do evento (`short`), para os campos estreitos.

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

-- ===== cor areia =====
-- Paleta de escolha com areia: eventos e áreas das Ações, linha Grupo e divisões do Inventário.

alter table public.task_events drop constraint if exists task_events_color;
alter table public.task_events add constraint task_events_color
  check (color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
alter table public.task_areas drop constraint if exists task_areas_color;
alter table public.task_areas add constraint task_areas_color
  check (color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
alter table public.task_display_settings drop constraint if exists task_display_settings_group_row_color_check;
alter table public.task_display_settings add constraint task_display_settings_group_row_color_check
  check (group_row_color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
alter table public.inventory_locations drop constraint if exists inventory_locations_color_check;
alter table public.inventory_locations add constraint inventory_locations_color_check
  check (color = any (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));

CREATE OR REPLACE FUNCTION public.inventory_set_location_color(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare loc public.inventory_locations; clean text := nullif(trim(coalesce(p_color, '')), '');
begin
  select * into loc from public.inventory_locations where id = p_id for update;
  if loc.id is null then raise exception 'divisao_nao_encontrada'; end if;
  if not public.can_manage_inventory(loc.group_id) then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if clean is not null and clean <> all (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_divisao_invalida';
  end if;
  if loc.color is not distinct from clean then return; end if;
  update public.inventory_locations set color = clean where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.location_color', 'inventory_location', p_id::text,
    jsonb_build_object('name', loc.name, 'from_color', loc.color, 'to_color', clean));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_color_set(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Cor do evento no Calendário; vazia = a do responsável pela ação do evento. Função própria (não task_event_save):
-- salvar o evento ou reimportar o CSV sem a coluna não apaga a cor escolhida.
declare clean text := nullif(trim(coalesce(p_color, '')), ''); e public.task_events%rowtype;
begin
  if clean is not null and clean <> all (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_evento_invalida';
  end if;
  e := public.task_event_for_edit(p_id);
  if e.color is not distinct from clean then return; end if;
  update public.task_events set color = clean, updated_at = now() where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
    jsonb_build_object('before', jsonb_build_object('color', e.color), 'after', jsonb_build_object('color', clean)));
end;
$$;

commit;
