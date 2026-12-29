-- pgTAP: editar um lançamento mantém o id do rateio e o que aponta para ele (mensalidade, dívida, nota, itens vendidos).
begin;
select plan(27);
\ir _fixture.psql

create function tests.edit(p_entry uuid, p_splits jsonb, p_date date default '2026-03-10') returns void language sql as $$
  select public.update_ledger_entry(p_entry, p_date, 'Editado', current_setting('test.pix_a')::uuid, null, false,
    (select sum((s->>'amount_cents')::bigint) from jsonb_array_elements(p_splits) s where coalesce(s->>'kind', '') <> 'divida')::bigint,
    p_splits, current_setting('test.acc_a')::uuid)
$$;
create function tests.split(p_id uuid, p_category uuid, p_cents int, p_description text, p_associate uuid default null, p_debt uuid default null)
returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('id', p_id, 'category_id', p_category, 'amount_cents', p_cents,
    'description', p_description, 'associate_id', p_associate, 'debt_id', p_debt)) || '{"document":"","document_filed":false}'
$$;
grant execute on all functions in schema tests to authenticated;

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select id as cat_r from public.categories where group_id = :'gid_a' and kind = 'receita' and active and not transfer and not donation
  and parent_id is not null and id <> :'cat_a' and not (id = any(public.fee_category_ids(:'gid_a'))) order by code limit 1 \gset

-- Mensalidade (o fixture liga split_a a março)
select lives_ok(format($$select tests.edit(%L, jsonb_build_array(tests.split(%L, %L, 3000, 'mensalidade corrigida', %L)))$$,
  :'entry_a', :'split_a', :'cat_a', :'assoc_a'), 'edita a descrição');
select is((select description from public.entry_splits where id = :'split_a'), 'mensalidade corrigida', 'mesmo id, texto novo');
select is((select count(*)::int from public.fee_record_splits where split_id = :'split_a'), 1, 'a mensalidade continua ligada');
select tests.edit(:'entry_a', jsonb_build_array(tests.split(:'split_a', :'cat_a', 2000, 'mensalidade', :'assoc_a'),
  tests.split(null, :'cat_r', 1000, 'lanche')));
select is((select count(*)::int from public.entry_splits where entry_id = :'entry_a'), 2, 'rateio novo entra ao lado');
select is((select amount_cents from public.entry_splits where id = :'split_a'), 2000::bigint, 'e o antigo muda de valor');
select id as novo from public.entry_splits where entry_id = :'entry_a' and id <> :'split_a' \gset
select tests.edit(:'entry_a', jsonb_build_array(tests.split(:'novo', :'cat_r', 3000, 'só o lanche')));
select is((select array_agg(id) from public.entry_splits where entry_id = :'entry_a'), array[:'novo']::uuid[], 'rateio retirado sai, o outro fica');
select is((select count(*)::int from public.fee_record_splits where split_id = :'split_a'), 0, 'e a ligação dele sai junto');

-- Deixar de ser mensalidade solta o mês
select tests.edit(:'entry_a', jsonb_build_array(tests.split(:'novo', :'cat_a', 3000, 'mensalidade', :'assoc_a')));
select public.set_fee_record(:'assoc_a', 2026, 3, 'pago', null, array[:'novo']::uuid[]);
select tests.edit(:'entry_a', jsonb_build_array(tests.split(:'novo', :'cat_r', 3000, 'era lanche', :'assoc_a')));
select is((select count(*)::int from public.fee_record_splits where split_id = :'novo'), 0, 'rubrica que não é de mensalidade solta o mês');

-- Ids que não valem
select throws_like(format($$select tests.edit(%L, jsonb_build_array(tests.split(%L, %L, 3000, 'fora')))$$, :'entry_a', :'split_a', :'cat_r'),
  'o_lancamento_mudou_recarregue_a_pagina', 'id que já saiu do lançamento');
select throws_like(format($$select tests.edit(%L, jsonb_build_array(tests.split(%L, %L, 1000, 'um'), tests.split(%L, %L, 2000, 'dois')))$$,
  :'entry_a', :'novo', :'cat_r', :'novo', :'cat_r'), 'o_lancamento_mudou_recarregue_a_pagina', 'id repetido');
select tests.logout() \gset
select id as split_b from public.entry_splits where entry_id = :'entry_b' \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select tests.edit(%L, jsonb_build_array(tests.split(%L, %L, 3000, 'de outro grupo')))$$, :'entry_a', :'split_b', :'cat_r'),
  'o_lancamento_mudou_recarregue_a_pagina', 'rateio de outro grupo');
select throws_like(format($$select public.create_ledger_entry(%L, '2026-03-10', 'Novo', %L, null, false, 3000,
  jsonb_build_array(tests.split(%L, %L, 3000, 'roubado')), %L)$$, :'gid_a', :'pix_a', :'novo', :'cat_r', :'acc_a'),
  'o_lancamento_mudou_recarregue_a_pagina', 'lançamento novo não toma rateio de outro');
select is((select entry_id from public.entry_splits where id = :'novo'), :'entry_a'::uuid, 'o rateio segue no lugar');

-- Dívidas: trocar os valores de dois rateios que pagam a mesma dívida, no limite dela
select public.set_fee_record(:'assoc_a', 2026, 4, 'nao_pago', null, null);
select id as d_fee from public.debts where fee_record_id = (select id from public.fee_records where associate_id = :'assoc_a' and year = 2026 and month = 4) \gset
select public.create_ledger_entry(:'gid_a', '2026-04-10', 'Paga abril', :'pix_a', null, false, 2500,
  jsonb_build_array(tests.split(null, :'cat_a', 1000, 'parte um', :'assoc_a', :'d_fee'), tests.split(null, :'cat_a', 1500, 'parte dois', :'assoc_a', :'d_fee')),
  :'acc_a') as paga \gset
select id as p1 from public.entry_splits where entry_id = :'paga' and description = 'parte um' \gset
select id as p2 from public.entry_splits where entry_id = :'paga' and description = 'parte dois' \gset
select lives_ok(format($$select tests.edit(%L, jsonb_build_array(tests.split(%L, %L, 1500, 'parte um', %L, %L), tests.split(%L, %L, 1000, 'parte dois', %L, %L)), '2026-04-10')$$,
  :'paga', :'p1', :'cat_a', :'assoc_a', :'d_fee', :'p2', :'cat_a', :'assoc_a', :'d_fee'), 'troca os valores sem passar do que falta');
select is((select status::text from public.fee_records where associate_id = :'assoc_a' and year = 2026 and month = 4), 'pago', 'o mês continua pago');
select is((select count(*)::int from public.fee_record_splits where split_id in (:'p1', :'p2')), 2, 'ligado aos mesmos rateios');
select tests.edit(:'paga', jsonb_build_array(tests.split(:'p1', :'cat_a', 1500, 'parte um', :'assoc_a', :'d_fee')), '2026-04-10');
select is((select status::text from public.fee_records where associate_id = :'assoc_a' and year = 2026 and month = 4), 'nao_pago', 'tirar um pagamento reabre o mês');

-- Nota fiscal da receita
select public.create_ledger_entry(:'gid_a', '2018-11-10', 'Receita com nota', :'pix_a', null, false, 5000,
  jsonb_build_array(tests.split(null, :'cat_r', 5000, 'Receita')), :'acc_a') as com_nota \gset
select id as s_nota from public.entry_splits where entry_id = :'com_nota' \gset
select public.revenue_invoice_register(:'gid_a', :'cat_r', '2018-11-01', '77', '2018-12-02', 5000);
select isnt((select revenue_invoice_id from public.entry_splits where id = :'s_nota'), null, 'nota ligada ao rateio');
select tests.edit(:'com_nota', jsonb_build_array(tests.split(:'s_nota', :'cat_r', 5000, 'Receita explicada')), '2018-11-10');
select isnt((select revenue_invoice_id from public.entry_splits where id = :'s_nota'), null, 'mudar a descrição mantém a nota');
select tests.edit(:'com_nota', jsonb_build_array(tests.split(:'s_nota', :'cat_r', 6000, 'Receita explicada')), '2018-11-10');
select is((select revenue_invoice_id from public.entry_splits where id = :'s_nota'), null, 'mudar o valor solta a nota');

-- Documento do rateio: só muda quando o formulário manda
select public.set_split_document(:'gid_a', array[:'s_nota']::uuid[], 'NF 5', true);
select tests.edit(:'com_nota', jsonb_build_array(tests.split(:'s_nota', :'cat_r', 6000, 'Outra') - 'document' - 'document_filed'), '2018-11-10');
select is((select (document, document_filed)::text from public.entry_splits where id = :'s_nota'), '("NF 5",t)', 'sem os campos, o documento fica');
select tests.edit(:'com_nota', jsonb_build_array(tests.split(:'s_nota', :'cat_r', 6000, 'Outra')), '2018-11-10');
select is((select document from public.entry_splits where id = :'s_nota'), null, 'campo vazio apaga o número');

-- App anterior (sem ids): recria, como antes
select lives_ok(format($$select tests.edit(%L, jsonb_build_array(tests.split(null, %L, 6000, 'Outra')), '2018-11-10')$$, :'com_nota', :'cat_r'), 'sem id ainda salva');
select isnt((select id from public.entry_splits where entry_id = :'com_nota'), :'s_nota'::uuid, 'e o rateio é outro');

-- Venda da Lojinha: os itens são regravados no mesmo rateio
select id as raiz from public.categories where group_id = :'gid_a' and kind = 'receita' and parent_id is null \gset
select public.inventory_save_location(:'gid_a', null, null, 'Lojinha', null) as loja \gset
select public.inventory_save_material(:'gid_a', null, null, 'Anel de lenço', 'lot', false, null, null) as anel \gset
select public.inventory_add_lot(:'anel', :'loja', 10, 'bom', 500, null, null, 'compra', null, null, null, 'couro', true, 1500) as couro \gset
select tests.logout() \gset
insert into public.categories(group_id, name, parent_id, kind, position, sells_items) values (:'gid_a', 'Anéis', :'raiz', 'receita', 99, true) returning id as cat_loja \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_ledger_entry(:'gid_a', '2026-05-01', 'Venda', :'pix_a', null, false, 4500,
  jsonb_build_array(tests.split(null, :'cat_loja', 4500, 'anéis')
    || jsonb_build_object('items', jsonb_build_array(jsonb_build_object('lot_id', :'couro', 'quantity', 3, 'unit_price_cents', 1500)))), :'acc_a') as venda \gset
select id as s_venda from public.entry_splits where entry_id = :'venda' \gset
select tests.edit(:'venda', jsonb_build_array(tests.split(:'s_venda', :'cat_loja', 3000, 'anéis')
  || jsonb_build_object('items', jsonb_build_array(jsonb_build_object('lot_id', :'couro', 'quantity', 2, 'unit_price_cents', 1500)))), '2026-05-01');
select is((select quantity from public.inventory_lots where id = :'couro'), 8, 'estoque acompanha a quantidade nova');
select is((select (count(*), sum(quantity))::text from public.entry_sale_items where split_id = :'s_venda'), '(1,2)', 'itens regravados no mesmo rateio');
select tests.edit(:'venda', jsonb_build_array(tests.split(:'s_venda', :'cat_r', 3000, 'não era venda')), '2026-05-01');
select is((select quantity from public.inventory_lots where id = :'couro'), 10, 'sem itens e em outra rubrica, tudo volta ao estoque');

select * from finish();
rollback;
