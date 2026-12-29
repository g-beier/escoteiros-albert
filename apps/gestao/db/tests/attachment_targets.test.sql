-- pgTAP: tipo e rateio dos anexos; o que acontece com eles ao editar, agrupar e desagrupar.
begin;
select plan(20);
\ir _fixture.psql
create function tests.attach(p_entry uuid, p_kind text default null, p_split uuid default null) returns uuid language sql as $$
  select public.add_entry_attachment(p_entry, current_setting('test.gid_a') || '/' || p_entry || '/' || gen_random_uuid() || '.pdf',
    'nota.pdf', 'application/pdf', 100, p_kind, p_split)
$$;
grant execute on all functions in schema tests to authenticated;

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select id as cat_d from public.categories where group_id = :'gid_a' and kind = 'despesa' and active and not transfer and parent_id is not null order by code limit 1 \gset
select public.create_ledger_entry(:'gid_a', '2026-04-02', 'Mercado', :'pix_a', null, false, -3000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -1000, 'description', 'lanche'),
    jsonb_build_object('category_id', :'cat_d', 'amount_cents', -2000, 'description', 'limpeza')), :'acc_a') as e1 \gset
select public.create_ledger_entry(:'gid_a', '2026-04-03', 'Padaria', :'pix_a', null, false, -500,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -500, 'description', 'pão')), :'acc_a') as e2 \gset
select id as lanche from public.entry_splits where entry_id = :'e1' and description = 'lanche' \gset
select id as limpeza from public.entry_splits where entry_id = :'e1' and description = 'limpeza' \gset
select id as pao from public.entry_splits where entry_id = :'e2' \gset

select is((select kind from public.entry_attachments where id = :'attach_a'), 'demais', 'entrada sem tipo: demais documentos');
select tests.attach(:'e1') as geral \gset
select tests.attach(:'e1', 'salarios', :'lanche') as do_lanche \gset
select tests.attach(:'e1', null, :'limpeza') as da_limpeza \gset
select tests.attach(:'e2') as da_padaria \gset
select is((select (kind, split_id is null)::text from public.entry_attachments where id = :'geral'), '(pagamentos,t)', 'saída sem tipo: pagamentos, no lançamento');
select is((select kind || ' ' || (split_id = :'lanche') from public.entry_attachments where id = :'do_lanche'), 'salarios true', 'tipo e rateio escolhidos');
select throws_like(format($$select tests.attach(%L, 'contratos')$$, :'e1'), 'tipo_de_anexo_invalido', 'tipo desconhecido');
select throws_like(format($$select tests.attach(%L, null, %L)$$, :'e1', :'pao'), 'o_lancamento_mudou_recarregue_a_pagina', 'rateio de outro lançamento');

-- Mudar depois
select public.update_entry_attachment(:'do_lanche', 'pagamentos', null);
select is((select (kind, split_id is null)::text from public.entry_attachments where id = :'do_lanche'), '(pagamentos,t)', 'muda tipo e volta ao lançamento');
select public.update_entry_attachment(:'do_lanche', 'pagamentos', :'lanche');
select is((select details->'after'->>'split' from public.ledger_entry_history(:'e1') where action = 'ledger_entry.attachment_updated' order by id desc limit 1),
  'lanche', 'histórico diz o rateio');
select throws_like(format($$select public.update_entry_attachment(%L, 'pagamentos', %L)$$, :'do_lanche', :'pao'), 'o_lancamento_mudou_recarregue_a_pagina', 'nem para rateio de outro');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.update_entry_attachment(%L, 'demais', null)$$, :'do_lanche'), 'anexo_nao_encontrado_ou_sem_permissao', 'quem só consulta não muda');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_like(format($$select public.update_entry_attachment(%L, 'demais', null)$$, :'do_lanche'), 'anexo_nao_encontrado_ou_sem_permissao', 'outro grupo não muda');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset

-- Agrupar
select jsonb_build_object('date', '2026-04-05', 'name', 'Compras', 'account_id', :'acc_a', 'payment_method_id', :'pix_a') as data \gset
select lives_ok(format($$select public.merge_ledger_entries(%L, array[%L, %L]::uuid[], %L)$$, :'gid_a', :'lanche', :'pao', :'data'), 'agrupa com anexos nos dois');
select is((select count(*)::int from public.entry_attachments where entry_id = :'e1'), 4, 'todos os anexos no lançamento que ficou');
select is((select split_id from public.entry_attachments where id = :'da_padaria'), :'pao'::uuid, 'o de lançamento com um rateio só passa a ser do rateio');
select is((select split_id from public.entry_attachments where id = :'geral'), null, 'o de lançamento com vários continua geral');

-- Desagrupar
select public.split_ledger_entry_splits(:'gid_a', array[:'pao', :'limpeza']::uuid[]);
select is((select a.entry_id = s.entry_id and s.entry_id <> :'e1' from public.entry_attachments a join public.entry_splits s on s.id = :'pao' where a.id = :'da_padaria'),
  true, 'anexo do rateio vai com ele');
select is((select entry_id from public.entry_attachments where id = :'geral'), :'e1'::uuid, 'o geral fica no original');
select ok(public.can_read_attachment_object((select storage_path from public.entry_attachments where id = :'da_padaria')), 'e o arquivo ainda abre');

-- Editar: o rateio que fica mantém o anexo; o que sai devolve o dele ao lançamento
select public.update_entry_attachment(:'geral', 'pagamentos', :'lanche');
select public.update_ledger_entry(:'e1', '2026-04-05', 'Compras', :'pix_a', null, false, -900,
  jsonb_build_array(jsonb_build_object('id', :'lanche', 'category_id', :'cat_d', 'amount_cents', -900, 'description', 'lanche menor')), :'acc_a');
select is((select split_id from public.entry_attachments where id = :'geral'), :'lanche'::uuid, 'editar mantém');
select public.update_ledger_entry(:'e1', '2026-04-05', 'Compras', :'pix_a', null, false, -900,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -900, 'description', 'outro rateio')), :'acc_a');
select is((select (entry_id = :'e1', split_id is null)::text from public.entry_attachments where id = :'geral'), '(t,t)', 'rateio retirado: o anexo sobe para o lançamento');

select public.delete_ledger_entry(:'e1');
select is((select count(*)::int from public.entry_attachments where id in (:'geral', :'do_lanche')), 0, 'excluir o lançamento leva os registros');
select * from finish();
rollback;
