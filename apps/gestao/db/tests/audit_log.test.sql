-- pgTAP: histórico de alterações por módulo (067). Quem lê o histórico de cada módulo (Editor ou mais dele),
-- módulo de cada ação, nomes dos registros e de quem fez, filtros e páginas.
-- Rode com `npm run test:db`.
begin;
select plan(18);
\ir _fixture.psql

-- Módulo de cada ação ---------------------------------------------------------------------------
select is(public.audit_module('fee.recorded'), 'financeiro', 'mensalidade é do Financeiro (mesmo com entidade associado)');
select is(public.audit_module('control_status.set'), 'associados', 'situação do controle é do Associados');
select is(public.audit_module('inventory.baixa'), 'inventario', 'baixa é do Inventário');
select is(public.audit_module('tasks.reviewed'), 'acoes', 'revisão das ações é das Ações');
select is(public.audit_module('user.invited'), 'geral', 'usuários ficam no geral');

-- Um evento de cada módulo no grupo A --------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.control_item_create(:'gid_a', 'Item do histórico', 'canal', 'comunicacao', '[{"audience":"adulto"}]', null, false) as item \gset
select public.control_item_place(:'item', 1, 'financeira');
select tests.logout() \gset
insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details) values
  (:'gid_a', null, 'inventory.edicao', 'inventory_material', null, '{"name":"Lona"}'),
  (:'gid_a', null, 'task.created', 'task', null, '{"after":{"title":"Ação apagada"}}');

-- Editor do Financeiro e do Associados (sem Inventário nem Ações) ---------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select ok((select count(*) from public.audit_events where group_id = :'gid_a' and public.audit_module(action) = 'associados') > 0,
  'Editor lê o histórico do Associados');
select is((select count(*)::int from public.audit_events where group_id = :'gid_a' and public.audit_module(action) in ('inventario', 'acoes', 'geral')), 0,
  'não lê Inventário, Ações nem o geral');
select is((select count(*)::int from public.audit_log(:'gid_a', 'inventario')), 0, 'audit_log do Inventário vem vazio');
select is((select entity_label || '|' || entity_live || '|' || actor_label from public.audit_log(:'gid_a', 'associados', p_entity_id => :'item') where action = 'control_item.placed'),
  'Item do histórico|true|rls.admin.a@escoteirosalbert.com.br', 'nome atual do registro e e-mail de quem fez');
select is((select details->>'to_directorate' from public.audit_log(:'gid_a', 'associados', p_entity_id => :'item') where action = 'control_item.placed'),
  'financeira', 'diretoria de destino gravada');
select is((select count(*)::int from public.audit_log(:'gid_a', 'associados', p_entity_type => 'control_item', p_entity_id => :'item')), 2,
  'filtro por registro');
select is((select count(*)::int from public.audit_log(:'gid_a', 'associados', p_to => current_date - 1)), 0, 'filtro por período');
select is((select count(*)::int from public.audit_log(:'gid_a', 'associados', p_limit => 1)), 1, 'página com limite');
select ok((select min(id) from public.audit_log(:'gid_a', 'associados', p_before => (select max(id) from public.audit_events))) < (select max(id) from public.audit_events),
  'página seguinte começa antes do id dado');
select is((select actor_label from public.audit_actors(:'gid_a', 'associados') limit 1), 'rls.admin.a@escoteirosalbert.com.br', 'quem aparece no filtro');
select tests.logout() \gset

-- Consulta não lê; admin lê nome gravado de registro sem tabela -------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.audit_log(:'gid_a', 'associados')), 0, 'Consulta não lê o histórico');
select tests.logout() \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is((select entity_label || '|' || entity_live from public.audit_log(:'gid_a', 'acoes') where action = 'task.created' and entity_id is null),
  'Ação apagada|false', 'registro apagado: nome gravado no evento');
select is((select count(*)::int from public.audit_log(:'gid_b', 'associados')), 0, 'outro grupo: nada');
select tests.logout() \gset

select * from finish();
rollback;
