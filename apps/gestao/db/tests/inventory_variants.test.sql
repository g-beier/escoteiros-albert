-- pgTAP: variações da Lojinha (inventory_save_variants): ordem das variações e preço por variação. Rode com `npm run test:db`.
begin;
select plan(17);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_location(:'gid_a', null, null, 'Lojinha', null) as loja \gset
select public.inventory_save_location(:'gid_a', null, null, 'Sede', null) as sede \gset
select public.inventory_save_material(:'gid_a', null, null, 'Camiseta', 'lot', false, null, null) as cam \gset
select public.inventory_add_lot(:'cam', :'loja', 3, 'novo', null, null, null, 'compra', null, null, null, 'G') as lot_g \gset
select public.inventory_add_lot(:'cam', :'loja', 4, 'novo', null, null, null, 'compra', null, null, null, 'M') as lot_m \gset
select public.inventory_add_lot(:'cam', :'sede', 2, 'novo', null, null, null, 'compra', null, null, null, 'M') as lot_m2 \gset
select public.inventory_add_lot(:'cam', :'loja', 5, 'novo', null, null, null, 'compra', null, null, null, 'P') as lot_p \gset
select public.inventory_add_lot(:'cam', :'loja', 1, 'novo', null, null, null, 'compra', null, null, null, 'GG', true, 4000) as lot_gg \gset

select throws_like(format($$select public.inventory_save_variants(%L, '[{"variant": "P"}, {"variant": "P"}]')$$, :'cam'),
  'variacao_repetida', 'variação repetida');
select throws_like(format($$select public.inventory_save_variants(%L, '[{"variant": "XG"}]')$$, :'cam'),
  'variacao_nao_encontrada', 'variação que o material não tem');
select throws_like(format($$select public.inventory_save_variants(%L, '[{"variant": "P", "for_sale": true}]')$$, :'cam'),
  '{"key": "informe_o_preco_da_variacao"%', 'à venda sem preço');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.inventory_save_variants(%L, '[]')$$, :'cam'),
  'material_nao_encontrado_ou_sem_permissao', 'consulta não muda a Lojinha');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
-- P, M, G, GG; M à venda em todos os lotes (duas divisões); GG sem campo for_sale fica como está
select is(public.inventory_save_variants(:'cam', $$[
  {"variant": null},
  {"variant": "P", "for_sale": false},
  {"variant": "M", "for_sale": true, "price_cents": 3500},
  {"variant": "G"},
  {"variant": "GG"}
]$$::jsonb), '{"lots": 2, "ordered": true}'::jsonb, 'grava a ordem e põe os dois lotes de M à venda');
select is((select string_agg(variant, ',' order by position) from public.inventory_material_variants where material_id = :'cam'),
  'P,M,G,GG', 'ordem gravada (sem variação fica fora)');
select is((select count(*)::int from public.inventory_lots where material_id = :'cam' and variant = 'M' and for_sale and sale_price_cents = 3500 and quantity > 0),
  2, 'M à venda nas duas divisões');
select is((select for_sale from public.inventory_lots where id = :'lot_gg'), true, 'GG sem for_sale continua à venda');
select is((select sale_price_cents::int from public.inventory_lots where id = :'lot_gg'), 4000, 'GG mantém o preço');
select is((select count(*)::int from public.audit_events where action = 'inventory.variants_ordered' and entity_id = :'cam'), 1, 'ordem auditada');
select is((select count(*)::int from public.inventory_movements where material_id = :'cam' and details->>'action' = 'lot_sale'), 2,
  'cada lote posto à venda fica no histórico');

-- de novo igual: nada muda, nada auditado
select is(public.inventory_save_variants(:'cam', $$[{"variant": "P"}, {"variant": "M", "for_sale": true, "price_cents": 3500}, {"variant": "G"}, {"variant": "GG"}]$$::jsonb),
  '{"lots": 0, "ordered": false}'::jsonb, 'repetir não muda nada');

-- preço novo para M e G à venda; a ordem troca G e M
select is(public.inventory_save_variants(:'cam', $$[
  {"variant": "P"}, {"variant": "G", "for_sale": true, "price_cents": 3800}, {"variant": "M", "for_sale": true, "price_cents": 3800}, {"variant": "GG"}
]$$::jsonb), '{"lots": 3, "ordered": true}'::jsonb, 'novo preço em M (2 lotes) e G (1 lote), ordem nova');
select is((select string_agg(variant, ',' order by position) from public.inventory_material_variants where material_id = :'cam'),
  'P,G,M,GG', 'ordem atualizada');

-- tirar da venda
select is(public.inventory_save_variants(:'cam', $$[{"variant": "P"}, {"variant": "G", "for_sale": false}, {"variant": "M"}, {"variant": "GG"}]$$::jsonb)->>'lots',
  '1', 'G sai da venda');

-- Financeiro: itens vendidos na ordem das variações
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is((select string_agg(variant, ',' order by n) from (select variant, row_number() over () as n from public.finance_sale_lots(:'gid_a') where material_id = :'cam') s),
  'M,M,GG', 'finance_sale_lots segue a ordem: M (duas divisões), depois GG');

-- unificar leva as variações ordenadas do que sai
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_material(:'gid_a', null, null, 'Camiseta (2)', 'lot', false, null, null) as cam2 \gset
select public.inventory_add_lot(:'cam2', :'loja', 1, 'novo', null, null, null, 'compra', null, null, null, 'EG') \gset
select public.inventory_save_variants(:'cam2', '[{"variant": "EG"}]');
select public.inventory_merge_materials(:'cam', :'cam2');
select is((select string_agg(variant, ',' order by position) from public.inventory_material_variants where material_id = :'cam'),
  'P,G,M,GG,EG', 'unificar põe as variações do que sai depois das do que fica');

select * from finish();
rollback;
