-- pgTAP: cor das divisões (inventory_set_location_color, coluna color na inventory_location_paths). Rode com `npm run test:db`.
begin;
select plan(7);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_location(:'gid_a', null, null, 'Almoxarifado', null) as alm \gset
select public.inventory_save_location(:'gid_a', null, :'alm', 'Estante', null) as est \gset

select lives_ok(format($$select public.inventory_set_location_color(%L, 'areia')$$, :'alm'), 'Editor escolhe a cor');
select is((select color from public.inventory_location_paths where id = :'alm'), 'areia', 'a cor aparece no caminho');
select is((select color from public.inventory_location_paths where id = :'est'), null, 'subdivisão sem cor própria (herda na tela/PDF)');
select throws_like(format($$select public.inventory_set_location_color(%L, 'azul_claro')$$, :'alm'), 'cor_de_divisao_invalida', 'só cores da paleta');
select lives_ok(format($$select public.inventory_set_location_color(%L, '')$$, :'alm'), 'vazio limpa');
select is((select count(*)::int from public.audit_events where action = 'inventory.location_color' and entity_id = :'alm'), 2, 'auditado (escolha e limpeza)');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.inventory_set_location_color(%L, 'verde')$$, :'alm'), 'sem_permissao_para_alterar_divisoes', 'consulta não muda a cor');

select * from finish();
rollback;
