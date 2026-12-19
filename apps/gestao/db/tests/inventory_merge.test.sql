-- pgTAP: unificar materiais (inventory_merge_materials). Rode com `npm run test:db`.
begin;
select plan(16);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_location(:'gid_a', null, null, 'Almoxarifado', null) as alm \gset
select public.inventory_save_location(:'gid_a', null, null, 'Cozinha', null) as coz \gset
select public.inventory_save_material(:'gid_a', null, null, 'Panela grande', 'lot', false, null, null) as keep \gset
select public.inventory_save_material(:'gid_a', null, null, 'Panela grande (2)', 'lot', false, null, null) as dup \gset
select public.inventory_save_material(:'gid_a', null, null, 'Barraca', 'unit', false, null, null) as barraca \gset
select public.inventory_add_lot(:'keep', :'alm', 2, 'bom', 1000, null, null, 'compra', null, null, null) as lot_keep \gset
select public.inventory_add_lot(:'dup', :'alm', 3, 'regular', 2000, null, null, 'compra', null, null, null) as lot_dup \gset
select public.inventory_add_lot(:'dup', :'coz', 1, 'bom', 1000, null, null, 'compra', null, null, null) as lot_dup2 \gset
select public.inventory_record_count(:'keep', :'alm', 2025, 2, 'conferido');
select public.inventory_record_count(:'dup', :'alm', 2025, 3, null);
select public.inventory_record_count(:'dup', :'coz', 2025, 1, null);
select public.inventory_order_materials(:'alm', array[:'keep', :'dup']::uuid[]);
select public.inventory_order_materials(:'coz', array[:'dup']::uuid[]);

select throws_like(format($$select public.inventory_merge_materials(%L, %L)$$, :'keep', :'barraca'), 'unifique_materiais_com_o_mesmo_controle', 'controles diferentes');
select throws_like(format($$select public.inventory_merge_materials(%L, %L)$$, :'keep', :'keep'), 'escolha_dois_materiais_diferentes', 'o mesmo material');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.inventory_merge_materials(%L, %L)$$, :'keep', :'dup'), 'sem_permissao_para_unificar_materiais', 'consulta não unifica');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.inventory_merge_materials(:'keep', :'dup'), 'Panela grande (2)', 'devolve o nome do excluído');
select is((select count(*)::int from public.inventory_materials where id = :'dup'), 0, 'repetido excluído');
select is((select count(*)::int from public.inventory_lots where material_id = :'keep'), 3, 'lotes passam como estão (não se juntam)');
select is((select condition::text from public.inventory_lots where id = :'lot_dup'), 'regular', 'lote mantém a condição');
select is((select quantity from public.inventory_counts where material_id = :'keep' and location_id = :'alm' and year = 2025), 5, 'contagens do mesmo ano e divisão somam');
select is((select count(*)::int from public.inventory_counts where material_id = :'keep'), 2, 'a outra contagem passa');
select is((select string_agg(location_id::text, ',' order by location_id) from public.inventory_material_positions where material_id = :'keep'),
  (select string_agg(x::text, ',' order by x) from unnest(array[:'alm', :'coz']::uuid[]) x), 'posições: a do que fica vale; a nova divisão passa');
select is((select count(*)::int from public.inventory_movements where material_id = :'keep' and details->>'action' = 'material_merged'), 1, 'histórico do que fica registra a unificação');
select is((select count(*)::int from public.inventory_movements where material_id = :'keep' and kind = 'entrada'), 3, 'entradas do repetido passam para o que fica');
select is((select count(*)::int from public.audit_events where action = 'inventory.material_merged' and entity_id = :'keep'), 1, 'auditado');

-- várias de uma vez (ações em lote), numa transação só
select public.inventory_save_material(:'gid_a', null, null, 'Corda A', 'lot', false, null, null) as corda_a \gset
select public.inventory_save_material(:'gid_a', null, null, 'Corda B', 'lot', false, null, null) as corda_b \gset
select public.inventory_save_material(:'gid_a', null, null, 'Corda C', 'lot', false, null, null) as corda_c \gset
select public.inventory_add_lot(:'corda_b', :'alm', 4, 'bom', null, null, null, 'compra', null, null, null);
select throws_like(format($$select public.inventory_merge_materials_many(%L, array[%L, %L]::uuid[])$$, :'corda_a', :'corda_b', :'barraca'),
  'unifique_materiais_com_o_mesmo_controle', 'um com controle diferente recusa todos');
select is((select count(*)::int from public.inventory_materials where id = :'corda_b'), 1, 'nada unificado quando um falha');
select is(public.inventory_merge_materials_many(:'corda_a', array[:'corda_b', :'corda_c', :'corda_a']::uuid[]), 2, 'unifica os outros (ignora o que fica)');

select * from finish();
rollback;
