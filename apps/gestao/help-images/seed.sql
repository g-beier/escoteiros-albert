-- Dados das imagens da Ajuda: tudo inventado (nunca nomes das planilhas do grupo). Banco descartável `geas_ajuda`, criado
-- e apagado por run.mjs; "hoje" é 14 de abril de 2027 (TODAY em run.mjs).
-- numa transação só, now() empata e a ordem das ações mudaria a cada geração
alter table public.tasks alter column created_at set default clock_timestamp();

do $$
declare
  g uuid; plan uuid; lobos uuid; tropa uuid; senior uuid;
  marina uuid; rafael uuid; ev uuid; t uuid;
  org jsonb; area jsonb;
begin
  insert into auth.users(email) values ('editora@example.org'), ('chefe@example.org');
  g := public.admin_bootstrap_group('editora@example.org', 'Grupo Escoteiro Exemplo');

  insert into public.sections(group_id, name, branch) values (g, 'Alcateia', 'lobinho') returning id into lobos;
  insert into public.sections(group_id, name, branch) values (g, 'Tropa Escoteira', 'escoteiro') returning id into tropa;
  insert into public.sections(group_id, name, branch) values (g, 'Tropa Sênior', 'senior') returning id into senior;
  insert into public.associates(group_id, name, nickname, branch, joined_on)
    values (g, 'Marina Prado', 'Marina', 'adulto', '2020-03-01') returning id into marina;
  insert into public.associates(group_id, name, nickname, branch, joined_on)
    values (g, 'Rafael Nunes', 'Rafael', 'adulto', '2021-03-01') returning id into rafael;
  insert into public.associate_functions(group_id, associate_id, kind, section_id, started_on) values
    (g, marina, 'escotista', tropa, '2020-03-01'), (g, rafael, 'escotista', lobos, '2021-03-01');
  update public.memberships set associate_id = marina where group_id = g;
  insert into public.memberships(group_id, user_id, associate_id)
    select g, id, rafael from auth.users where email = 'chefe@example.org';

  select jsonb_object_agg(short, id) into org from public.task_organizers where group_id = g;
  select jsonb_object_agg(short, id) into area from public.task_areas where group_id = g and section_id is null;
  update public.task_areas set color = 'amarelo' where section_id = lobos;
  update public.task_areas set color = 'verde' where section_id = tropa;
  update public.task_areas set color = 'grena' where section_id = senior;
  update public.task_areas set color = 'laranja' where group_id = g and short = 'DA';

  insert into public.task_plans(group_id, year, title, starts_on, status)
    values (g, 2027, 'Programa de Grupo 2027', '2027-01-01', 'em_execucao') returning id into plan;
  insert into public.task_plan_months(plan_id, group_id, month, service_section_id, super_saturday) values
    (plan, g, '2027-04-01', tropa, '2027-04-17'), (plan, g, '2027-05-01', lobos, '2027-05-15')
    on conflict (plan_id, month) do update
      set service_section_id = excluded.service_section_id, super_saturday = excluded.super_saturday;
  insert into public.task_plan_saturdays(plan_id, group_id, saturday, place) values
    (plan, g, '2027-04-10', 'sede'), (plan, g, '2027-04-17', 'sede'), (plan, g, '2027-04-24', 'extrassede'),
    (plan, g, '2027-05-01', 'extrassede'), (plan, g, '2027-05-08', 'adultos'), (plan, g, '2027-05-15', 'sede');

  -- eventos com a preparação acompanhada
  insert into public.task_events(group_id, plan_id, organizer_id, title, short, starts_on, ends_on, time_text, location, theme, color)
    values (g, plan, (org->>'GEAS')::uuid, 'Acampamento de Outono', 'Acampamento', '2027-05-01', '2027-05-02', '9h às 16h',
      'Parque das Araucárias', 'Água e floresta', 'verde') returning id into ev;
  insert into public.tasks(group_id, plan_id, kind, cadence, title, event_id, starts_on, due_on)
    values (g, plan, 'evento', 'mensal', 'Acampamento de Outono', ev, '2027-03-01', '2027-05-02') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DME')::uuid);
  insert into public.task_checks(task_id, group_id, period, value, note) values (t, g, '2027-03-01', 'ok', 'Local reservado');
  insert into public.task_origins(task_id, group_id, kind, label) values (t, g, 'calendario', null);

  insert into public.task_events(group_id, plan_id, organizer_id, title, short, starts_on, pending_fields, color)
    values (g, plan, (org->>'GEAS')::uuid, 'Festa da família', 'Festa da família', '2027-04-24', '{data}', 'lilas') returning id into ev;
  insert into public.tasks(group_id, plan_id, kind, cadence, title, event_id, starts_on, due_on)
    values (g, plan, 'evento', 'mensal', 'Festa da família', ev, '2027-04-01', '2027-04-24') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DA')::uuid);

  insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, color) values
    (g, plan, (org->>'GEAS')::uuid, 'Passagem de ramo', '2027-04-17', 'azul');
  insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on) values
    (g, plan, (org->>'Distr.')::uuid, 'Reunião distrital', '2027-04-24'),
    (g, plan, (org->>'Reg.')::uuid, 'Assembleia Regional', '2027-05-15');
  insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, holiday) values
    (g, plan, (org->>'Datas')::uuid, 'Dia do Trabalho', '2027-05-01', true),
    (g, plan, (org->>'Datas')::uuid, 'Dia do Escoteiro', '2027-04-23', false);

  -- ações do mês: feita, em andamento e atrasada
  insert into public.tasks(group_id, plan_id, kind, cadence, title, due_on, due_kind)
    values (g, plan, 'mes', 'unica', 'Conferir as fichas médicas', '2027-04-30', 'mes') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DA')::uuid);
  insert into public.tasks(group_id, plan_id, kind, cadence, title, due_on, due_kind)
    values (g, plan, 'mes', 'unica', 'Divulgar o acampamento às famílias', '2027-04-30', 'mes') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) select t, g, id from public.task_areas where group_id = g and short = 'Comunicação';
  insert into public.tasks(group_id, plan_id, kind, cadence, title, due_on, due_kind)
    values (g, plan, 'mes', 'unica', 'Reunir os pais dos novos jovens', '2027-04-30', 'mes') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DME')::uuid);
  insert into public.task_checks(task_id, group_id, value, done_on) values (t, g, 'ok', '2027-04-10');
  insert into public.tasks(group_id, plan_id, kind, cadence, title, due_on, due_kind)
    values (g, plan, 'mes', 'unica', 'Revisar o material de campo', '2027-03-31', 'mes') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DA')::uuid);
  insert into public.tasks(group_id, plan_id, kind, cadence, title, due_on, due_kind)
    values (g, plan, 'mes', 'unica', 'Apresentar as contas do trimestre', '2027-05-31', 'mes') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DF')::uuid);

  insert into public.tasks(group_id, plan_id, kind, cadence, title, months)
    values (g, plan, 'continua', 'continua', 'Reunião mensal da Diretoria', '{1,2,3,4,5,6}') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DA')::uuid);
  insert into public.task_checks(task_id, group_id, period, value, done_on) values
    (t, g, '2027-01-01', 'ok', '2027-01-12'), (t, g, '2027-02-01', 'ok', '2027-02-09');
  insert into public.tasks(group_id, plan_id, kind, cadence, title, months)
    values (g, plan, 'sem_data', 'unica', 'Orçar as camisetas do grupo', '{2,3,4,5}') returning id into t;
  insert into public.task_responsibles(task_id, group_id, area_id) values (t, g, (area->>'DA')::uuid);

  -- reservas de 17 de abril
  update public.task_spaces set request_url = 'https://example.org/pedido' where group_id = g and needs_request;
  insert into public.task_space_bookings(group_id, space_id, booked_on, starts_at, ends_at, section_id, status)
    select g, s.id, '2027-04-17', b.starts_at, b.ends_at, b.section_id, b.status
    from (values ('Quadra', time '14:00', time '15:30', tropa, 'confirmado'), ('Saguão', time '14:30', time '16:00', senior, 'confirmado'),
      ('Sala dos confirmandos', time '15:00', time '16:00', tropa, 'pedido')) b(space, starts_at, ends_at, section_id, status)
    join public.task_spaces s on s.group_id = g and s.name = b.space;
end $$;
