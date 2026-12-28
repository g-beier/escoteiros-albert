-- pgTAP: cada permissão das Ações, dos espaços e da presença, com ela e sem ela (docs/permissoes.md, etapa 3).
-- `pg_temp.only` deixa a pessoa só com a lista dada; os níveis não contam. Rode com `npm run test:db`.
begin;
select plan(36);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.pessoa.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'none', 'none');
select set_config('test.gid_a', :'gid_a', true) \gset

create function pg_temp.only(variadic p_codes text[]) returns void language plpgsql as $$
begin
  perform tests.logout();
  delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a4';
  insert into public.membership_permissions
  select current_setting('test.gid_a')::uuid, '00000000-0000-0000-0000-00000000f0a4', code from unnest(p_codes) code;
  perform tests.login('00000000-0000-0000-0000-00000000f0a4');
end $$;

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Pessoa Permissões', 'adulto', null, null, null, null, null, null) as pessoa \gset
select public.associates_create(:'gid_a', 'Outra Permissões', 'adulto', null, null, null, null, null, null) as outra \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Permissões') as alcateia \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'pessoa') \gset
select public.task_plan_save(:'gid_a', null, extract(year from current_date)::int + 1, null,
  (date_trunc('year', current_date) - interval '2 months')::date, 'em_execucao', null) as plano \gset
select id as orgao from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
\set resp_pessoa '''[{"associate_id": "' :pessoa '"}]'''
\set resp_outra '''[{"associate_id": "' :outra '"}]'''
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Da pessoa', null, null, null, null, null, null, null, null, null,
  :resp_pessoa::jsonb, '[]') as minha \gset
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'De outra', null, null, null, null, null, null, null, null, null,
  :resp_outra::jsonb, '[]') as alheia \gset
select public.task_event_save(:'gid_a', null, :'plano', :'orgao', 'Evento alheio', null, current_date - 5, null, null, null, null,
  null, null, null, '{}') as evento \gset
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Evento alheio', null, :'evento',
  (date_trunc('month', current_date) - interval '1 month')::date, null, null, null, null, null, null, :resp_outra::jsonb, '[]') as acao_evento \gset
select (current_date + 13 - extract(dow from current_date)::int)::text as sabado,
  (current_date - 1 - extract(dow from current_date)::int)::text as passado \gset
select public.task_space_save(:'gid_a', null, 'Espaço Permissões', true, null) as espaco \gset
select public.task_booking_save(:'gid_a', null, :'espaco', :'sabado', '14:00', '15:00', null, :'alcateia', null, null) as reserva \gset
select tests.logout() \gset

select pg_temp.only(variadic '{}') \gset
select is((select count(*)::int from public.tasks), 0, 'sem acoes:ver: nenhuma ação');

select pg_temp.only('acoes:ver') \gset
select is((select count(*)::int from public.tasks), 3, 'acoes:ver: lê as ações');

select pg_temp.only('acoes:ver') \gset
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'minha'),
  'so_quem_responde%', 'só ver: não marca nem a sua');

select pg_temp.only('acoes:ver', 'acoes:marcar-minhas') \gset
select lives_ok(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'minha'), 'marcar-minhas: marca a sua');

select pg_temp.only('acoes:ver', 'acoes:marcar-minhas') \gset
select is((select review_status from public.task_checks where task_id = :'minha'), 'para_revisar', 'sem revisar-acoes: a marca fica para revisar');

select pg_temp.only('acoes:ver', 'acoes:marcar-minhas') \gset
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'alheia'),
  'so_quem_responde%', 'marcar-minhas: não marca a de outra pessoa');

select pg_temp.only('acoes:ver', 'acoes:marcar-minhas', 'acoes:marcar-todas') \gset
select lives_ok(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'alheia'), 'marcar-todas: marca a de outra pessoa');

select pg_temp.only('acoes:ver', 'acoes:marcar-minhas') \gset
select throws_like(format($$select public.task_event_outcome_set(%L, 'realizado')$$, :'evento'),
  'so_quem_responde%', 'marcar-minhas: não confirma evento alheio');

select pg_temp.only('acoes:ver', 'acoes:marcar-minhas', 'acoes:marcar-todas') \gset
select lives_ok(format($$select public.task_event_outcome_set(%L, 'realizado')$$, :'evento'), 'marcar-todas: confirma o evento');

select pg_temp.only('acoes:ver', 'acoes:marcar-minhas') \gset
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Salva', null, null, null, null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'plano', :resp_pessoa),
  'sem_permissao_para_esta_alteracao', 'sem criar: não cria ação');

select pg_temp.only('acoes:ver', 'acoes:criar') \gset
select lives_ok(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Salva', null, null, null, null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'plano', :resp_pessoa), 'criar: cria ação');

select pg_temp.only('acoes:ver', 'acoes:criar') \gset
select is((select review_status from public.tasks where title = 'Salva'), 'para_revisar', 'criar sem revisar: fica para revisar');

select pg_temp.only('acoes:ver', 'acoes:criar') \gset
select lives_ok(format($$select public.task_save(%L, %L, %L, 'sem_data', 'unica', 'Salva', null, null, null, null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'minha', :'plano', :resp_pessoa), 'criar: muda a que responde');

select pg_temp.only('acoes:ver', 'acoes:criar') \gset
select throws_like(format($$select public.task_save(%L, %L, %L, 'sem_data', 'unica', 'Salva', null, null, null, null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'alheia', :'plano', :resp_outra),
  'so_quem_responde%', 'criar: não muda a alheia');

select pg_temp.only('acoes:ver', 'acoes:criar', 'acoes:editar-acoes') \gset
select lives_ok(format($$select public.task_save(%L, %L, %L, 'sem_data', 'unica', 'Salva', null, null, null, null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'alheia', :'plano', :resp_outra), 'editar-acoes: muda a alheia');

select pg_temp.only('acoes:ver', 'acoes:criar', 'acoes:editar-acoes') \gset
select throws_like(format($$select public.task_event_save(%L, %L, %L, %L, 'Evento mudado', null, current_date - 5, null, null, null, null, null, null, null, '{}')$$, :'gid_a', :'evento', :'plano', :'orgao'),
  'so_quem_criou%', 'editar-acoes: não muda evento alheio');

select pg_temp.only('acoes:ver', 'acoes:criar', 'acoes:editar-eventos') \gset
select lives_ok(format($$select public.task_event_save(%L, %L, %L, %L, 'Evento mudado', null, current_date - 5, null, null, null, null, null, null, null, '{}')$$, :'gid_a', :'evento', :'plano', :'orgao'), 'editar-eventos: muda evento alheio');

select pg_temp.only('acoes:ver', 'acoes:criar', 'acoes:editar-eventos') \gset
select lives_ok(format($$select public.task_color_set(%L, null)$$, :'acao_evento'), 'editar-eventos: muda a ação do evento');

select pg_temp.only('acoes:ver', 'acoes:criar', 'acoes:editar-eventos') \gset
select throws_like(format($$select public.task_delete(%L)$$, :'alheia'),
  'so_quem_responde%', 'editar-eventos: não exclui outra ação');

select pg_temp.only('acoes:ver', 'acoes:criar', 'acoes:editar-acoes') \gset
select throws_like(format($$select public.tasks_review(%L, array[%L]::uuid[], null, null)$$, :'gid_a', :'minha'),
  'so_um_editor_das_acoes_revisa', 'sem revisar-acoes: não revisa');

select pg_temp.only('acoes:ver', 'acoes:revisar-acoes') \gset
select lives_ok(format($$select public.tasks_review(%L, array[%L]::uuid[], null, null)$$, :'gid_a', :'minha'), 'revisar-acoes: revisa');

select pg_temp.only('acoes:ver', 'acoes:configurar') \gset
select throws_like(format($$select public.task_plan_saturday_place_set(%L, %L, 'sede')$$, :'plano', :'sabado'),
  'so_editores%', 'configurar: não planeja');

select pg_temp.only('acoes:ver', 'acoes:planejar') \gset
select lives_ok(format($$select public.task_plan_saturday_place_set(%L, %L, 'sede')$$, :'plano', :'sabado'), 'planejar: muda o plano');

select pg_temp.only('acoes:ver', 'acoes:planejar') \gset
select throws_like(format($$select public.tasks_order(%L, 'orgaos', array[%L]::uuid[])$$, :'gid_a', :'orgao'),
  'so_editores%', 'planejar: não configura');

select pg_temp.only('acoes:ver', 'acoes:configurar') \gset
select lives_ok(format($$select public.tasks_order(%L, 'orgaos', array[%L]::uuid[])$$, :'gid_a', :'orgao'), 'configurar: ordena os órgãos');

select pg_temp.only('acoes:ver', 'acoes:configurar', 'dados:exportar', 'dados:importar') \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"acoes-espacos","rows":[{"line":2,"id":null,"name":"X","needsRequest":false}]}]')$$, :'gid_a'),
  '%', 'importar pede todas as permissões que a planilha usa');

select pg_temp.only('acoes:ver', 'espacos:confirmar-reservas') \gset
select throws_like(format($$select public.task_booking_save(%L, null, null, %L, '16:00', '17:00', null, %L, null, null)$$, :'gid_a', :'sabado', :'alcateia'),
  'reserva_so_pela_sua_secao', 'sem reservar-para-todos: não reserva por outra seção');

select pg_temp.only('espacos:reservar-para-todos') \gset
select lives_ok(format($$select public.task_booking_save(%L, null, null, %L, '16:00', '17:00', null, %L, null, null)$$, :'gid_a', :'passado', :'alcateia'), 'reservar-para-todos: por qualquer seção, também no passado');

select pg_temp.only('espacos:reservar-para-todos') \gset
select throws_like(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'reserva'),
  'so_editores%', 'reservar não confirma');

select pg_temp.only('espacos:confirmar-reservas') \gset
select lives_ok(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'reserva'), 'confirmar-reservas: confirma');

select pg_temp.only(variadic '{}') \gset
select is((select count(*)::int from public.task_spaces), 0, 'sem permissão: não lê a tabela de espaços');

select pg_temp.only('espacos:configurar') \gset
select is((select count(*)::int from public.task_spaces where id = :'espaco'), 1, 'espacos:configurar: lê os espaços');

select pg_temp.only('espacos:confirmar-reservas') \gset
select throws_like(format($$select public.task_space_save(%L, %L, 'Outro nome', true, null)$$, :'gid_a', :'espaco'),
  'so_editores%', 'confirmar não configura');

select pg_temp.only('espacos:configurar') \gset
select lives_ok(format($$select public.task_space_save(%L, %L, 'Outro nome', true, null)$$, :'gid_a', :'espaco'), 'espacos:configurar: muda o espaço');

select tests.logout() \gset
insert into public.attendance_sessions(group_id, day) values (:'gid_a', current_date + 7) returning id as sessao, date_revision as revisao \gset

select pg_temp.only('acoes:ver') \gset
select throws_like(format($$select public.attendance_forecast_set(%L, %L, %L, %L, 'sim', null)$$, :'gid_a', :'sessao', :'outra', :'revisao'),
  'sem_permissao_previsao', 'sem responder-por-outros: só a própria');

select pg_temp.only('presenca:responder-por-outros') \gset
select lives_ok(format($$select public.attendance_forecast_set(%L, %L, %L, %L, 'sim', null)$$, :'gid_a', :'sessao', :'outra', :'revisao'), 'responder-por-outros: responde por outra pessoa');

select tests.logout() \gset
select * from finish();
rollback;
