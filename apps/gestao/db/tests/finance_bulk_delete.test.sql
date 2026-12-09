-- pgTAP: exclusão de lançamentos em lote (086): permissão, sucesso total, falha parcial com marcação para revisar
-- e observação gravada depois por delete_failed_notes (review_note quando já existe; senão notes), e limite de tamanho. Rode com `npm run test:db`.
begin;
select plan(22);
\ir _fixture.psql

select id as cat_d from public.categories where group_id = :'gid_a' and kind = 'despesa' and parent_id is not null
  order by code limit 1 \gset
select id as cat_r from public.categories where group_id = :'gid_a' and kind = 'receita' and parent_id is not null
  and not (id = any(public.fee_category_ids(:'gid_a'))) order by code limit 1 \gset

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.create_ledger_entry(:'gid_a', '2026-04-01', 'Apagar 1', :'pix_a', null, false, -1000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -1000, 'description', 'item 1')), :'acc_a') as e_del1 \gset
select public.create_ledger_entry(:'gid_a', '2026-04-02', 'Apagar 2', :'pix_a', null, false, -2000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -2000, 'description', 'item 2')), :'acc_a') as e_del2 \gset

-- Permissão: somente Administrador do Financeiro
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.delete_ledger_entries(%L, array[%L]::uuid[])$$, :'gid_a', :'e_del1'),
  'acoes_em_lote_sao_do_administrador_do_financeiro', 'consulta não exclui em lote');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_like(format($$select public.delete_ledger_entries(%L, array[%L]::uuid[])$$, :'gid_a', :'e_del1'),
  'acoes_em_lote_sao_do_administrador_do_financeiro', 'editor não exclui em lote');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_like(format($$select public.delete_ledger_entries(%L, array[%L]::uuid[])$$, :'gid_b', :'e_del1'),
  'lancamento_nao_encontrado_ou_sem_permissao', 'admin de outro grupo não exclui');

-- Sucesso total
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.delete_ledger_entries(:'gid_a', array[:'e_del1', :'e_del2', :'e_del1']::uuid[]) as ok_res \gset
select is((:'ok_res'::jsonb->>'deleted')::int, 2, 'exclui 2 (repetido conta uma vez)');
select is(jsonb_array_length(:'ok_res'::jsonb->'failed'), 0, 'nenhuma falha');
select is((select count(*)::int from public.ledger_entries where id in (:'e_del1', :'e_del2')), 0, 'lançamentos apagados');

-- Falha parcial:
--   1. e_ok: apaga normalmente
--   2. e_no_rev_note: recibo de pagamento emitido, sem review_note, com notes preenchida
--   3. e_with_rev_note: recibo de pagamento emitido, já sinalizado com review_note
--   4. e_debt_paid: gerou dívida já paga, sem notes nem review_note
select public.create_ledger_entry(:'gid_a', '2026-04-03', 'Apagar 3', :'pix_a', null, false, -500,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -500, 'description', 'item 3')), :'acc_a') as e_ok \gset
select public.create_ledger_entry(:'gid_a', '2026-04-04', 'Despesa sem review_note', :'pix_a', null, false, -3000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -3000, 'description', 'oficina')),
  :'acc_a', 'Nota original') as e_no_rev_note \gset
select public.payment_receipt_issue(:'e_no_rev_note', 'Pessoa A', '11144477735', 3000, '2026-04-04',
  'oficina', 'pix') as rec_1 \gset

select public.create_ledger_entry(:'gid_a', '2026-04-05', 'Despesa com review_note', :'pix_a', null, false, -4000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -4000, 'description', 'lanche')),
  :'acc_a') as e_with_rev_note \gset
select public.payment_receipt_issue(:'e_with_rev_note', 'Pessoa B', '11144477735', 4000, '2026-04-05',
  'lanche', 'pix') as rec_2 \gset
select public.flag_ledger_entries_for_review(:'gid_a', array[:'e_with_rev_note']::uuid[], 'Conferir valor') \gset

select public.create_ledger_entry(:'gid_a', '2026-04-06', 'Venda com dívida', :'pix_a', null, false, 1000,
  jsonb_build_array(
    jsonb_build_object('category_id', :'cat_r', 'amount_cents', 1000, 'description', 'camiseta', 'associate_id', :'assoc_a'),
    jsonb_build_object('kind', 'divida', 'category_id', :'cat_r', 'amount_cents', 1500, 'description', 'camiseta', 'associate_id', :'assoc_a')
  ), :'acc_a') as e_debt_paid \gset
select id as debt_1 from public.debts where origin_entry_id = :'e_debt_paid' \gset
select public.create_ledger_entry(:'gid_a', '2026-04-07', 'Pagamento dívida', :'pix_a', null, false, 1500,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_r', 'amount_cents', 1500, 'description', 'quita camiseta',
    'associate_id', :'assoc_a', 'debt_id', :'debt_1')), :'acc_a') as e_pay_debt \gset

select public.delete_ledger_entries(:'gid_a',
  array[:'e_ok', :'e_no_rev_note', :'e_with_rev_note', :'e_debt_paid']::uuid[]) as part_res \gset

-- O app traduz o motivo (chave) e grava a linha com delete_failed_notes; aqui a linha leva a própria chave.
select jsonb_agg(jsonb_build_object('id', f->>'id', 'line', 'Tentativa de exclusão em lote: ' || (f->>'reason'))) as notes_items
  from jsonb_array_elements(:'part_res'::jsonb->'failed') f \gset
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_like(format($$select public.delete_failed_notes(%L, %L)$$, :'gid_a', :'notes_items'),
  'sem_permissao_acoes_em_lote_sao_do_administrador_do', 'editor não grava a observação do lote');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.delete_failed_notes(:'gid_a', :'notes_items'::jsonb), 3, 'grava a linha nos 3 que falharam');
select is(public.delete_failed_notes(:'gid_a', :'notes_items'::jsonb), 0, 'segunda chamada não repete a linha');

select is((:'part_res'::jsonb->>'deleted')::int, 1, '1 excluído na falha parcial');
select is(jsonb_array_length(:'part_res'::jsonb->'failed'), 3, '3 falhas registradas');
select is((select count(*)::int from public.ledger_entries where id = :'e_ok'), 0, 'o que podia sair foi excluído');

-- Sem review_note prévia: vai para para_revisar e inclui no campo notes (sem criar review_note)
select is((select review_status || '|' || coalesce(review_note, '-') from public.ledger_entries where id = :'e_no_rev_note'),
  'para_revisar|-', 'sem review_note: fica para_revisar e review_note continua nulo');
select ok((select notes from public.ledger_entries where id = :'e_no_rev_note') like E'Nota original%\nTentativa de exclusão em lote:%recibo%',
  'sem review_note: inclui tentativa no notes preservando o anterior');

-- Com review_note prévia: fica para_revisar e inclui na review_note (notes inalterado)
select is((select review_status from public.ledger_entries where id = :'e_with_rev_note'),
  'para_revisar', 'com review_note: continua para_revisar');
select ok((select review_note from public.ledger_entries where id = :'e_with_rev_note') like E'Conferir valor\nTentativa de exclusão em lote:%recibo%',
  'com review_note: inclui tentativa na review_note');
select ok((select coalesce(notes, '') from public.ledger_entries where id = :'e_with_rev_note') not like '%Tentativa de exclusão em lote%',
  'com review_note: não duplica no campo padrão notes');

-- Sem notes nem review_note prévios: vai para para_revisar e grava no notes sem linha vazia antes
select is((select review_status || '|' || coalesce(review_note, '-') from public.ledger_entries where id = :'e_debt_paid'),
  'para_revisar|-', 'dívida paga: fica para_revisar sem review_note');
select ok((select notes from public.ledger_entries where id = :'e_debt_paid') like 'Tentativa de exclusão em lote:%divida%',
  'dívida paga: grava tentativa no notes');

-- Auditoria
select is((select count(*)::int from public.audit_events where group_id = :'gid_a'
  and action = 'ledger_entry.delete_failed' and entity_id in (:'e_no_rev_note'::text, :'e_with_rev_note'::text, :'e_debt_paid'::text)),
  3, 'auditoria registra as 3 falhas');

-- Limites de tamanho (500 e 2000)
select tests.logout() \gset
select ok(char_length(public.append_entry_note(repeat('a', 490), 'Tentativa de exclusão em lote: erro longo', 500)) <= 500
  and public.append_entry_note(repeat('a', 490), 'Tentativa de exclusão em lote: erro longo', 500) like E'%…\nTentativa de exclusão em lote: erro longo',
  'respeita limite de 500 caracteres no review_note');
select ok(char_length(public.append_entry_note(repeat('b', 1990), 'Tentativa de exclusão em lote: erro', 2000)) <= 2000
  and public.append_entry_note(repeat('b', 1990), 'Tentativa de exclusão em lote: erro', 2000) like E'%…\nTentativa de exclusão em lote: erro',
  'respeita limite de 2000 caracteres no notes');

select * from finish();
rollback;
