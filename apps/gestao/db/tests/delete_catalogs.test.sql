-- pgTAP: excluir cadastros sem uso (2026-12-16): contas, formas de pagamento, divisões, famílias e itens de controle.
-- Rode com `npm run test:db`.
begin;
select plan(22);
\ir _fixture.psql

-- Financeiro, como tesouraria (Editor).
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.create_account(:'gid_a', 'Conta sem uso', 'corrente', null, null, null, 0, null, null) as conta_livre \gset
select public.create_payment_method(:'gid_a', 'Forma sem uso') as forma_livre \gset
select public.set_payment_method_default_account(:'forma_livre', :'conta_livre') \gset

select throws_like(format($$select public.delete_account(%L)$$, :'acc_a'), 'conta_em_uso_nao_pode_ser_excluida', 'conta com lançamentos não se exclui');
select throws_like(format($$select public.delete_payment_method(%L)$$, :'pix_a'), 'forma_de_pagamento_em_uso_nao_pode_ser_excluida', 'forma com lançamentos não se exclui');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.delete_account(%L)$$, :'conta_livre'), 'conta_nao_encontrada_ou_sem_permissao', 'consulta não exclui conta');
select throws_like(format($$select public.delete_payment_method(%L)$$, :'forma_livre'), 'forma_de_pagamento_nao_encontrada_ou_sem_permissao', 'consulta não exclui forma');

select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_like(format($$select public.delete_account(%L)$$, :'conta_livre'), 'conta_nao_encontrada_ou_sem_permissao', 'outro grupo não exclui conta');

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select lives_ok(format($$select public.delete_account(%L)$$, :'conta_livre'), 'exclui conta sem uso');
select is((select default_account_id from public.payment_methods where id = :'forma_livre'), null, 'a forma que sugeria a conta fica sem padrão');
select is((select details->>'name' from public.audit_events where action = 'account.deleted' and entity_id = :'conta_livre'), 'Conta sem uso', 'auditado com o nome');
select lives_ok(format($$select public.delete_payment_method(%L)$$, :'forma_livre'), 'exclui forma sem uso');
select is((select count(*)::int from public.payment_methods where id = :'forma_livre'), 0, 'forma saiu');

-- Inventário, como admin.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_location(:'gid_a', null, null, 'Sede', null) as sede \gset
select public.inventory_save_location(:'gid_a', null, :'sede', 'Armário', null) as armario \gset
select public.inventory_save_location(:'gid_a', null, null, 'Vazia', null) as vazia \gset
select public.inventory_save_location(:'gid_a', null, null, 'Depois', null) as depois \gset
select public.inventory_save_family(:'gid_a', null, 'Barracas', '001') as barracas \gset
select public.inventory_save_family(:'gid_a', null, 'Sem material', '002') as sem_material \gset
select public.inventory_save_material(:'gid_a', null, :'barracas', 'Barraca', 'lot', false, null, null) as barraca \gset
select public.inventory_add_lot(:'barraca', :'armario', 1, 'bom', null, null, null, null, null, null, null) as lote \gset
select public.inventory_write_off_lot(:'lote', 1, 'perda', null) \gset

select throws_like(format($$select public.inventory_delete_location(%L)$$, :'sede'), 'divisao_com_subdivisoes_nao_pode_ser_excluida', 'divisão com subdivisões não se exclui');
select throws_like(format($$select public.inventory_delete_location(%L)$$, :'armario'), 'divisao_com_historico_nao_pode_ser_excluida', 'divisão que já guardou material (lote zerado) não se exclui');
select throws_like(format($$select public.inventory_delete_family(%L)$$, :'barracas'), 'familia_com_materiais_nao_pode_ser_excluida', 'família com materiais não se exclui');
select lives_ok(format($$select public.inventory_delete_location(%L)$$, :'vazia'), 'exclui divisão vazia');
select is((select position from public.inventory_locations where id = :'depois'), 2, 'as irmãs se renumeram');
select lives_ok(format($$select public.inventory_delete_family(%L)$$, :'sem_material'), 'exclui família sem materiais');
select is((select count(*)::int from public.audit_events where action in ('inventory.location_deleted', 'inventory.family_deleted')
  and entity_id in (:'vazia', :'sem_material')), 2, 'auditado');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.inventory_delete_location(%L)$$, :'armario'), 'sem_permissao_para_alterar_divisoes', 'sem papel no Inventário não exclui');

-- Associados: o item sai com as situações registradas nele.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.control_item_create(:'gid_a', 'Item a excluir', 'documento', 'administrativa', '[{"audience":"jovem","initial_status":null},{"audience":"adulto","initial_status":null}]', null, false) as item \gset
select public.control_status_set(:'assoc_a', :'item', 'ok', current_date, null, null) \gset

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.control_item_delete(%L)$$, :'item'), 'item_nao_encontrado_ou_sem_permissao', 'consulta não exclui item');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.control_item_delete(:'item'), 1, 'devolve quantas situações saíram');
select is((select count(*)::int from public.control_statuses where item_id = :'item'), 0, 'situações do item saíram');
select is((select (details->>'statuses_removed')::int from public.audit_events where action = 'control_item.deleted' and entity_id = :'item'), 1, 'auditado com a contagem');

select * from finish();
rollback;
