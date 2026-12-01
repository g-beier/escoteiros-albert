-- 032 — Ações: o Programa de Grupo (Doc 04) no Gestão. Modelo em apps/gestao/docs/acoes/modelo.md.
--
-- Plano do ano (`task_plans`) com os temas de cada mês (`task_plan_months`: seção de serviço, tema). Eventos
-- (`task_events`) do grupo e de outros órgãos (`task_organizers`: Distrito, Região, Nacional…), com prazo de inscrição
-- e pedido de previsão de presença. Ações (`tasks`) com tipo (bloco da página do mês), cadência de acompanhamento,
-- responsáveis (associado adulto ou área, `task_responsibles`) e origem (indicador do catálogo, calendário ou outro
-- documento, `task_origins`). Acompanhamento em marcas (`task_checks`): uma por mês (mensal, contínua), por seção ou
-- única; a página do mês mostra as marcas dos meses anteriores (calculado no app, lib/tasks/periods.ts).
-- Previsão de presença (`task_attendance`, evento × adulto) e reserva de espaços da sede (`task_spaces`,
-- `task_space_bookings`). Preferência de avisos do Início (`task_alert_prefs`).
--
-- Leitura: Consulta+ das Ações. Escrita só pelas funções auditadas abaixo: Colaborador cria ações e eventos, mexe nos
-- que criou ou em que responde, marca o acompanhamento das suas (ele ou uma área dele responde), responde a própria
-- presença e pede reservas; Editor faz tudo e mantém as configurações.

-- Catálogo de indicadores (global, do "Façamos um Plano de Grupo"; seed em 033) ----------------------------------------

create table public.planning_indicators (
  code text primary key,
  area text not null,
  text text not null,
  constraint planning_indicators_code check (code ~ '^[0-9]{3}$')
);
alter table public.planning_indicators enable row level security;
create policy "members read indicators" on public.planning_indicators for select using (auth.uid() is not null);
grant select on public.planning_indicators to authenticated;

-- Tipos -----------------------------------------------------------------------------------------------------------------

create type public.task_kind as enum ('evento', 'preparacao', 'inscricao', 'continua', 'sem_data', 'pontual');
create type public.task_cadence as enum ('mensal', 'continua', 'por_secao', 'unica');

-- Configurações ---------------------------------------------------------------------------------------------------------

create table public.task_plans (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  year smallint not null,
  title text not null,
  starts_on date not null,
  status text not null default 'rascunho',
  notes text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint task_plans_year unique (group_id, year),
  constraint task_plans_year_range check (year between 2000 and 2100),
  constraint task_plans_title check (char_length(title) between 2 and 80),
  constraint task_plans_status check (status in ('rascunho', 'em_execucao', 'encerrado')),
  constraint task_plans_notes check (char_length(notes) <= 2000)
);

create table public.task_plan_months (
  plan_id uuid not null references public.task_plans(id) on delete cascade,
  month date not null,
  group_id uuid not null references public.groups(id) on delete cascade,
  service_section_id uuid references public.sections(id) on delete set null,
  theme text,
  notes text,
  primary key (plan_id, month),
  constraint task_plan_months_first check (extract(day from month) = 1),
  constraint task_plan_months_theme check (char_length(theme) <= 120),
  constraint task_plan_months_notes check (char_length(notes) <= 1000)
);

create table public.task_organizers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null,
  short text,
  external boolean not null default false,
  position integer not null default 0,
  constraint task_organizers_name check (char_length(name) between 2 and 60),
  constraint task_organizers_short check (char_length(short) between 1 and 12)
);
create unique index task_organizers_name_idx on public.task_organizers(group_id, lower(name));

create table public.task_areas (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null,
  short text not null,
  color text,
  section_id uuid references public.sections(id) on delete cascade,
  position integer not null default 0,
  constraint task_areas_name check (char_length(name) between 2 and 60),
  constraint task_areas_short check (char_length(short) between 1 and 16),
  constraint task_areas_color check (color in ('azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza'))
);
create unique index task_areas_short_idx on public.task_areas(group_id, lower(short));
create unique index task_areas_section_idx on public.task_areas(section_id) where section_id is not null;

create table public.task_area_members (
  area_id uuid not null references public.task_areas(id) on delete cascade,
  associate_id uuid not null references public.associates(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  primary key (area_id, associate_id)
);
create index task_area_members_associate_idx on public.task_area_members(associate_id);

create table public.task_spaces (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null,
  needs_request boolean not null default false,
  position integer not null default 0,
  constraint task_spaces_name check (char_length(name) between 2 and 60)
);
create unique index task_spaces_name_idx on public.task_spaces(group_id, lower(name));

-- Eventos e ações -------------------------------------------------------------------------------------------------------

create table public.task_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  plan_id uuid not null references public.task_plans(id) on delete cascade,
  organizer_id uuid not null references public.task_organizers(id),
  title text not null,
  short text,
  starts_on date not null,
  ends_on date,
  time_text text,
  location text,
  theme text,
  highlight boolean not null default false,
  registration_until date,
  link text,
  attendance boolean not null default false,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint task_events_title check (char_length(title) between 2 and 120),
  constraint task_events_short check (char_length(short) between 1 and 24),
  constraint task_events_dates check (ends_on is null or ends_on >= starts_on),
  constraint task_events_time check (char_length(time_text) <= 40),
  constraint task_events_location check (char_length(location) <= 120),
  constraint task_events_theme check (char_length(theme) <= 120),
  constraint task_events_link check (char_length(link) <= 500),
  constraint task_events_notes check (char_length(notes) <= 2000)
);
create index task_events_plan_idx on public.task_events(plan_id, starts_on);
create index task_events_group_idx on public.task_events(group_id);

create table public.task_event_sections (
  event_id uuid not null references public.task_events(id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  primary key (event_id, section_id)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  plan_id uuid not null references public.task_plans(id) on delete cascade,
  kind public.task_kind not null,
  cadence public.task_cadence not null,
  title text not null,
  short text,
  event_id uuid references public.task_events(id) on delete restrict,
  starts_on date,
  due_on date,
  date_text text,
  months smallint[] not null default '{}',
  remind_days smallint,
  notes text,
  position integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint tasks_title check (char_length(title) between 2 and 160),
  constraint tasks_short check (char_length(short) between 1 and 24),
  constraint tasks_dates check (due_on is null or starts_on is null or due_on >= starts_on),
  constraint tasks_date_text check (char_length(date_text) <= 40),
  constraint tasks_months check (months <@ array[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]::smallint[]),
  constraint tasks_remind check (remind_days between 0 and 120),
  constraint tasks_notes check (char_length(notes) <= 2000),
  constraint tasks_event_kind check (kind not in ('preparacao', 'inscricao') or event_id is not null),
  constraint tasks_mensal_start check (cadence <> 'mensal' or starts_on is not null)
);
create index tasks_plan_idx on public.tasks(plan_id, kind, position);
create index tasks_event_idx on public.tasks(event_id);
create index tasks_group_idx on public.tasks(group_id);

create table public.task_responsibles (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  associate_id uuid references public.associates(id) on delete cascade,
  area_id uuid references public.task_areas(id) on delete cascade,
  position smallint not null default 0,
  constraint task_responsibles_one check (num_nonnulls(associate_id, area_id) = 1)
);
create unique index task_responsibles_unique on public.task_responsibles(task_id, associate_id, area_id) nulls not distinct;
create index task_responsibles_associate_idx on public.task_responsibles(associate_id);
create index task_responsibles_area_idx on public.task_responsibles(area_id);

create table public.task_sections (
  task_id uuid not null references public.tasks(id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  primary key (task_id, section_id)
);

create table public.task_origins (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  kind text not null,
  indicator_code text references public.planning_indicators(code),
  label text,
  position smallint not null default 0,
  constraint task_origins_kind check (kind in ('indicador', 'calendario', 'documento')),
  constraint task_origins_shape check (
    (kind = 'indicador' and indicator_code is not null and label is null)
    or (kind = 'calendario' and indicator_code is null and label is null)
    or (kind = 'documento' and indicator_code is null and char_length(label) between 1 and 40))
);
create index task_origins_task_idx on public.task_origins(task_id);

create table public.task_checks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  period date,
  section_id uuid references public.sections(id) on delete cascade,
  value text,
  done_on date,
  note text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamp with time zone not null default now(),
  constraint task_checks_value check (value in ('ok', 'nao', 'na')),
  constraint task_checks_period check (period is null or extract(day from period) = 1),
  constraint task_checks_note check (char_length(note) <= 500),
  constraint task_checks_something check (value is not null or done_on is not null or note is not null),
  constraint task_checks_unique unique nulls not distinct (task_id, period, section_id)
);
create index task_checks_group_idx on public.task_checks(group_id);

-- Presença e espaços ----------------------------------------------------------------------------------------------------

create table public.task_attendance (
  event_id uuid not null references public.task_events(id) on delete cascade,
  associate_id uuid not null references public.associates(id) on delete cascade,
  group_id uuid not null references public.groups(id) on delete cascade,
  answer text,
  code text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamp with time zone not null default now(),
  primary key (event_id, associate_id),
  constraint task_attendance_answer check (answer in ('sim', 'nao', 'parcial')),
  constraint task_attendance_code check (char_length(code) between 1 and 8),
  constraint task_attendance_something check (answer is not null or code is not null)
);
create index task_attendance_associate_idx on public.task_attendance(associate_id);

create table public.task_space_bookings (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  space_id uuid not null references public.task_spaces(id) on delete cascade,
  booked_on date not null,
  starts_at time,
  ends_at time,
  event_id uuid references public.task_events(id) on delete set null,
  section_id uuid references public.sections(id) on delete set null,
  area_id uuid references public.task_areas(id) on delete set null,
  status text not null default 'pedido',
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamp with time zone not null default now(),
  constraint task_bookings_status check (status in ('pedido', 'confirmado')),
  constraint task_bookings_times check ((starts_at is null) = (ends_at is null) and (ends_at is null or ends_at > starts_at)),
  constraint task_bookings_notes check (char_length(notes) <= 300)
);
create index task_bookings_space_idx on public.task_space_bookings(space_id, booked_on);
create index task_bookings_group_idx on public.task_space_bookings(group_id, booked_on);

create table public.task_alert_prefs (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  scope text not null default 'minhas',
  window_days smallint not null default 15,
  primary key (group_id, user_id),
  constraint task_alert_prefs_scope check (scope in ('minhas', 'area', 'todas')),
  constraint task_alert_prefs_window check (window_days between 1 and 90)
);

-- Leitura ---------------------------------------------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['task_plans', 'task_plan_months', 'task_organizers', 'task_areas', 'task_area_members',
    'task_spaces', 'task_events', 'task_event_sections', 'tasks', 'task_responsibles', 'task_sections', 'task_origins',
    'task_checks', 'task_attendance', 'task_space_bookings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select using (public.can_read_tasks(group_id))', 'tasks readers read ' || t, t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end;
$$;
alter table public.task_alert_prefs enable row level security;
create policy "own alert prefs" on public.task_alert_prefs for select using (user_id = auth.uid());
grant select on public.task_alert_prefs to authenticated;

-- Auxiliares ------------------------------------------------------------------------------------------------------------

create function public.tasks_today() returns date
  language sql stable set search_path to '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

create function public.tasks_audit(p_group_id uuid, p_action text, p_type text, p_id uuid, p_details jsonb default '{}')
  returns void
  language sql security definer set search_path to '' as $$
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), p_action, p_type, p_id::text, coalesce(p_details, '{}'::jsonb));
$$;

/** Associado adulto ligado ao acesso de quem está logado (memberships.associate_id). */
create function public.tasks_my_associate(p_group_id uuid) returns uuid
  language sql stable security definer set search_path to '' as $$
  select associate_id from public.memberships where group_id = p_group_id and user_id = auth.uid();
$$;

/** Áreas de quem está logado: membro explícito, ou escotista ativo da seção da área. */
create function public.tasks_my_areas(p_group_id uuid) returns uuid[]
  language sql stable security definer set search_path to '' as $$
  with me as (select public.tasks_my_associate(p_group_id) as id)
  select coalesce(array_agg(distinct a.id), '{}') from public.task_areas a, me
  where a.group_id = p_group_id and me.id is not null and (
    exists (select 1 from public.task_area_members m where m.area_id = a.id and m.associate_id = me.id)
    or (a.section_id is not null and exists (
      select 1 from public.associate_functions f
      where f.associate_id = me.id and f.kind = 'escotista' and f.section_id = a.section_id
        and (f.ended_on is null or f.ended_on > public.tasks_today()))));
$$;

/** A ação é de quem está logado: ele (pelo associado do acesso) ou uma área dele responde por ela. */
create function public.task_is_mine(p_task_id uuid) returns boolean
  language sql stable security definer set search_path to '' as $$
  select exists (
    select 1 from public.tasks t join public.task_responsibles r on r.task_id = t.id
    where t.id = p_task_id and (
      r.associate_id = public.tasks_my_associate(t.group_id)
      or r.area_id = any(public.tasks_my_areas(t.group_id))));
$$;

/** Ação do grupo que quem está logado pode alterar (trava a linha): Editor, ou Colaborador que a criou ou responde. */
create function public.task_for_edit(p_task_id uuid) returns public.tasks
  language plpgsql security definer set search_path to '' as $$
declare t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if t.id is null or not public.can_write_tasks(t.group_id) then raise exception 'Ação não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(t.group_id) and t.created_by is distinct from auth.uid() and not public.task_is_mine(t.id) then
    raise exception 'Só quem responde pela ação, quem a criou ou um Editor das Ações pode alterá-la';
  end if;
  return t;
end;
$$;

create function public.task_event_for_edit(p_event_id uuid) returns public.task_events
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id for update;
  if e.id is null or not public.can_write_tasks(e.group_id) then raise exception 'Evento não encontrado ou sem permissão'; end if;
  if not public.can_manage_tasks(e.group_id) and e.created_by is distinct from auth.uid()
    and not exists (select 1 from public.tasks t where t.event_id = e.id and public.task_is_mine(t.id)) then
    raise exception 'Só quem criou o evento, quem responde por ele ou um Editor das Ações pode alterá-lo';
  end if;
  return e;
end;
$$;

create function public.tasks_require_manage(p_group_id uuid) returns void
  language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações podem fazer esta alteração'; end if;
end;
$$;

create function public.tasks_clean(p_text text) returns text
  language sql immutable set search_path to '' as $$
  select nullif(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '');
$$;

create function public.tasks_section_of_group(p_group_id uuid, p_section_id uuid) returns void
  language plpgsql stable security definer set search_path to '' as $$
begin
  if p_section_id is not null and not exists (select 1 from public.sections where id = p_section_id and group_id = p_group_id) then
    raise exception 'Seção não encontrada no grupo';
  end if;
end;
$$;

-- Seed por grupo: órgãos, áreas e espaços como no Doc 04 -------------------------------------------------------------

create function public.tasks_seed(p_group_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare s record; pos int := 0;
begin
  insert into public.task_organizers(group_id, name, short, external, position)
  select p_group_id, o.name, o.short, o.external, o.position
  from (values ('GEAS', 'GEAS', false, 0), ('Diretoria', 'Dir.', false, 1), ('Comunidade e entorno', 'CML', true, 2),
    ('Distrito', 'Distr.', true, 3), ('Região', 'Reg.', true, 4), ('Cursos', 'Cursos', true, 5),
    ('Nacional', 'Nac.', true, 6), ('Mundial', 'Mund.', true, 7), ('Datas especiais', 'Datas', true, 8))
    as o(name, short, external, position)
  on conflict do nothing;

  insert into public.task_areas(group_id, name, short, color, position)
  select p_group_id, a.name, a.short, a.color, a.position
  from (values ('Presidência', 'Presidente', 'azul', 0), ('Diretoria', 'Diretoria', 'azul', 1),
    ('Diretoria de Métodos Educativos', 'DME', 'azul', 2), ('Diretoria Administrativa', 'DA', 'azul', 3),
    ('Diretoria Financeira', 'DF', 'azul', 4), ('Diretoria de Comunicação', 'Comunicação', 'azul', 5),
    ('Chefias de seção', 'chefias', 'lilas', 6), ('Escotistas', 'Escotistas', 'lilas', 7))
    as a(name, short, color, position)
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

select public.tasks_seed(id) from public.groups;

/** Seção nova vira área (para ser responsável e ter escotistas como membros). */
create function public.tasks_section_area() returns trigger
  language plpgsql security definer set search_path to '' as $$
begin
  insert into public.task_areas(group_id, name, short, section_id, position)
  values (new.group_id, new.name, left(new.name, 16), new.id,
    (select coalesce(max(position), 0) + 1 from public.task_areas where group_id = new.group_id))
  on conflict do nothing;
  return new;
end;
$$;
create trigger sections_task_area after insert on public.sections for each row execute function public.tasks_section_area();

/** Grupo novo: o bootstrap semeia as Ações também. */
create or replace function public.admin_bootstrap_group(p_admin_email text, p_group_name text) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare admin_id uuid; new_group_id uuid;
begin
  select id into admin_id from auth.users where lower(email) = lower(trim(p_admin_email));
  if admin_id is null then raise exception 'Crie e confirme o usuário administrativo antes de iniciar o grupo'; end if;
  if exists (select 1 from public.memberships where user_id = admin_id) then raise exception 'Usuário já pertence a um grupo'; end if;
  insert into public.groups(name) values (trim(p_group_name)) returning id into new_group_id;
  insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
  values (new_group_id, admin_id, 'admin', 'admin', 'admin', 'admin');
  perform public.seed_categories(new_group_id);
  perform public.seed_payment_methods(new_group_id);
  perform public.seed_accounts(new_group_id);
  perform public.tasks_seed(new_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (new_group_id, admin_id, 'group.bootstrapped', 'group', new_group_id::text, jsonb_build_object('name', trim(p_group_name)));
  return new_group_id;
end;
$$;

-- Plano do ano e temas ------------------------------------------------------------------------------------------------

/** Cria (sem `p_plan_id`) ou altera o plano de um ano; devolve o id. */
create function public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date,
  p_status text, p_notes text) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare saved uuid; clean_title text := public.tasks_clean(p_title);
begin
  perform public.tasks_require_manage(p_group_id);
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'Ano inválido'; end if;
  clean_title := coalesce(clean_title, 'Programa de Grupo ' || p_year);
  if p_starts_on is null then raise exception 'Informe o início do acompanhamento'; end if;
  if p_starts_on > make_date(p_year, 12, 31) then raise exception 'O acompanhamento deve começar até o fim do ano do plano'; end if;
  if coalesce(p_status, 'rascunho') not in ('rascunho', 'em_execucao', 'encerrado') then raise exception 'Situação inválida'; end if;
  if exists (select 1 from public.task_plans where group_id = p_group_id and year = p_year and id is distinct from p_plan_id) then
    raise exception 'Já existe o plano de %', p_year;
  end if;
  if p_plan_id is null then
    insert into public.task_plans(group_id, year, title, starts_on, status, notes)
    values (p_group_id, p_year, clean_title, date_trunc('month', p_starts_on)::date, coalesce(p_status, 'rascunho'),
      public.tasks_clean(p_notes))
    returning id into saved;
    perform public.tasks_audit(p_group_id, 'task_plan.created', 'task_plan', saved, jsonb_build_object('year', p_year));
  else
    update public.task_plans set year = p_year, title = clean_title, starts_on = date_trunc('month', p_starts_on)::date,
      status = coalesce(p_status, status), notes = public.tasks_clean(p_notes), updated_at = now()
    where id = p_plan_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Plano não encontrado'; end if;
    perform public.tasks_audit(p_group_id, 'task_plan.updated', 'task_plan', saved, jsonb_build_object('year', p_year, 'status', p_status));
  end if;
  return saved;
end;
$$;

/** Temas de um mês do plano: seção de serviço e tema (vazios apagam). */
create function public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_theme text,
  p_notes text) returns void
  language plpgsql security definer set search_path to '' as $$
declare p public.task_plans%rowtype; m date := date_trunc('month', p_month)::date;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'Plano não encontrado'; end if;
  perform public.tasks_require_manage(p.group_id);
  perform public.tasks_section_of_group(p.group_id, p_service_section_id);
  if m is null then raise exception 'Informe o mês'; end if;
  if p_service_section_id is null and public.tasks_clean(p_theme) is null and public.tasks_clean(p_notes) is null then
    delete from public.task_plan_months where plan_id = p.id and month = m;
  else
    insert into public.task_plan_months(plan_id, month, group_id, service_section_id, theme, notes)
    values (p.id, m, p.group_id, p_service_section_id, public.tasks_clean(p_theme), public.tasks_clean(p_notes))
    on conflict (plan_id, month) do update set service_section_id = excluded.service_section_id, theme = excluded.theme,
      notes = excluded.notes;
  end if;
  perform public.tasks_audit(p.group_id, 'task_plan.month_saved', 'task_plan', p.id,
    jsonb_build_object('month', m, 'service_section_id', p_service_section_id, 'theme', public.tasks_clean(p_theme)));
end;
$$;

-- Órgãos, áreas e espaços -----------------------------------------------------------------------------------------------

create function public.task_organizer_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_external boolean)
  returns uuid
  language plpgsql security definer set search_path to '' as $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'Informe o nome do órgão'; end if;
  if p_id is null then
    insert into public.task_organizers(group_id, name, short, external, position)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), coalesce(p_external, true),
      (select coalesce(max(position), -1) + 1 from public.task_organizers where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_organizers set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short),
      external = coalesce(p_external, external)
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Órgão não encontrado'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_organizer.saved', 'task_organizer', saved, jsonb_build_object('name', p_name));
  return saved;
exception when unique_violation then raise exception 'Já existe um órgão com esse nome';
end;
$$;

create function public.task_organizer_delete(p_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare o public.task_organizers%rowtype;
begin
  select * into o from public.task_organizers where id = p_id;
  if o.id is null then raise exception 'Órgão não encontrado'; end if;
  perform public.tasks_require_manage(o.group_id);
  if exists (select 1 from public.task_events where organizer_id = o.id) then
    raise exception 'O órgão tem eventos: mude os eventos de órgão antes de apagar';
  end if;
  delete from public.task_organizers where id = o.id;
  perform public.tasks_audit(o.group_id, 'task_organizer.deleted', 'task_organizer', o.id, jsonb_build_object('name', o.name));
end;
$$;

create function public.task_area_save(p_group_id uuid, p_id uuid, p_name text, p_short text, p_color text,
  p_member_ids uuid[]) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'Informe o nome da área'; end if;
  if public.tasks_clean(p_short) is null then raise exception 'Informe a sigla da área'; end if;
  if exists (select 1 from unnest(coalesce(p_member_ids, '{}')) m(id)
    where not exists (select 1 from public.associates a where a.id = m.id and a.group_id = p_group_id and a.branch = 'adulto')) then
    raise exception 'Só adultos do grupo podem ser membros de uma área';
  end if;
  if p_id is null then
    insert into public.task_areas(group_id, name, short, color, position)
    values (p_group_id, public.tasks_clean(p_name), public.tasks_clean(p_short), p_color,
      (select coalesce(max(position), -1) + 1 from public.task_areas where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_areas set name = public.tasks_clean(p_name), short = public.tasks_clean(p_short), color = p_color
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Área não encontrada'; end if;
  end if;
  delete from public.task_area_members where area_id = saved and associate_id <> all(coalesce(p_member_ids, '{}'));
  insert into public.task_area_members(area_id, associate_id, group_id)
  select saved, m, p_group_id from unnest(coalesce(p_member_ids, '{}')) m on conflict do nothing;
  perform public.tasks_audit(p_group_id, 'task_area.saved', 'task_area', saved,
    jsonb_build_object('name', p_name, 'short', p_short, 'members', p_member_ids));
  return saved;
exception when unique_violation then raise exception 'Já existe uma área com essa sigla';
end;
$$;

create function public.task_area_delete(p_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare a public.task_areas%rowtype;
begin
  select * into a from public.task_areas where id = p_id;
  if a.id is null then raise exception 'Área não encontrada'; end if;
  perform public.tasks_require_manage(a.group_id);
  if a.section_id is not null then raise exception 'A área de uma seção sai junto com a seção'; end if;
  if exists (select 1 from public.task_responsibles where area_id = a.id) then
    raise exception 'A área responde por ações: troque o responsável delas antes de apagar';
  end if;
  delete from public.task_areas where id = a.id;
  perform public.tasks_audit(a.group_id, 'task_area.deleted', 'task_area', a.id, jsonb_build_object('name', a.name));
end;
$$;

create function public.task_space_save(p_group_id uuid, p_id uuid, p_name text, p_needs_request boolean) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare saved uuid;
begin
  perform public.tasks_require_manage(p_group_id);
  if public.tasks_clean(p_name) is null then raise exception 'Informe o nome do espaço'; end if;
  if p_id is null then
    insert into public.task_spaces(group_id, name, needs_request, position)
    values (p_group_id, public.tasks_clean(p_name), coalesce(p_needs_request, false),
      (select coalesce(max(position), -1) + 1 from public.task_spaces where group_id = p_group_id))
    returning id into saved;
  else
    update public.task_spaces set name = public.tasks_clean(p_name), needs_request = coalesce(p_needs_request, needs_request)
    where id = p_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'Espaço não encontrado'; end if;
  end if;
  perform public.tasks_audit(p_group_id, 'task_space.saved', 'task_space', saved, jsonb_build_object('name', p_name));
  return saved;
exception when unique_violation then raise exception 'Já existe um espaço com esse nome';
end;
$$;

create function public.task_space_delete(p_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare s public.task_spaces%rowtype;
begin
  select * into s from public.task_spaces where id = p_id;
  if s.id is null then raise exception 'Espaço não encontrado'; end if;
  perform public.tasks_require_manage(s.group_id);
  if exists (select 1 from public.task_space_bookings where space_id = s.id and booked_on >= public.tasks_today()) then
    raise exception 'O espaço tem reservas futuras: cancele-as antes de apagar';
  end if;
  delete from public.task_spaces where id = s.id;
  perform public.tasks_audit(s.group_id, 'task_space.deleted', 'task_space', s.id, jsonb_build_object('name', s.name));
end;
$$;

/** Ordem de órgãos, áreas ou espaços (`p_kind`): a lista inteira de ids na ordem nova. */
create function public.tasks_order(p_group_id uuid, p_kind text, p_ids uuid[]) returns void
  language plpgsql security definer set search_path to '' as $$
declare tbl text;
begin
  perform public.tasks_require_manage(p_group_id);
  tbl := case p_kind when 'orgaos' then 'task_organizers' when 'areas' then 'task_areas' when 'espacos' then 'task_spaces' end;
  if tbl is null then raise exception 'Lista inválida'; end if;
  execute format('update public.%I t set position = o.pos - 1 from unnest($2) with ordinality o(id, pos)
    where t.id = o.id and t.group_id = $1', tbl) using p_group_id, p_ids;
  perform public.tasks_audit(p_group_id, 'tasks.reordered', p_kind, null, jsonb_build_object('ids', p_ids));
end;
$$;

-- Eventos ---------------------------------------------------------------------------------------------------------------

create function public.task_event_snapshot(p_event_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select to_jsonb(e) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object('sections', (select coalesce(jsonb_agg(section_id), '[]') from public.task_event_sections where event_id = e.id))
  from public.task_events e where e.id = p_event_id;
$$;

/** Cria (sem `p_event_id`) ou altera um evento; devolve o id. */
create function public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid,
  p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text,
  p_highlight boolean, p_registration_until date, p_link text, p_attendance boolean, p_notes text, p_section_ids uuid[])
  returns uuid
  language plpgsql security definer set search_path to '' as $$
declare saved uuid; before jsonb; e public.task_events%rowtype;
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'Sem permissão para esta alteração'; end if;
  if not exists (select 1 from public.task_plans where id = p_plan_id and group_id = p_group_id) then
    raise exception 'Plano não encontrado';
  end if;
  if not exists (select 1 from public.task_organizers where id = p_organizer_id and group_id = p_group_id) then
    raise exception 'Escolha o órgão do evento';
  end if;
  if public.tasks_clean(p_title) is null then raise exception 'Informe o nome do evento'; end if;
  if p_starts_on is null then raise exception 'Informe a data do evento'; end if;
  if p_ends_on is not null and p_ends_on < p_starts_on then raise exception 'O fim do evento deve ser depois do início'; end if;
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'Seção não encontrada no grupo';
  end if;
  if p_event_id is null then
    insert into public.task_events(group_id, plan_id, organizer_id, title, short, starts_on, ends_on, time_text, location,
      theme, highlight, registration_until, link, attendance, notes, created_by)
    values (p_group_id, p_plan_id, p_organizer_id, public.tasks_clean(p_title), public.tasks_clean(p_short), p_starts_on,
      nullif(p_ends_on, p_starts_on), public.tasks_clean(p_time_text), public.tasks_clean(p_location),
      public.tasks_clean(p_theme), coalesce(p_highlight, false), p_registration_until, public.tasks_clean(p_link),
      coalesce(p_attendance, false), public.tasks_clean(p_notes), auth.uid())
    returning id into saved;
  else
    e := public.task_event_for_edit(p_event_id);
    if e.group_id <> p_group_id then raise exception 'Evento não encontrado'; end if;
    before := public.task_event_snapshot(e.id);
    update public.task_events set plan_id = p_plan_id, organizer_id = p_organizer_id, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), starts_on = p_starts_on, ends_on = nullif(p_ends_on, p_starts_on),
      time_text = public.tasks_clean(p_time_text), location = public.tasks_clean(p_location),
      theme = public.tasks_clean(p_theme), highlight = coalesce(p_highlight, false), registration_until = p_registration_until,
      link = public.tasks_clean(p_link), attendance = coalesce(p_attendance, false), notes = public.tasks_clean(p_notes),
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

/** Apaga um evento e as ações de preparação e inscrição dele; recusa se outras ações apontam para ele. */
create function public.task_event_delete(p_event_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype; before jsonb;
begin
  e := public.task_event_for_edit(p_event_id);
  before := public.task_event_snapshot(e.id);
  delete from public.tasks where event_id = e.id;
  delete from public.task_events where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.deleted', 'task_event', e.id, jsonb_build_object('before', before));
end;
$$;

-- Ações -----------------------------------------------------------------------------------------------------------------

create function public.task_snapshot(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select to_jsonb(t) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object(
      'responsibles', (select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id) order by r.position), '[]')
        from public.task_responsibles r where r.task_id = t.id),
      'origins', (select coalesce(jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position), '[]')
        from public.task_origins o where o.task_id = t.id),
      'sections', (select coalesce(jsonb_agg(s.section_id), '[]') from public.task_sections s where s.task_id = t.id))
  from public.tasks t where t.id = p_task_id;
$$;

/**
 * Cria (sem `p_task_id`) ou altera uma ação; devolve o id. Responsáveis: `[{"associate_id": …} | {"area_id": …}]`.
 * Origens: `[{"kind": "indicador", "code": "059"} | {"kind": "calendario"} | {"kind": "documento", "label": "Doc01"}]`.
 * Mensal sem início começa no mês de hoje (ou no início do plano, se for depois).
 */
create function public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind,
  p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date,
  p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text,
  p_responsibles jsonb, p_origins jsonb) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on;
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'Sem permissão para esta alteração'; end if;
  select * into plan from public.task_plans where id = p_plan_id and group_id = p_group_id;
  if plan.id is null then raise exception 'Plano não encontrado'; end if;
  if p_kind is null then raise exception 'Escolha o tipo da ação'; end if;
  if p_cadence is null then raise exception 'Escolha como a ação é acompanhada'; end if;
  if public.tasks_clean(p_title) is null then raise exception 'Informe o que é a ação'; end if;
  if p_event_id is not null then
    select * into ev from public.task_events where id = p_event_id and group_id = p_group_id;
    if ev.id is null then raise exception 'Evento não encontrado'; end if;
  elsif p_kind in ('preparacao', 'inscricao') then
    raise exception 'Escolha o evento que a ação prepara ou acompanha';
  end if;
  if p_cadence = 'continua' and coalesce(cardinality(p_months), 0) = 0 then raise exception 'Marque os meses acompanhados'; end if;
  if p_cadence = 'por_secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'Escolha as seções acompanhadas'; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if p_due_on is not null and starts is not null and p_due_on < starts then raise exception 'A data da ação deve ser depois do início'; end if;
  if jsonb_typeof(coalesce(p_responsibles, '[]')) <> 'array' or jsonb_array_length(coalesce(p_responsibles, '[]')) = 0 then
    raise exception 'Escolha pelo menos um responsável';
  end if;

  if p_task_id is null then
    insert into public.tasks(group_id, plan_id, kind, cadence, title, short, event_id, starts_on, due_on, date_text, months,
      remind_days, notes, position, created_by)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, p_due_on, public.tasks_clean(p_date_text), coalesce(p_months, '{}'), p_remind_days, public.tasks_clean(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid())
    returning id into saved;
  else
    t := public.task_for_edit(p_task_id);
    if t.group_id <> p_group_id then raise exception 'Ação não encontrada'; end if;
    before := public.task_snapshot(t.id);
    update public.tasks set plan_id = p_plan_id, kind = p_kind, cadence = p_cadence, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), event_id = p_event_id, starts_on = starts, due_on = p_due_on,
      date_text = public.tasks_clean(p_date_text), months = coalesce(p_months, '{}'), remind_days = p_remind_days,
      notes = public.tasks_clean(p_notes), updated_at = now()
    where id = t.id returning id into saved;
    delete from public.task_responsibles where task_id = saved;
    delete from public.task_origins where task_id = saved;
  end if;

  for item in select value from jsonb_array_elements(p_responsibles) loop
    if item ? 'associate_id' and nullif(item->>'associate_id', '') is not null then
      if not exists (select 1 from public.associates where id = (item->>'associate_id')::uuid and group_id = p_group_id
        and branch = 'adulto') then
        raise exception 'Só adultos do grupo podem ser responsáveis';
      end if;
      insert into public.task_responsibles(task_id, group_id, associate_id, position)
      values (saved, p_group_id, (item->>'associate_id')::uuid, pos) on conflict do nothing;
    elsif item ? 'area_id' and nullif(item->>'area_id', '') is not null then
      if not exists (select 1 from public.task_areas where id = (item->>'area_id')::uuid and group_id = p_group_id) then
        raise exception 'Área não encontrada';
      end if;
      insert into public.task_responsibles(task_id, group_id, area_id, position)
      values (saved, p_group_id, (item->>'area_id')::uuid, pos) on conflict do nothing;
    else
      raise exception 'Responsável inválido';
    end if;
    pos := pos + 1;
  end loop;

  pos := 0;
  for item in select value from jsonb_array_elements(coalesce(p_origins, '[]')) loop
    if item->>'kind' = 'indicador' then
      if not exists (select 1 from public.planning_indicators where code = item->>'code') then
        raise exception 'Indicador % não existe no catálogo', item->>'code';
      end if;
      insert into public.task_origins(task_id, group_id, kind, indicator_code, position)
      values (saved, p_group_id, 'indicador', item->>'code', pos);
    elsif item->>'kind' = 'calendario' then
      insert into public.task_origins(task_id, group_id, kind, position) values (saved, p_group_id, 'calendario', pos);
    elsif item->>'kind' = 'documento' then
      if public.tasks_clean(item->>'label') is null then raise exception 'Informe o documento de origem'; end if;
      insert into public.task_origins(task_id, group_id, kind, label, position)
      values (saved, p_group_id, 'documento', left(public.tasks_clean(item->>'label'), 40), pos);
    else
      raise exception 'Origem inválida';
    end if;
    pos := pos + 1;
  end loop;

  delete from public.task_sections where task_id = saved and section_id <> all(coalesce(p_section_ids, '{}'));
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'Seção não encontrada no grupo';
  end if;
  insert into public.task_sections(task_id, section_id, group_id)
  select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;

  perform public.tasks_audit(p_group_id, case when before is null then 'task.created' else 'task.updated' end, 'task', saved,
    jsonb_build_object('before', before, 'after', public.task_snapshot(saved)));
  return saved;
end;
$$;

create function public.task_delete(p_task_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare t public.tasks%rowtype; before jsonb;
begin
  t := public.task_for_edit(p_task_id);
  before := public.task_snapshot(t.id);
  delete from public.tasks where id = t.id;
  perform public.tasks_audit(t.group_id, 'task.deleted', 'task', t.id, jsonb_build_object('before', before));
end;
$$;

/**
 * Marca o acompanhamento de uma ação num período (`p_period` = qualquer dia do mês, mensal/contínua), numa seção
 * (`p_section_id`, por seção) ou única (ambos nulos). Tudo vazio apaga a marca. Editor marca qualquer ação; Colaborador,
 * as que ele ou uma área dele responde.
 */
create function public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date,
  p_note text) returns void
  language plpgsql security definer set search_path to '' as $$
declare t public.tasks%rowtype; m date := date_trunc('month', p_period)::date; before jsonb; clean_note text := public.tasks_clean(p_note);
begin
  select * into t from public.tasks where id = p_task_id;
  if t.id is null or not public.can_write_tasks(t.group_id) then raise exception 'Ação não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(t.group_id) and not public.task_is_mine(t.id) then
    raise exception 'Só quem responde pela ação ou um Editor das Ações marca o acompanhamento';
  end if;
  if p_value is not null and p_value not in ('ok', 'nao', 'na') then raise exception 'Marca inválida'; end if;
  if t.cadence in ('mensal', 'continua') and m is null then raise exception 'Informe o mês'; end if;
  if t.cadence = 'continua' and extract(month from m)::smallint <> all(t.months) then
    raise exception 'A ação não é acompanhada nesse mês';
  end if;
  if t.cadence = 'por_secao' and not exists (select 1 from public.task_sections where task_id = t.id and section_id = p_section_id) then
    raise exception 'A ação não é acompanhada nessa seção';
  end if;
  if t.cadence in ('unica', 'por_secao') then m := null; end if;
  if t.cadence <> 'por_secao' and p_section_id is not null then raise exception 'A ação não é acompanhada por seção'; end if;
  if p_done_on > public.tasks_today() then raise exception 'A data feita não pode ser futura'; end if;

  select to_jsonb(c) - 'id' - 'group_id' into before from public.task_checks c
  where c.task_id = t.id and c.period is not distinct from m and c.section_id is not distinct from p_section_id;
  if p_value is null and p_done_on is null and clean_note is null then
    delete from public.task_checks
    where task_id = t.id and period is not distinct from m and section_id is not distinct from p_section_id;
  else
    insert into public.task_checks(task_id, group_id, period, section_id, value, done_on, note, updated_by, updated_at)
    values (t.id, t.group_id, m, p_section_id, p_value, p_done_on, clean_note, auth.uid(), now())
    on conflict on constraint task_checks_unique do update set value = excluded.value, done_on = excluded.done_on,
      note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  perform public.tasks_audit(t.group_id, 'task.checked', 'task', t.id, jsonb_build_object('period', m,
    'section_id', p_section_id, 'before', before,
    'after', jsonb_build_object('value', p_value, 'done_on', p_done_on, 'note', clean_note)));
end;
$$;

-- Presença --------------------------------------------------------------------------------------------------------------

/** Previsão de presença de um adulto num evento (tudo vazio apaga). Editor responde por qualquer um; Colaborador, só por
 * si (associado ligado ao acesso). */
create function public.task_attendance_set(p_event_id uuid, p_associate_id uuid, p_answer text, p_code text) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype; clean_code text := public.tasks_clean(p_code);
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.can_write_tasks(e.group_id) then raise exception 'Evento não encontrado ou sem permissão'; end if;
  if not e.attendance then raise exception 'O evento não pede previsão de presença'; end if;
  if not public.can_manage_tasks(e.group_id) and p_associate_id is distinct from public.tasks_my_associate(e.group_id) then
    raise exception 'Você só responde a sua própria presença';
  end if;
  if not exists (select 1 from public.associates where id = p_associate_id and group_id = e.group_id and branch = 'adulto') then
    raise exception 'Só adultos do grupo respondem presença';
  end if;
  if p_answer is not null and p_answer not in ('sim', 'nao', 'parcial') then raise exception 'Resposta inválida'; end if;
  if char_length(clean_code) > 8 then raise exception 'Código: no máximo 8 caracteres'; end if;
  if p_answer is null and clean_code is null then
    delete from public.task_attendance where event_id = e.id and associate_id = p_associate_id;
  else
    insert into public.task_attendance(event_id, associate_id, group_id, answer, code, updated_by, updated_at)
    values (e.id, p_associate_id, e.group_id, p_answer, clean_code, auth.uid(), now())
    on conflict (event_id, associate_id) do update set answer = excluded.answer, code = excluded.code,
      updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  end if;
  perform public.tasks_audit(e.group_id, 'task_event.attendance', 'task_event', e.id,
    jsonb_build_object('associate_id', p_associate_id, 'answer', p_answer, 'code', clean_code));
end;
$$;

-- Reservas de espaço ----------------------------------------------------------------------------------------------------

/** Reserva sem sobreposição no mesmo espaço e dia (sem horário = o dia todo). */
create function public.task_booking_guard() returns trigger
  language plpgsql security definer set search_path to '' as $$
declare clash record;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.space_id::text || new.booked_on::text, 0));
  select b.starts_at, b.ends_at into clash from public.task_space_bookings b
  where b.space_id = new.space_id and b.booked_on = new.booked_on and b.id <> new.id
    and (b.starts_at is null or new.starts_at is null
      or (b.starts_at < new.ends_at and new.starts_at < b.ends_at))
  limit 1;
  if found then
    raise exception 'O espaço já está reservado nesse horário (%)', coalesce(to_char(clash.starts_at, 'HH24:MI') || '–'
      || to_char(clash.ends_at, 'HH24:MI'), 'o dia todo');
  end if;
  return new;
end;
$$;
create trigger task_space_bookings_guard before insert or update on public.task_space_bookings
  for each row execute function public.task_booking_guard();

/** Pede (Colaborador) ou lança (Editor, já confirmada) uma reserva; altera a própria (ou qualquer, Editor). */
create function public.task_booking_save(p_group_id uuid, p_booking_id uuid, p_space_id uuid, p_booked_on date,
  p_starts_at time, p_ends_at time, p_event_id uuid, p_section_id uuid, p_area_id uuid, p_notes text) returns uuid
  language plpgsql security definer set search_path to '' as $$
declare saved uuid; b public.task_space_bookings%rowtype; manager boolean := public.can_manage_tasks(p_group_id);
begin
  if not public.can_write_tasks(p_group_id) then raise exception 'Sem permissão para esta alteração'; end if;
  if not exists (select 1 from public.task_spaces where id = p_space_id and group_id = p_group_id) then
    raise exception 'Escolha o espaço';
  end if;
  if p_booked_on is null then raise exception 'Informe a data'; end if;
  if (p_starts_at is null) <> (p_ends_at is null) then raise exception 'Informe início e fim, ou deixe os dois vazios (dia todo)'; end if;
  if p_ends_at <= p_starts_at then raise exception 'O fim deve ser depois do início'; end if;
  perform public.tasks_section_of_group(p_group_id, p_section_id);
  if p_event_id is not null and not exists (select 1 from public.task_events where id = p_event_id and group_id = p_group_id) then
    raise exception 'Evento não encontrado';
  end if;
  if p_area_id is not null and not exists (select 1 from public.task_areas where id = p_area_id and group_id = p_group_id) then
    raise exception 'Área não encontrada';
  end if;
  if p_booking_id is null then
    insert into public.task_space_bookings(group_id, space_id, booked_on, starts_at, ends_at, event_id, section_id, area_id,
      status, notes, created_by)
    values (p_group_id, p_space_id, p_booked_on, p_starts_at, p_ends_at, p_event_id, p_section_id, p_area_id,
      case when manager then 'confirmado' else 'pedido' end, public.tasks_clean(p_notes), auth.uid())
    returning id into saved;
  else
    select * into b from public.task_space_bookings where id = p_booking_id and group_id = p_group_id for update;
    if b.id is null then raise exception 'Reserva não encontrada'; end if;
    if not manager and b.created_by is distinct from auth.uid() then raise exception 'Só quem pediu ou um Editor altera a reserva'; end if;
    update public.task_space_bookings set space_id = p_space_id, booked_on = p_booked_on, starts_at = p_starts_at,
      ends_at = p_ends_at, event_id = p_event_id, section_id = p_section_id, area_id = p_area_id,
      notes = public.tasks_clean(p_notes), status = case when manager then status else 'pedido' end
    where id = b.id returning id into saved;
  end if;
  perform public.tasks_audit(p_group_id, case when p_booking_id is null then 'task_booking.created' else 'task_booking.updated' end,
    'task_booking', saved, jsonb_build_object('space_id', p_space_id, 'booked_on', p_booked_on, 'starts_at', p_starts_at,
    'ends_at', p_ends_at));
  return saved;
end;
$$;

create function public.task_booking_set_status(p_booking_id uuid, p_status text) returns void
  language plpgsql security definer set search_path to '' as $$
declare b public.task_space_bookings%rowtype;
begin
  select * into b from public.task_space_bookings where id = p_booking_id for update;
  if b.id is null then raise exception 'Reserva não encontrada'; end if;
  perform public.tasks_require_manage(b.group_id);
  if p_status not in ('pedido', 'confirmado') then raise exception 'Situação inválida'; end if;
  update public.task_space_bookings set status = p_status where id = b.id;
  perform public.tasks_audit(b.group_id, 'task_booking.status', 'task_booking', b.id, jsonb_build_object('from', b.status, 'to', p_status));
end;
$$;

create function public.task_booking_delete(p_booking_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare b public.task_space_bookings%rowtype;
begin
  select * into b from public.task_space_bookings where id = p_booking_id for update;
  if b.id is null or not public.can_write_tasks(b.group_id) then raise exception 'Reserva não encontrada ou sem permissão'; end if;
  if not public.can_manage_tasks(b.group_id) and b.created_by is distinct from auth.uid() then
    raise exception 'Só quem pediu ou um Editor cancela a reserva';
  end if;
  delete from public.task_space_bookings where id = b.id;
  perform public.tasks_audit(b.group_id, 'task_booking.deleted', 'task_booking', b.id,
    jsonb_build_object('space_id', b.space_id, 'booked_on', b.booked_on));
end;
$$;

-- Avisos ----------------------------------------------------------------------------------------------------------------

create function public.task_alert_prefs_save(p_group_id uuid, p_scope text, p_window_days integer) returns void
  language plpgsql security definer set search_path to '' as $$
begin
  if not public.can_read_tasks(p_group_id) then raise exception 'Sem acesso às Ações'; end if;
  if p_scope not in ('minhas', 'area', 'todas') then raise exception 'Escopo inválido'; end if;
  if p_window_days is null or p_window_days not between 1 and 90 then raise exception 'Janela de 1 a 90 dias'; end if;
  insert into public.task_alert_prefs(group_id, user_id, scope, window_days)
  values (p_group_id, auth.uid(), p_scope, p_window_days)
  on conflict (group_id, user_id) do update set scope = excluded.scope, window_days = excluded.window_days;
end;
$$;

-- Visões ----------------------------------------------------------------------------------------------------------------

/**
 * Adultos do grupo como as Ações os mostram (nome, apelido, seções em que é escotista ativo, dirigente), para quem lê as
 * Ações mesmo sem acesso ao Associados (chefes): responsáveis, membros de área e previsão de presença. Só adultos, sem
 * dados pessoais; quem está em quarentena de exclusão fica de fora.
 */
create function public.tasks_adults(p_group_id uuid)
  returns table(id uuid, name text, nickname text, active boolean, scouter_section_ids uuid[], dirigente boolean)
  language sql stable security definer set search_path to '' as $$
  select a.id, a.name, nullif(a.nickname, ''), a.active,
    coalesce((select array_agg(distinct f.section_id) from public.associate_functions f
      where f.associate_id = a.id and f.kind = 'escotista' and f.section_id is not null
        and (f.ended_on is null or f.ended_on > public.tasks_today())), '{}'),
    exists (select 1 from public.associate_functions f where f.associate_id = a.id and f.kind = 'dirigente'
      and (f.ended_on is null or f.ended_on > public.tasks_today()))
  from public.associates a
  where a.group_id = p_group_id and a.branch = 'adulto' and a.deletion_due_on is null
    and public.can_read_tasks(p_group_id)
  order by a.name;
$$;

/** Responsáveis de uma ação, com o nome curto (sigla da área ou apelido) e a cor da área. */
create function public.task_responsibles_json(p_task_id uuid) returns jsonb
  language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
      'label', coalesce(ar.short, nullif(a.nickname, ''), a.name), 'name', coalesce(ar.name, a.name),
      'color', ar.color, 'section_id', ar.section_id) order by r.position), '[]')
  from public.task_responsibles r
  left join public.associates a on a.id = r.associate_id
  left join public.task_areas ar on ar.id = r.area_id
  where r.task_id = p_task_id and public.can_read_tasks(r.group_id);
$$;

/** Ações com evento, responsáveis, origens, seções, se é de quem está logado e o texto da busca. */
create view public.task_rows with (security_invoker = true) as
select t.id, t.group_id, t.plan_id, p.year as plan_year, t.kind, t.cadence, t.title, t.short, t.event_id,
  e.title as event_title, e.short as event_short, e.starts_on as event_starts_on, e.ends_on as event_ends_on,
  e.registration_until as event_registration_until, e.organizer_id as event_organizer_id,
  t.starts_on, t.due_on, t.date_text, t.months, t.remind_days, t.notes, t.position, t.created_by, t.created_at,
  t.updated_at, r.responsibles,
  coalesce((select jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) order by o.position)
    from public.task_origins o where o.task_id = t.id), '[]') as origins,
  coalesce((select array_agg(s.section_id) from public.task_sections s where s.task_id = t.id), '{}') as section_ids,
  public.task_is_mine(t.id) as mine,
  public.inventory_search_normalize(concat_ws(' ', t.title, t.short, e.title, e.short, t.notes,
    (select string_agg(concat_ws(' ', x->>'label', x->>'name'), ' ') from jsonb_array_elements(r.responsibles) x)))
    as search_text
from public.tasks t
join public.task_plans p on p.id = t.plan_id
left join public.task_events e on e.id = t.event_id
cross join lateral (select public.task_responsibles_json(t.id) as responsibles) r;
grant select on public.task_rows to authenticated;

/** Eventos com órgão e seções. */
create view public.task_event_rows with (security_invoker = true) as
select e.id, e.group_id, e.plan_id, p.year as plan_year, e.organizer_id, o.name as organizer_name,
  o.short as organizer_short, o.external, o.position as organizer_position, e.title, e.short, e.starts_on, e.ends_on,
  e.time_text, e.location, e.theme, e.highlight, e.registration_until, e.link, e.attendance, e.notes, e.created_by,
  coalesce((select array_agg(s.section_id) from public.task_event_sections s where s.event_id = e.id), '{}') as section_ids
from public.task_events e
join public.task_plans p on p.id = e.plan_id
join public.task_organizers o on o.id = e.organizer_id;
grant select on public.task_event_rows to authenticated;

-- Permissões ------------------------------------------------------------------------------------------------------------

do $$
declare fn text;
begin
  foreach fn in array array['tasks_adults(uuid)', 'task_responsibles_json(uuid)', 'tasks_my_associate(uuid)', 'tasks_my_areas(uuid)', 'task_is_mine(uuid)',
    'task_plan_save(uuid,uuid,integer,text,date,text,text)', 'task_plan_month_save(uuid,date,uuid,text,text)',
    'task_organizer_save(uuid,uuid,text,text,boolean)', 'task_organizer_delete(uuid)',
    'task_area_save(uuid,uuid,text,text,text,uuid[])', 'task_area_delete(uuid)',
    'task_space_save(uuid,uuid,text,boolean)', 'task_space_delete(uuid)', 'tasks_order(uuid,text,uuid[])',
    'task_event_save(uuid,uuid,uuid,uuid,text,text,date,date,text,text,text,boolean,date,text,boolean,text,uuid[])',
    'task_event_delete(uuid)',
    'task_save(uuid,uuid,uuid,public.task_kind,public.task_cadence,text,text,uuid,date,date,text,smallint[],uuid[],integer,text,jsonb,jsonb)',
    'task_delete(uuid)', 'task_check_set(uuid,date,uuid,text,date,text)', 'task_attendance_set(uuid,uuid,text,text)',
    'task_booking_save(uuid,uuid,uuid,date,time,time,uuid,uuid,uuid,text)', 'task_booking_set_status(uuid,text)',
    'task_booking_delete(uuid)', 'task_alert_prefs_save(uuid,text,integer)'] loop
    execute format('revoke all on function public.%s from public', fn);
    execute format('grant execute on function public.%s to authenticated', fn);
  end loop;
  foreach fn in array array['tasks_audit(uuid,text,text,uuid,jsonb)', 'task_for_edit(uuid)', 'task_event_for_edit(uuid)',
    'tasks_require_manage(uuid)', 'tasks_section_of_group(uuid,uuid)', 'tasks_seed(uuid)', 'tasks_section_area()',
    'task_event_snapshot(uuid)', 'task_snapshot(uuid)', 'task_booking_guard()'] loop
    execute format('revoke all on function public.%s from public', fn);
  end loop;
end;
$$;
