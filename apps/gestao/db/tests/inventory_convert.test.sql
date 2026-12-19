begin;
select plan(13);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_location(:'gid_a', null, null, 'Almoxarifado', null) as alm \gset
select public.inventory_save_location(:'gid_a', null, null, 'Sede', null) as sede \gset
select public.inventory_save_material(:'gid_a', null, null, 'Lanterna', 'lot', true, 1, null) as material \gset
select public.inventory_add_lot(:'material', :'alm', 2, 'bom', 4200, null, '2025-04-20', 'compra', 'Loja', 'NF1', null, 'Azul') as lot1 \gset
select public.inventory_add_lot(:'material', :'sede', 1, 'regular', 2500, null, null, 'doacao', null, null, null, null, true, 3000) as lot2 \gset
select jsonb_build_object(:'lot1', jsonb_build_array(:'alm'::text, 2), :'lot2', jsonb_build_array(:'sede'::text, 1)) as snapshot \gset

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_like(format('select public.inventory_convert_to_units(%L, %L)', :'material', :'snapshot'),
  'material_nao_encontrado_ou_sem_permissao', 'consulta não converte');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format('select public.inventory_convert_to_units(%L, %L)', :'material', '{}'),
  'saldo_mudou_antes_da_conversao', 'confirmação desatualizada não converte');
select is((select quantity from public.inventory_lots where id = :'lot1'), 2, 'erro mantém o saldo original');
select is(public.inventory_convert_to_units(:'material', :'snapshot'), 3, 'três peças criadas');
select is((select tracking::text from public.inventory_materials where id = :'material'), 'unit', 'mesmo cadastro, agora por peça');
select is((select consumable from public.inventory_materials where id = :'material'), false, 'peça não fica marcada como consumível');
select is((select quantity from public.inventory_material_rows where id = :'material'), 3, 'saldo total preservado');
select is((select count(*) from public.inventory_units where material_id = :'material' and location_id = :'alm'
  and tag is null and condition = 'bom' and unit_value_cents = 4200 and acquired_on = '2025-04-20'
  and origin = 'compra' and supplier = 'Loja' and invoice = 'NF1' and description = 'Azul'), 2::bigint, 'peças herdam os dados do lote');
select is((select count(*) from public.inventory_lots where material_id = :'material' and quantity = 0 and not for_sale and sale_price_cents is null), 2::bigint,
  'lotes históricos ficam zerados e fora da Lojinha');
select is((select count(*) from public.inventory_movements where material_id = :'material' and kind = 'entrada'), 2::bigint, 'entradas originais permanecem');
select is((select count(*) from public.inventory_movements where material_id = :'material' and details->>'action' = 'material_converted_to_units'),
  1::bigint, 'conversão gera um evento de histórico');
select throws_like(format('select public.inventory_convert_to_units(%L, %L)', :'material', :'snapshot'),
  'material_ja_controlado_por_peca', 'repetir a conversão não duplica peças');
select throws_like(format('select public.inventory_adjust_lot(%L, 1, %L)', :'lot1', 'Correção'),
  'este_material_e_controlado_por_peca_cadastre_as_pecas', 'um lote histórico não volta ao estoque');

select * from finish();
rollback;
