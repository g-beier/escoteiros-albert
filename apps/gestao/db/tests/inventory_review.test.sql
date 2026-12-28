-- pgTAP: recusar e corrigir movimentações por revisar (inventory_undo_review, inventory_correct_movement): o estoque volta
-- ou fica certo com um movimento próprio, e a original fica revisada com o motivo. Rode com `npm run test:db`.
begin;
select plan(36);
\ir _fixture.psql

-- quem registra não revisa; quem revisa é a administração (…f0a1)
delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a3';
insert into public.membership_permissions select :'gid_a', '00000000-0000-0000-0000-00000000f0a3', code
from unnest('{inventario:ver,inventario:movimentar,inventario:editar-materiais}'::text[]) code;

create function pg_temp.chief() returns text language sql as $$ select tests.login('00000000-0000-0000-0000-00000000f0a3')::text $$;
create function pg_temp.boss() returns text language sql as $$ select tests.login('00000000-0000-0000-0000-00000000f0a1')::text $$;
create function pg_temp.last_id() returns bigint language sql as $$ select max(id) from public.inventory_movements $$;
create function pg_temp.stock(p_material uuid) returns text language sql as $$
  select coalesce(string_agg(loc.name || ' ' || coalesce(lot.condition::text, '-') || ' ' || lot.quantity, ', ' order by loc.name, lot.condition), '')
  from public.inventory_lots lot join public.inventory_locations loc on loc.id = lot.location_id where lot.material_id = p_material and lot.quantity > 0
$$;

select pg_temp.boss() \gset
select public.inventory_save_location(:'gid_a', null, null, 'Armário', null) as arm \gset
select public.inventory_save_location(:'gid_a', null, null, 'Baú', null) as bau \gset
select public.inventory_save_location(:'gid_a', null, null, 'Cozinha', null) as coz \gset
select public.inventory_save_family(:'gid_a', null, 'Barracas R', '955') as familia \gset
select public.inventory_save_material(:'gid_a', null, null, 'Caneca R', 'lot', false, null, null) as caneca \gset
select public.inventory_save_material(:'gid_a', null, :'familia', 'Barraca R', 'unit', false, null, null) as barraca \gset

-- ================================================================ quem pode
select pg_temp.chief() \gset
select public.inventory_add_lot(:'caneca', :'arm', 12, 'bom', null, null, null, null, null, null, null) as lote \gset
select pg_temp.last_id() as entrada \gset
select throws_ok(format($$select public.inventory_undo_review(%s, 'x')$$, :'entrada'), 'movimentacao_fora_da_revisao_ou_sem_permissao', 'quem só movimenta não recusa');
select throws_ok(format($$select public.inventory_correct_movement(%s, 10, null, null, 'x')$$, :'entrada'), 'movimentacao_fora_da_revisao_ou_sem_permissao', 'nem corrige pela revisão');
select throws_ok(format($$select public.inventory_pending_movement(%s, 'x')$$, :'entrada'), '42501', null, 'as partes internas não são chamáveis');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_ok(format($$select public.inventory_undo_review(%s, 'x')$$, :'entrada'), 'movimentacao_fora_da_revisao_ou_sem_permissao', 'outro grupo não recusa');
select throws_ok(format($$select public.inventory_correct_movement(%s, 10, null, null, 'x')$$, :'entrada'), 'movimentacao_fora_da_revisao_ou_sem_permissao', 'outro grupo não corrige');
select pg_temp.boss() \gset
select throws_ok(format($$select public.inventory_undo_review(%s, '  ')$$, :'entrada'), 'informe_o_motivo_com_ate_400_caracteres', 'recusar pede motivo');

-- ================================================================ corrigir quantidade
select throws_ok(format($$select public.inventory_correct_movement(%s, 12, null, null, 'igual')$$, :'entrada'), 'a_quantidade_nao_mudou', 'quantidade igual');
select throws_ok(format($$select public.inventory_correct_movement(%s, -1, null, null, 'x')$$, :'entrada'), 'informe_a_quantidade_contada', 'quantidade negativa');
select public.inventory_correct_movement(:'entrada', 10, null, null, 'Eram 10') \gset
select is(pg_temp.stock(:'caneca'), 'Armário bom 10', 'entrada corrigida de 12 para 10');
select is((select review_status || '|' || review_notes || '|' || (details->>'outcome') from public.inventory_movements where id = :'entrada'),
  'revisado|Eram 10|corrigida', 'a original fica revisada, com o motivo');
select is((select kind || '|' || (details->'answers'->>'id') || '|' || review_status from public.inventory_movements where id = pg_temp.last_id()),
  'ajuste|' || :'entrada' || '|revisado', 'a correção é um ajuste já revisado, que diz a qual responde');
select throws_ok(format($$select public.inventory_undo_review(%s, 'de novo')$$, :'entrada'), 'movimentacao_fora_da_revisao_ou_sem_permissao', 'já revisada');

select pg_temp.chief() \gset
select public.inventory_write_off_lot(:'lote', 3, 'perda', null) \gset
select pg_temp.last_id() as baixa \gset
select public.inventory_adjust_lot(:'lote', 5, 'contei') \gset
select pg_temp.last_id() as ajuste \gset
select pg_temp.boss() \gset
select public.inventory_correct_movement(:'baixa', 1, null, null, 'Só uma sumiu') \gset
select is(pg_temp.stock(:'caneca'), 'Armário bom 7', 'baixa de 3 que era 1: devolve 2 e mantém o que veio depois');
select public.inventory_undo_review(:'ajuste', 'Contou errado') \gset
select is(pg_temp.stock(:'caneca'), 'Armário bom 9', 'ajuste recusado: devolve a diferença');
select is((select details->>'outcome' from public.inventory_movements where id = :'ajuste'), 'recusada', 'marcada como recusada');

-- ================================================================ transferência e condição de lote
select pg_temp.chief() \gset
select public.inventory_transfer_lot(:'lote', :'bau', 4, null) \gset
select pg_temp.last_id() as t1 \gset
select pg_temp.boss() \gset
select throws_ok(format($$select public.inventory_correct_movement(%s, 4, %L, null, 'x')$$, :'t1', :'arm'), 'para_voltar_ao_que_era_antes_recuse_a_movimentacao', 'destino igual à origem é recusa');
select throws_ok(format($$select public.inventory_correct_movement(%s, 4, %L, null, 'x')$$, :'t1', :'bau'), 'nada_mudou_na_correcao', 'nada mudou');
select throws_like(format($$select public.inventory_correct_movement(%s, 5, %L, null, 'x')$$, :'t1', :'coz'), '%quantidade_entre_1_e%', 'mais do que foi movido');
select public.inventory_correct_movement(:'t1', 3, :'coz', null, 'Foram 3, para a cozinha') \gset
select is(pg_temp.stock(:'caneca'), 'Armário bom 6, Cozinha bom 3', 'transferência corrigida na divisão e na quantidade');
select pg_temp.chief() \gset
select public.inventory_transfer_lot(:'lote', :'bau', 2, null) \gset
select pg_temp.last_id() as t2 \gset
select public.inventory_set_lot_condition(:'lote', 'ruim', 4, null) \gset
select pg_temp.last_id() as c1 \gset
select pg_temp.boss() \gset
select public.inventory_undo_review(:'t2', 'Não saiu daqui') \gset
select is(pg_temp.stock(:'caneca'), 'Armário bom 2, Armário ruim 4, Cozinha bom 3', 'transferência recusada: volta para a origem');
select public.inventory_correct_movement(:'c1', 1, null, 'manutencao', 'Só uma, e tem conserto') \gset
select is(pg_temp.stock(:'caneca'), 'Armário bom 5, Armário manutencao 1, Cozinha bom 3', 'condição corrigida');

select pg_temp.chief() \gset
select public.inventory_add_lot(:'caneca', :'bau', 5, 'novo', null, null, null, null, null, null, null) as outro \gset
select pg_temp.last_id() as entrada2 \gset
select public.inventory_write_off_lot(:'outro', 4, 'consumo', null) \gset
select pg_temp.last_id() as baixa2 \gset
select pg_temp.boss() \gset
select throws_ok(format($$select public.inventory_undo_review(%s, 'x')$$, :'entrada2'), 'as_unidades_ja_sairam_deste_lote_corrija_no_material', 'entrada já consumida não some');
select is((select review_status::text from public.inventory_movements where id = :'entrada2'), 'para_revisar', 'e continua por revisar');
select public.inventory_undo_review(:'baixa2', 'Não foi usado') \gset
select public.inventory_undo_review(:'entrada2', 'Não chegou') \gset
select is(pg_temp.stock(:'caneca'), 'Armário bom 5, Armário manutencao 1, Cozinha bom 3', 'baixa e entrada recusadas');

-- ================================================================ peças
select pg_temp.chief() \gset
select public.inventory_add_unit(:'barraca', :'arm', 'GEAS-955-0001', null, null, 'bom', null, null, null, null, null, null) as peca \gset
select pg_temp.last_id() as p_entrada \gset
select public.inventory_transfer_unit(:'peca', :'bau', null) \gset
select pg_temp.last_id() as p_transf \gset
select public.inventory_set_unit_condition(:'peca', 'ruim', null) \gset
select pg_temp.last_id() as p_cond \gset
select public.inventory_write_off_unit(:'peca', 'extravio', null) \gset
select pg_temp.last_id() as p_baixa \gset
select public.inventory_add_unit(:'barraca', :'arm', 'GEAS-955-0002', null, null, null, null, null, null, null, null, null) as peca2 \gset
select pg_temp.last_id() as p2_entrada \gset
select pg_temp.boss() \gset
select throws_ok(format($$select public.inventory_undo_review(%s, 'x')$$, :'p_transf'), 'esta_peca_ja_foi_baixada', 'peça baixada: recuse antes a baixa');
select public.inventory_undo_review(:'p_baixa', 'Achamos') \gset
select ok((select written_off_at is null and write_off_reason is null from public.inventory_units where id = :'peca'), 'baixa de peça recusada: volta ao estoque');
select public.inventory_correct_movement(:'p_transf', null, :'coz', null, 'Foi para a cozinha') \gset
select public.inventory_correct_movement(:'p_cond', null, null, 'regular', 'Dá para usar') \gset
select is((select location_id::text || condition from public.inventory_units where id = :'peca'), :'coz' || 'regular', 'peça: divisão e condição corrigidas');
select throws_ok(format($$select public.inventory_undo_review(%s, 'x')$$, :'p_entrada'), 'a_peca_mudou_desde_a_movimentacao_faca_a_correcao_na_ficha', 'peça com outras movimentações não some');
select throws_ok(format($$select public.inventory_correct_movement(%s, 1, null, null, 'x')$$, :'p_entrada'), 'esta_movimentacao_requer_correcao_na_ficha_do_material', 'entrada de peça se corrige no material');
select public.inventory_undo_review(:'p2_entrada', 'Essa não existe') \gset
select ok(not exists (select 1 from public.inventory_units where id = :'peca2'), 'entrada de peça recusada: a peça sai');
select is((select details->>'tag' from public.inventory_movements where id = :'p2_entrada'), 'GEAS-955-0002', 'e a etiqueta continua no histórico');

-- ================================================================ edições
select pg_temp.chief() \gset
select public.inventory_save_material(:'gid_a', :'caneca', null, 'Caneca errada', 'lot', true, 9, 'x') \gset
select pg_temp.last_id() as e1 \gset
select public.inventory_update_lot(:'lote', 500, null, null, 'compra', 'Loja', null, null) \gset
select pg_temp.last_id() as e2 \gset
select public.inventory_save_material(:'gid_a', null, null, 'Material criado R', 'lot', false, null, null) as criado \gset
select pg_temp.last_id() as e3 \gset
select public.inventory_add_lot(:'criado', :'arm', 1, null, null, null, null, null, null, null, null) \gset
select pg_temp.last_id() as e3_entrada \gset
select pg_temp.boss() \gset
select public.inventory_undo_review(:'e1', 'Nome certo é o antigo') \gset
select is((select name || '|' || consumable || '|' || coalesce(minimum_quantity::text, '-') from public.inventory_materials where id = :'caneca'), 'Caneca R|false|-', 'edição do material recusada');
select public.inventory_undo_review(:'e2', 'Sem valor') \gset
select ok((select unit_value_cents is null and supplier is null from public.inventory_lots where id = :'lote'), 'edição do lote recusada');
select throws_ok(format($$select public.inventory_undo_review(%s, 'x')$$, :'e3'), 'o_material_tem_estoque_recuse_antes_as_entradas_dele', 'material com estoque');
select public.inventory_undo_review(:'e3_entrada', 'Repetido') \gset
select public.inventory_undo_review(:'e3', 'Repetido') \gset
select ok((select not active from public.inventory_materials where id = :'criado'), 'material novo recusado fica inativo');

-- ================================================================ venda da Lojinha
select tests.logout() \gset
insert into public.inventory_movements(group_id, kind, material_id, lot_id, quantity, write_off_reason, review_status, channel)
values (:'gid_a', 'baixa', :'caneca', :'lote', 1, 'venda', 'para_revisar', 'financeiro') returning id as venda \gset
select pg_temp.boss() \gset
select throws_ok(format($$select public.inventory_undo_review(%s, 'x')$$, :'venda'), 'venda_da_lojinha_corrija_o_lancamento_no_financeiro', 'venda se corrige no Financeiro');

select * from finish();
rollback;
