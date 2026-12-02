-- pgTAP: módulo Ações (031–033). Papel próprio (`tasks_role`); Colaborador cria ações e marca o acompanhamento só das
-- que ele ou uma área dele responde (pelo associado ligado ao acesso); presença só a própria; reserva sem sobreposição;
-- Consulta só lê; outro grupo não vê nada. Rode com `npm run test:db`.
begin;
select plan(46);
\ir _fixture.psql

-- Chefe: Colaborador nas Ações, ligado a um adulto escotista da Tropa.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0a4', 'rls.chefe.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a5', 'rls.outro.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role) values
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'none', 'contributor'),
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'contributor');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.tasks_role_of(:'gid_a')::text, 'admin', 'quem criou o grupo administra as Ações');
select ok((select count(*) from public.task_organizers where group_id = :'gid_a') >= 9, 'órgãos semeados');
select ok(exists(select 1 from public.task_areas where group_id = :'gid_a' and short = 'DME'), 'área DME semeada');
select ok((select count(*) from public.planning_indicators where merged_into is null) = 116, 'catálogo de indicadores');
select is((select merged_into from public.planning_indicators where code = '070'), '069', 'código antigo vira apelido');

select public.create_section(:'gid_a', 'escoteiro', 'Tropa Ações') as tropa \gset
select ok(exists(select 1 from public.task_areas where section_id = :'tropa'), 'seção nova vira área');
select id as area_tropa from public.task_areas where section_id = :'tropa' \gset
select id as area_dme from public.task_areas where group_id = :'gid_a' and short = 'DME' \gset
select public.associates_create(:'gid_a', 'Chefe Ações', 'adulto', null, null, null, null, null, null) as chefe \gset
select public.associates_create(:'gid_a', 'Outro Ações', 'adulto', null, null, null, null, null, null) as outro \gset
select public.associates_add_function(:'chefe', 'escotista', null, current_date - 30, :'tropa') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'chefe') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a5', :'outro') \gset

select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-15', 'em_execucao', null) as plano \gset
select is((select starts_on from public.task_plans where id = :'plano'), '2026-11-01'::date, 'plano começa no 1º do mês');
select throws_like(format($$select public.task_plan_save(%L, null, 2027, null, '2026-11-01', null, null)$$, :'gid_a'),
  'Já existe o plano%', 'um plano por ano');
select id as org_geas from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset

select public.task_event_save(:'gid_a', null, :'plano', :'org_geas', 'Acampamento Geral de Grupo', 'AGG', '2027-05-01',
  '2027-05-02', null, null, null, true, null, null, true, null, array[:'tropa']::uuid[]) as agg \gset
select is((select ends_on from public.task_events where id = :'agg'), '2027-05-02'::date, 'evento de dois dias');

-- Ação da Tropa (área), da DME e contínua.
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Preparação do AGG', null, :'agg', '2027-02-01',
  '2027-05-01', null, null, null, 15, null, jsonb_build_array(jsonb_build_object('area_id', :'area_tropa')),
  '[{"kind": "calendario"}, {"kind": "indicador", "code": "059"}]') as prep \gset
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Avaliação da Pastelada', null, null, null,
  '2027-05-10', 'Até 10.5', null, null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'area_dme')),
  '[{"kind": "documento", "label": "Doc01"}]', p_due_kind => 'ate') as pastel \gset
select public.task_save(:'gid_a', null, :'plano', 'continua', 'continua', 'Comprovantes digitalizados', null, null, null,
  null, null, '{3,4,5}'::smallint[], null, null, null, jsonb_build_array(jsonb_build_object('associate_id', :'chefe')), '[]') as cont \gset
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Sem responsável', null, null, null,
  null, null, null, null, null, null, '[]', '[]')$$, :'gid_a', :'plano'), 'Escolha pelo menos um responsável%', 'responsável obrigatório');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Origem ruim', null, null, null,
  null, null, null, null, null, null, %L, '[{"kind": "indicador", "code": "999"}]')$$, :'gid_a', :'plano',
  jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))), 'Indicador 999%', 'indicador precisa existir');
select throws_like(format($$select public.task_save(%L, null, %L, 'evento', 'mensal', 'Sem evento', null, null, null,
  null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'plano', jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))),
  'Escolha o evento%', 'ação do evento pede evento');
select is((select jsonb_array_length(origins) from public.task_rows where id = :'prep'), 2, 'origens na visão');
select is((select responsibles->0->>'label' from public.task_rows where id = :'prep'), left('Tropa Ações', 16), 'responsável pela sigla');

-- ================================================================ chefe (Colaborador, escotista da Tropa)
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select ok(:'area_tropa'::uuid = any(public.tasks_my_areas(:'gid_a')), 'escotista está na área da seção');
select ok((select mine from public.task_rows where id = :'prep'), 'a preparação é dele');
select ok(not (select mine from public.task_rows where id = :'pastel'), 'a da DME não é');
select lives_ok(format($$select public.task_check_set(%L, '2027-02-14', null, 'ok', null, 'Local visitado')$$, :'prep'),
  'marca o mês da sua ação');
select is((select period from public.task_checks where task_id = :'prep'), '2027-02-01'::date, 'período = mês');
select lives_ok(format($$select public.task_check_set(%L, '2027-02-20', null, 'nao', null, null)$$, :'prep'),
  'remarca o mesmo mês');
select is((select count(*)::int from public.task_checks where task_id = :'prep'), 1, 'uma marca por mês');
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'pastel'),
  'Só quem responde%', 'não marca ação de outra área');
select throws_like(format($$select public.task_check_set(%L, '2027-06-01', null, 'ok', null, null)$$, :'cont'),
  '%nesse mês%', 'contínua só nos meses marcados');
select throws_like(format($$select public.task_save(%L, %L, %L, 'sem_data', 'unica', 'Mudada', null, null, null, null, null,
  null, null, null, null, %L, '[]')$$, :'gid_a', :'pastel', :'plano', jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))),
  'Só quem responde%', 'não edita ação alheia');
select lives_ok(format($$select public.task_attendance_set(%L, %L, 'sim', null)$$, :'agg', :'chefe'), 'responde a própria presença');
select throws_like(format($$select public.task_attendance_set(%L, %L, 'nao', null)$$, :'agg', :'outro'),
  'Você só responde%', 'não responde pelos outros');
select ok((select count(*) from public.tasks_adults(:'gid_a')) >= 2, 'lê os adultos pelas Ações');
select is((select count(*)::int from public.associates), 0, 'sem Associados, não lê associates');

select id as quadra from public.task_spaces where group_id = :'gid_a' and name = 'Quadra' \gset
select public.task_booking_save(:'gid_a', null, :'quadra', '2027-05-08', '14:30', '15:45', null, :'tropa', null, null) as reserva \gset
select is((select status from public.task_space_bookings where id = :'reserva'), 'pedido', 'Colaborador pede a reserva');
select throws_like(format($$select public.task_booking_save(%L, null, %L, '2027-05-08', '15:00', '16:00', null, null, null, null)$$,
  :'gid_a', :'quadra'), 'O espaço já está reservado%', 'sem sobreposição');
select lives_ok(format($$select public.task_booking_save(%L, null, %L, '2027-05-08', '15:45', '16:30', null, null, null, null)$$,
  :'gid_a', :'quadra'), 'horário encostado vale');
select throws_like(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'reserva'), 'Só Editores%', 'Colaborador não confirma');

-- ================================================================ consulta (Ações: Consulta pela migration? não: inserido sem papel)
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is(public.tasks_role_of(:'gid_a')::text, 'none', 'membro inserido sem papel nas Ações fica sem acesso');
select is((select count(*)::int from public.tasks), 0, 'sem acesso não lê ações');
select is((select count(*)::int from public.tasks_adults(:'gid_a')), 0, 'nem os adultos');

-- ================================================================ outro grupo
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.task_rows where group_id = :'gid_a'), 0, 'outro grupo não vê as ações');
select throws_like(format($$select public.task_check_set(%L, '2027-03-01', null, 'ok', null, null)$$, :'cont'),
  'Ação não encontrada%', 'outro grupo não marca');

-- ================================================================ admin
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select lives_ok(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'reserva'), 'Editor confirma');
select ok(exists(select 1 from public.audit_events where entity_id = :'prep' and action = 'task.checked'), 'marca auditada');
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Reservar ônibus', null, :'agg', null,
  '2027-04-20', null, null, null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'area_dme')), '[]', p_due_kind => 'ate') as onibus \gset
select throws_like(format($$select public.task_event_delete(%L)$$, :'agg'),
  'Há ações ligadas a este evento: “Reservar ônibus”%', 'não apaga evento com outras ações ligadas');
select is((select count(*)::int from public.tasks where id = :'onibus'), 1, 'a outra ação fica');
select lives_ok(format($$select public.task_delete(%L)$$, :'onibus'), 'exclui a outra ação');
select lives_ok(format($$select public.task_event_delete(%L)$$, :'agg'), 'apaga o evento');
select ok(exists(select 1 from public.audit_events where entity_id = :'prep' and action = 'task.deleted'),
  'exclusão da ação do evento auditada');
select is((select count(*)::int from public.tasks where id = :'prep'), 0, 'e a preparação dele');

select tests.logout();
select lives_ok(format($$delete from public.task_plans where id = %L$$, :'plano'), 'apagar o plano leva eventos e ações em cascata');

select * from finish();
rollback;
