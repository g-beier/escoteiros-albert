-- pgTAP: cada permissão do Inventário, da Lojinha e do histórico com ela e sem ela (docs/permissoes.md, etapa 6).
-- `pg_temp.only` deixa a pessoa só com a lista dada. Rode com `npm run test:db`.
begin;
select plan(48);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a5', 'rls.pessoa.i@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'none');
create function pg_temp.only(variadic p_codes text[]) returns void language plpgsql as $$
begin
  perform tests.logout();
  delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a5';
  insert into public.membership_permissions
  select current_setting('test.gid_a')::uuid, '00000000-0000-0000-0000-00000000f0a5', code from unnest(p_codes) code;
  perform tests.login('00000000-0000-0000-0000-00000000f0a5');
end $$;

-- função interna, sem acesso de fora: liberada só nesta transação
grant execute on function public.client_submission_allowed(uuid, text) to authenticated;

-- duas divisões, uma família e dois materiais por quantidade (administração, com tudo)
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_location(:'gid_a', null, null, 'Sala Perm', null) as sala \gset
select public.inventory_save_location(:'gid_a', null, null, 'Garagem Perm', null) as garagem \gset
select public.inventory_save_family(:'gid_a', null, 'Família Perm', '901') as familia \gset
select public.inventory_save_material(:'gid_a', null, :'familia', 'Lenço Perm', 'lot', false, null, null) as lenco \gset
select public.inventory_save_material(:'gid_a', null, null, 'Corda Perm', 'lot', false, null, null) as corda \gset
select public.inventory_add_lot(:'lenco', :'sala', 10, 'bom', null, null, null, 'compra', null, null, null, 'M') as lote \gset
select public.inventory_add_lot(:'lenco', :'sala', 5, 'bom', null, null, null, 'compra', null, null, null, 'P') as lote_p \gset
select tests.logout() \gset

-- ================================================================ ler
select pg_temp.only(variadic '{}') \gset
select ok(not exists(select 1 from public.inventory_materials) and not exists(select 1 from public.inventory_lots)
  and not exists(select 1 from public.inventory_locations) and not exists(select 1 from public.inventory_movements), 'sem nada: nenhum material');
select pg_temp.only('inventario:ver') \gset
select ok(exists(select 1 from public.inventory_material_rows where id = :'lenco') and exists(select 1 from public.inventory_movements where material_id = :'lenco'),
  'ver: materiais e movimentações');
select throws_ok(format($$select public.inventory_adjust_lot(%L, 9, 'conferido')$$, :'lote'), 'lote_nao_encontrado_ou_sem_permissao', 'ver: não movimenta');
select throws_ok(format($$select public.inventory_save_material(%L, null, null, 'Do ver', 'lot', false, null, null)$$, :'gid_a'), 'sem_permissao_para_alterar_materiais', 'ver: não cadastra');
select throws_ok(format($$select public.inventory_save_location(%L, null, null, 'Do ver', null)$$, :'gid_a'), 'sem_permissao_para_alterar_divisoes', 'ver: não configura');
select throws_ok(format($$select public.inventory_set_lot_sale(%L, true, 1000, null)$$, :'lote'), 'so_o_editor_do_inventario_poe_lotes_a_venda', 'ver: não define preço');

-- ================================================================ movimentar
select pg_temp.only('inventario:ver', 'inventario:movimentar') \gset
select lives_ok(format($$select public.inventory_adjust_lot(%L, 9, 'conferido')$$, :'lote'), 'movimentar: corrige a contagem');
select lives_ok(format($$select public.inventory_transfer_lot(%L, %L, 2, null)$$, :'lote', :'garagem'), 'movimentar: transfere');
select lives_ok(format($$select public.inventory_bulk(%L, 'condicao', jsonb_build_array(jsonb_build_object('material_id', %L::text, 'location_id', %L::text)), '{"condition":"regular"}')$$,
  :'gid_a', :'lenco', :'garagem'), 'movimentar: condição em lote');
select is((select count(*)::int from public.inventory_movements where material_id = :'lenco' and created_by = '00000000-0000-0000-0000-00000000f0a5' and review_status <> 'para_revisar'), 0,
  'movimentar sem revisar: fica para revisar');
select throws_ok(format($$select public.inventory_save_material(%L, %L, null, 'Lenço Perm', 'lot', false, 3, null)$$, :'gid_a', :'lenco'), 'sem_permissao_para_alterar_materiais', 'movimentar: não muda o cadastro');
select throws_ok(format($$select public.inventory_convert_to_units(%L, '{}'::jsonb)$$, :'corda'), 'material_nao_encontrado_ou_sem_permissao', 'movimentar: não converte em peças');
select throws_ok(format($$select public.inventory_bulk(%L, 'consumivel', jsonb_build_array(jsonb_build_object('material_id', %L::text)), '{"value":true}')$$, :'gid_a', :'lenco'),
  'sem_permissao_para_alterar_o_inventario', 'movimentar: não muda o cadastro em lote');
select throws_ok(format($$select public.inventory_bulk(%L, 'venda', jsonb_build_array(jsonb_build_object('material_id', %L::text, 'location_id', %L::text)), '{"value":true}')$$,
  :'gid_a', :'lenco', :'sala'), 'sem_permissao_para_alterar_o_inventario', 'movimentar: não põe à venda em lote');
select throws_ok(format($$select public.inventory_add_lot(%L, %L, 1, 'bom', null, null, null, 'compra', null, null, null, null, true, 500)$$, :'lenco', :'sala'),
  'so_o_editor_do_inventario_poe_lotes_a_venda', 'movimentar: lote novo não entra à venda');
select throws_ok(format($$select public.inventory_review_movements(%L, array[1::bigint], null)$$, :'gid_a'), 'apenas_o_gestor_do_inventario_revisa_movimentos', 'movimentar: não revisa');
select ok(public.client_submission_allowed(:'gid_a', 'retirada') and not public.client_submission_allowed(:'gid_a', 'material'), 'fila: retirada sim, material novo não');

-- ================================================================ editar materiais
select pg_temp.only('inventario:ver', 'inventario:movimentar', 'inventario:editar-materiais') \gset
select lives_ok(format($$select public.inventory_save_material(%L, %L, null, 'Corda Perm', 'lot', false, 3, null)$$, :'gid_a', :'corda'), 'editar: muda o cadastro');
select lives_ok(format($$select public.inventory_bulk(%L, 'consumivel', jsonb_build_array(jsonb_build_object('material_id', %L::text)), '{"value":true}')$$, :'gid_a', :'corda'), 'editar: consumível em lote');
select ok(public.client_submission_allowed(:'gid_a', 'material'), 'fila: material novo');
select throws_ok(format($$select public.inventory_merge_materials(%L, %L)$$, :'lenco', :'corda'), 'sem_permissao_para_unificar_materiais', 'editar: não junta materiais');

-- ================================================================ revisar
select tests.logout() \gset
select min(id) as movimento from public.inventory_movements where material_id = :'lenco' and review_status = 'para_revisar' \gset
select id as ajuste from public.inventory_movements where material_id = :'lenco' and kind = 'ajuste' and review_status = 'para_revisar' order by id limit 1 \gset
select pg_temp.only('inventario:ver', 'inventario:revisar-movimentacoes') \gset
select throws_ok(format($$select public.inventory_undo_review(%s, 'erro')$$, :'ajuste'), 'movimentacao_fora_da_revisao_ou_sem_permissao', 'revisar: desfazer pede movimentar');
select is(public.inventory_review_movements(:'gid_a', array[:'movimento'::bigint], null), 1, 'revisar: marca como revisada');
select throws_ok(format($$select public.inventory_adjust_lot(%L, 8, 'conferido')$$, :'lote'), 'lote_nao_encontrado_ou_sem_permissao', 'revisar: não movimenta');
select pg_temp.only('inventario:ver', 'inventario:movimentar', 'inventario:revisar-movimentacoes') \gset
select lives_ok(format($$select public.inventory_adjust_lot(%L, 6, 'conferido')$$, :'lote'), 'movimentar e revisar: grava');
select is((select review_status::text from public.inventory_movements where material_id = :'lenco' order by id desc limit 1), 'revisado', 'movimentar e revisar: já entra revisada');

-- ================================================================ configurar
select pg_temp.only('inventario:ver', 'inventario:configurar') \gset
select lives_ok(format($$select public.inventory_save_location(%L, null, null, 'Nova Perm', null)$$, :'gid_a'), 'configurar: divisão');
select lives_ok(format($$select public.inventory_place_location(%L, %L, 'before')$$, :'garagem', :'sala'), 'configurar: ordem das divisões');
select lives_ok(format($$select public.inventory_save_family(%L, null, 'Nova Perm', '902')$$, :'gid_a'), 'configurar: família');
select lives_ok(format($$select public.inventory_order_materials(%L, array[%L]::uuid[])$$, :'sala', :'lenco'), 'configurar: ordem dos materiais');
select is(public.inventory_save_variants(:'lenco', '[{"variant":"P"},{"variant":"M"}]')->>'ordered', 'true', 'configurar: ordem das variações');
select throws_ok(format($$select public.inventory_save_variants(%L, '[{"variant":"P","for_sale":true,"price_cents":1500},{"variant":"M"}]')$$, :'lenco'),
  'so_o_editor_do_inventario_poe_lotes_a_venda', 'configurar: não define preço');
select throws_ok(format($$select public.inventory_adjust_lot(%L, 5, 'conferido')$$, :'lote'), 'lote_nao_encontrado_ou_sem_permissao', 'configurar: não movimenta');

-- ================================================================ preços da Lojinha, sem movimentar nem configurar
select pg_temp.only('inventario:ver', 'lojinha:definir-precos') \gset
select lives_ok(format($$select public.inventory_set_lot_sale(%L, true, 2500, null)$$, :'lote'), 'preços: põe o lote à venda');
select is((select sale_price_cents from public.inventory_lots where id = :'lote'), 2500::bigint, 'preços: preço gravado');
select is(public.inventory_save_variants(:'lenco', '[{"variant":"M"},{"variant":"P","for_sale":true,"price_cents":1500}]'), '{"lots": 1, "ordered": false}'::jsonb,
  'preços: muda a venda pela variação, sem mexer na ordem');
select is((select string_agg(variant, ',' order by position) from public.inventory_material_variants where material_id = :'lenco'), 'P,M', 'preços: a ordem continua');
select throws_ok(format($$select public.inventory_write_off_lot(%L, 1, 'perda', null)$$, :'lote'), 'lote_nao_encontrado_ou_sem_permissao', 'preços: não dá baixa');

-- ================================================================ importar: o conjunto inteiro
select pg_temp.only('dados:importar', 'dados:exportar', 'inventario:ver', 'inventario:movimentar', 'inventario:editar-materiais', 'inventario:revisar-movimentacoes', 'inventario:configurar') \gset
select ok(not public.can_import_inventory(:'gid_a'), 'importar: falta definir preços');
select throws_ok(format($$select public.import_batch(%L, '[{"kind":"inventario-familias","rows":[{"name":"X"}]}]')$$, :'gid_a'), 'sem_permissao_para_importar_no_inventario', 'importar: recusado sem o conjunto');
select pg_temp.only('inventario:ver', 'inventario:movimentar', 'inventario:editar-materiais', 'inventario:revisar-movimentacoes', 'inventario:configurar', 'lojinha:definir-precos') \gset
select ok(public.can_import_inventory(:'gid_a'), 'importar: conjunto inteiro');
select throws_ok(format($$select public.import_batch(%L, '[{"kind":"inventario-familias","rows":[{"name":"X"}]}]')$$, :'gid_a'), 'sem_permissao_para_importar_dados', 'importar: pede também dados:importar');

-- ================================================================ histórico
select ok(not public.can_read_audit(:'gid_a', 'inventario'), 'histórico: revisar e configurar sem historico:ver não abrem');
select pg_temp.only('historico:ver', 'inventario:ver') \gset
select ok(public.can_read_audit(:'gid_a', 'inventario'), 'histórico: ver o módulo e historico:ver bastam');
select pg_temp.only('historico:ver', 'inventario:ver', 'inventario:configurar') \gset
select ok(public.can_read_audit(:'gid_a', 'inventario') and exists(select 1 from public.audit_log(:'gid_a', 'inventario')), 'histórico: traz os eventos do Inventário');
select ok(not public.can_read_audit(:'gid_a', 'geral') and not public.can_read_audit(:'gid_a', 'acoes'), 'histórico: não abre os outros');
select pg_temp.only('historico:ver', 'usuarios:gerenciar') \gset
select ok(public.can_read_audit(:'gid_a', 'geral'), 'histórico: mudanças de acesso, para quem dá acesso');
select pg_temp.only('acoes:ver', 'acoes:configurar') \gset
select ok(not public.can_read_audit(:'gid_a', 'acoes'), 'histórico das Ações: pede historico:ver');
select tests.logout() \gset

select * from finish();
rollback;
