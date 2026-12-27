-- pgTAP: permissões por escopo (docs/permissoes.md): lista por pessoa vinda dos níveis, `has_permission`, importação,
-- Controle de dados e a leitura das fichas só da própria seção. Rode com `npm run test:db`.
begin;
select plan(36);
\ir _fixture.psql

-- "Chefe": sem módulo nenhum; escotista da Tropa.
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.chefe.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'none', 'none');

create function pg_temp.has(p_user text, p_code text) returns boolean language sql as $$
  select exists (select 1 from public.membership_permissions
    where user_id = ('00000000-0000-0000-0000-00000000' || p_user)::uuid and permission = p_code)
$$;

-- ================================================================ conversão dos níveis
select is((select count(*)::int from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a1'),
  (select count(*)::int - 1 from public.permissions), 'administrador de tudo: todas, menos a da própria seção');
select ok(pg_temp.has('f0a1', 'usuarios:gerenciar'), 'administrador de tudo gerencia usuários');
select ok(not pg_temp.has('f0a2', 'usuarios:gerenciar'), 'editor não gerencia usuários');
select ok(pg_temp.has('f0a2', 'dados:exportar'), 'editor exporta');
select ok(pg_temp.has('f0a3', 'financeiro:ver-lancamentos'), 'consulta vê lançamentos');
select ok(not pg_temp.has('f0a3', 'mensalidades:ver'), 'consulta não recebe os nomes das mensalidades');
select ok(not pg_temp.has('f0a3', 'dividas:ver-nomes'), 'consulta não recebe os nomes de quem deve');
select ok(not pg_temp.has('f0a3', 'dados:exportar'), 'consulta não exporta');
select is((select count(*)::int from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a4'), 0,
  'sem módulo: nenhuma permissão');
select is((select count(*)::int from public.membership_permissions mp join public.permissions p on p.code = mp.permission,
    unnest(p.requires) needed where not exists (select 1 from public.membership_permissions o
      where o.group_id = mp.group_id and o.user_id = mp.user_id and o.permission = needed)), 0,
  'nenhum nível dá uma permissão sem as que ela exige');

insert into public.membership_permissions values (:'gid_a', '00000000-0000-0000-0000-00000000f0a3', 'associados:ver-minha-secao');
update public.memberships set associates_role = 'contributor' where user_id = '00000000-0000-0000-0000-00000000f0a3';
select ok(pg_temp.has('f0a3', 'controle:editar'), 'subiu de nível: ganha as novas');
update public.memberships set associates_role = 'viewer' where user_id = '00000000-0000-0000-0000-00000000f0a3';
select ok(not pg_temp.has('f0a3', 'controle:editar'), 'desceu de nível: perde as do nível');
select ok(pg_temp.has('f0a3', 'associados:ver-minha-secao'), 'a que não vem de nível fica');

-- ================================================================ ninguém dá permissão a si, e um grupo não vê o outro
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select ok(public.has_permission(:'gid_a', 'associados:ver-lista'), 'has_permission: tem');
select ok(not public.has_permission(:'gid_a', 'dados:importar'), 'has_permission: não tem');
select throws_ok(format($$insert into public.membership_permissions values (%L, auth.uid(), 'dados:importar')$$, :'gid_a'),
  '42501', null, 'não grava direto na lista');
select throws_ok('delete from public.membership_permissions', '42501', null, 'não apaga direto da lista');
select throws_ok($$select public.permissions_of_roles('admin', 'admin', 'admin', 'admin')$$, '42501', null, 'conversão não é chamável');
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
update public.memberships set associates_role = 'contributor' where user_id = '00000000-0000-0000-0000-00000000f0a3';
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select lives_ok(format($$select public.control_status_set(%L, %L, 'pendente', null, null, null)$$, :'jovem_tropa', :'item'), 'colaborador marca o item');
select lives_ok(format($$select public.control_status_clear(%L, %L)$$, :'jovem_tropa', :'item'), 'colaborador limpa o item');
select tests.logout() \gset
update public.memberships set associates_role = 'viewer' where user_id = '00000000-0000-0000-0000-00000000f0a3';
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

select * from finish();
rollback;
