-- pgTAP: permissões por escopo (docs/permissoes.md): lista por pessoa, `has_permission`, importação,
-- Controle de dados e a leitura das fichas só da própria seção. Rode com `npm run test:db`.
begin;
select plan(37);
\ir _fixture.psql

-- "Chefe": sem módulo nenhum; escotista da Tropa.
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.chefe.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a4') \gset

create function pg_temp.has(p_user text, p_code text) returns boolean language sql as $$
  select exists (select 1 from public.membership_permissions
    where user_id = ('00000000-0000-0000-0000-00000000' || p_user)::uuid and permission = p_code)
$$;

select is((select count(*)::int from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a1'),
  (select count(*)::int - 1 from public.permissions), 'quem cria o grupo: todas, menos a da própria seção');
select is((select count(*)::int from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a4'), 0,
  'entrar no grupo não dá permissão nenhuma');

-- ================================================================ ninguém dá permissão a si, e um grupo não vê o outro
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select ok(public.has_permission(:'gid_a', 'associados:ver-lista'), 'has_permission: tem');
select ok(not public.has_permission(:'gid_a', 'dados:importar'), 'has_permission: não tem');
select throws_ok(format($$insert into public.membership_permissions values (%L, auth.uid(), 'dados:importar')$$, :'gid_a'),
  '42501', null, 'não grava direto na lista');
select throws_ok('delete from public.membership_permissions', '42501', null, 'não apaga direto da lista');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select ok(not public.has_permission(:'gid_a', 'associados:ver-lista'), 'outro grupo: não tem');
select is((select count(*)::int from public.membership_permissions where group_id = :'gid_a'), 0, 'outro grupo: não lê a lista');

-- ================================================================ importar
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"secoes","rows":[]}]')$$, :'gid_a'),
  'sem_permissao_para_importar_dados', 'consulta não importa');
select tests.logout() \gset
delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a2' and permission = 'dados:importar';
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"secoes","rows":[]}]')$$, :'gid_a'),
  'sem_permissao_para_importar_dados', 'editor sem a permissão também não');
select tests.logout() \gset
insert into public.membership_permissions values (:'gid_a', '00000000-0000-0000-0000-00000000f0a3', 'dados:importar');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"secoes","rows":[{"line":2,"branch":"lobinho","section":"X"}]}]')$$, :'gid_a'),
  'sem_permissao_para_importar_no_associados', 'a permissão sozinha não basta: precisa poder gravar no módulo');

-- ================================================================ Controle de dados pelo Colaborador
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Permissões') as tropa \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Permissões') as alcateia \gset
select public.associates_create(:'gid_a', 'Chefe Permissões', 'adulto', null, null, null, null, null, null) as chefe \gset
select public.associates_create(:'gid_a', 'Jovem da Tropa', 'escoteiro', :'tropa', null, '2014-05-10', null, null, null) as jovem_tropa \gset
select public.associates_create(:'gid_a', 'Jovem da Alcateia', 'lobinho', :'alcateia', null, '2018-05-10', null, null, null) as jovem_alcateia \gset
select public.associates_add_function(:'chefe', 'escotista', null, current_date - 30, :'tropa') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'chefe') \gset
select public.associates_seed_control_items(:'gid_a') \gset
select tests.logout() \gset
select id as item from public.control_items i where group_id = :'gid_a' and public.control_item_applies(i.id, 'jovem') order by id limit 1 \gset
select tests.level('00000000-0000-0000-0000-00000000f0a3', 'associates', 'contributor') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select lives_ok(format($$select public.control_status_set(%L, %L, 'pendente', null, null, null)$$, :'jovem_tropa', :'item'), 'colaborador marca o item');
select lives_ok(format($$select public.control_status_clear(%L, %L)$$, :'jovem_tropa', :'item'), 'colaborador limpa o item');
select tests.logout() \gset
select tests.level('00000000-0000-0000-0000-00000000f0a3', 'associates', 'viewer') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.control_status_set(%L, %L, 'pendente', null, null, null)$$, :'jovem_tropa', :'item'),
  'associado_nao_encontrado_ou_sem_permissao', 'consulta não marca');

-- ================================================================ só a própria seção
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select count(*)::int from public.associates), 0, 'escotista sem a permissão: nenhuma ficha');
select tests.logout() \gset
insert into public.membership_permissions values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'associados:ver-minha-secao');
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select array_agg(id) from public.associates), array[:'jovem_tropa'::uuid], 'com ela: só o jovem da própria seção');
select is((select count(*)::int from public.associate_movements where associate_id <> :'jovem_tropa'), 0, 'movimentações: só as dele');
select is((select count(*)::int from public.control_statuses), 0, 'não abre o Controle de dados');
select is((select count(*)::int from public.ledger_entries), 0, 'não abre o Financeiro');
select throws_like(format($$select public.associates_move(%L, current_date, 'lobinho', %L, null)$$, :'jovem_tropa', :'alcateia'),
  'associado_nao_encontrado_ou_sem_permissao', 'só leitura');
select tests.logout() \gset
update public.associates set active = false where id = :'jovem_tropa';
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select count(*)::int from public.associates), 0, 'jovem desligado sai da lista');
select tests.logout() \gset
update public.associates set active = true where id = :'jovem_tropa';
update public.associate_functions set ended_on = current_date - 1 where associate_id = :'chefe';
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select count(*)::int from public.associates), 0, 'função encerrada: perde o acesso');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.associates where id in (:'jovem_tropa', :'jovem_alcateia')), 2, 'quem lê o Associados continua vendo todos');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.associates where group_id = :'gid_a'), 0, 'outro grupo não vê');

-- ================================================================ ajustar por pessoa (admin_set_permissions)
create function pg_temp.adjust(p_user text, p_grant text[], p_revoke text[] default '{}') returns text language sql as $$
  select format('select public.admin_set_permissions(%L, %L, %L, %L)', current_setting('test.gid_a'),
    '00000000-0000-0000-0000-00000000' || p_user, p_grant, p_revoke)
$$;
select set_config('test.gid_a', :'gid_a', true) \gset
select tests.logout() \gset
select tests.level('00000000-0000-0000-0000-00000000f0a3', 'finance', 'viewer') \gset
select tests.level('00000000-0000-0000-0000-00000000f0a3', 'associates', 'viewer') \gset
delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a3' and permission in ('dados:importar', 'dados:exportar');

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_ok(pg_temp.adjust('f0a2', '{usuarios:gerenciar}'), 'sem_permissao_para_ajustar_permissoes', 'editor não dá permissão a si');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_ok(pg_temp.adjust('f0a3', '{dados:exportar}'), 'sem_permissao_para_ajustar_permissoes', 'administrador de outro grupo não ajusta');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(pg_temp.adjust('f0b1', '{dados:exportar}'), 'usuario_nao_encontrado_no_grupo', 'pessoa de outro grupo');
select throws_ok(pg_temp.adjust('f0a3', '{nao:existe}'), 'permissao_desconhecida', 'permissão desconhecida');
select throws_ok(pg_temp.adjust('f0a3', '{dados:importar}'), 'falta_a_permissao_que_esta_exige', 'lista incompleta é recusada');
select throws_ok(pg_temp.adjust('f0a4', '{controle:editar}'), 'falta_a_permissao_que_esta_exige', 'sem o módulo não marca o controle');
select throws_ok(pg_temp.adjust('f0a1', '{}', '{usuarios:gerenciar}'), 'voce_nao_pode_tirar_de_si_a_permissao_de_ajustar', 'não tira de si');
select ok(public.admin_set_permissions(:'gid_a', '00000000-0000-0000-0000-00000000f0a3', '{controle:editar,dados:exportar}', '{}'), 'consulta ganha controle e exportação');
select ok(not public.admin_set_permissions(:'gid_a', '00000000-0000-0000-0000-00000000f0a3', '{dados:exportar}', '{}'), 'repetir não muda nada');
select ok(public.admin_set_permissions(:'gid_a', '00000000-0000-0000-0000-00000000f0a2', '{}', '{dados:exportar,dados:importar}'), 'editor perde exportação e importação');
select tests.logout() \gset
select is((select details from public.audit_events where action = 'user.permissions_changed' and entity_id = '00000000-0000-0000-0000-00000000f0a3'),
  '{"granted": ["controle:editar", "dados:exportar"], "revoked": []}'::jsonb, 'auditoria: o que ganhou e perdeu, uma vez');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select lives_ok(format($$select public.control_status_set(%L, %L, 'pendente', null, null, null)$$, :'jovem_tropa', :'item'), 'consulta com a permissão marca o controle');
select tests.logout() \gset
insert into public.membership_permissions values (:'gid_a', '00000000-0000-0000-0000-00000000f0a2', 'usuarios:gerenciar');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select ok((select count(*) > 0 from public.group_users(:'gid_a')), 'quem ajusta permissões lê a lista de usuários');
select tests.logout() \gset

select * from finish();
rollback;
