-- pgTAP: recibos de pagamento (062): emissão em despesa, numeração própria, linha na observação, cancelamento, trava
-- de exclusão, RLS. Rode com `npm run test:db`.
begin;
select plan(23);
\ir _fixture.psql

select id as cat_desp from public.categories where group_id = :'gid_a' and kind = 'despesa' and parent_id is not null
  order by code limit 1 \gset

-- Editor do Financeiro
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.create_ledger_entry(:'gid_a', '2027-04-10', 'Oficina de nós', :'pix_a', null, false, -25000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_desp', 'amount_cents', -25000, 'description', 'oficina')),
  :'acc_a', 'Pago na hora') as entry_p \gset
select set_config('test.entry_p', :'entry_p', true);

select throws_ok($$select public.payment_receipt_issue(current_setting('test.entry_a')::uuid, 'Pessoa Fictícia',
  '11144477735', 1000, '2026-03-10', 'oficina', 'pix')$$, 'P0001',
  'recibo_de_pagamento_so_para_lancamento_de_despesa', 'receita não leva recibo de pagamento');
select throws_ok($$select public.donation_receipt_issue(current_setting('test.entry_p')::uuid, 'Pessoa Fictícia',
  '11144477735', 1000, '2027-04-10', 'pix')$$, 'P0001',
  'recibo_de_doacao_so_para_lancamento_de_receita', 'despesa não leva recibo de doação');
select throws_ok($$select public.payment_receipt_issue(current_setting('test.entry_p')::uuid, 'Pessoa Fictícia',
  '11144477736', 1000, '2027-04-10', 'oficina', 'pix')$$, 'P0001',
  'cpf_ou_cnpj_de_quem_recebeu_invalido', 'CPF inválido');
select throws_ok($$select public.payment_receipt_issue(current_setting('test.entry_p')::uuid, 'Pessoa Fictícia',
  '11144477735', 1000, '2027-04-10', ' ', 'pix')$$, 'P0001',
  'informe_a_que_se_refere_o_pagamento', 'descrição obrigatória');

-- sem assinatura do presidente: o de pagamento sai mesmo assim (assina quem recebe)
select public.payment_receipt_issue(:'entry_p', 'Pessoa Fictícia', '11144477735', 15000, '2027-04-10',
  'oficina de nós do acampamento', 'dinheiro') as p1 \gset
select public.payment_receipt_issue(:'entry_p', 'Outra Pessoa', '52998224725', 10000, '2027-04-11',
  'material da oficina', 'outra', 'Cheque') as p2 \gset
select results_eq(
  format('select kind, number, year, signature_id is null from public.donation_receipts where id in (%L, %L) order by number', :'p1', :'p2'),
  $$values ('pagamento', 1, 2027, true), ('pagamento', 2, 2027, true)$$,
  'numeração própria, sem assinatura do presidente');
select is((select description from public.donation_receipts where id = :'p1'), 'oficina de nós do acampamento',
  'descrição gravada');
select is((select notes from public.ledger_entries where id = :'entry_p'),
  E'Pago na hora\nRecibo de pagamento nº 001/2027\nRecibo de pagamento nº 002/2027', 'número em uma linha da observação');
select throws_ok($$select public.payment_receipt_issue(current_setting('test.entry_p')::uuid, 'Pessoa Fictícia',
  '11144477735', 1, '2027-04-10', 'oficina', 'pix')$$, 'P0001',
  '{"key": "o_valor_passa_do_total_do_lancamento_r_ja_em_outros_recibos", "args": ["250,00"]}', 'soma dos recibos até o total da despesa');
select is((select count(*)::int from public.ledger_entry_history(:'entry_p') where action = 'ledger_entry.receipt_issued'),
  2, 'emissão no histórico do lançamento');

-- o recibo de doação continua com a sua numeração
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.donation_signature_set(:'gid_a', 'Presidente Fictício', '52998224725',
  decode('89504e470d0a1a0a' || repeat('00', 200), 'hex')) is not null as ok;
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.donation_receipt_issue(:'entry_a', 'Doador Fictício', '11144477735', 1000, '2027-03-10', 'pix') as d1 \gset
select is((select number from public.donation_receipts where id = :'d1'), 1, 'doação numera à parte');

-- trava de exclusão
select throws_ok($$select public.delete_ledger_entry(current_setting('test.entry_p')::uuid)$$, 'P0001',
  '{"key": "lancamento_com_recibo_de_n_emitido_cancele_o_recibo_antes", "args": ["pagamento", "001/2027"]}', 'não apaga despesa com recibo');

-- cancelamento: a linha ganha "(cancelado)", o número não volta
select public.donation_receipt_cancel(:'p2', 'valor errado');
select is((select notes from public.ledger_entries where id = :'entry_p'),
  E'Pago na hora\nRecibo de pagamento nº 001/2027\nRecibo de pagamento nº 002/2027 (cancelado)', 'linha marcada como cancelada');
select is((select details->>'kind' from public.ledger_entry_history(:'entry_p')
  where action = 'ledger_entry.receipt_canceled'), 'pagamento', 'cancelamento auditado com o tipo');
select public.payment_receipt_issue(:'entry_p', 'Outra Pessoa', '52998224725', 10000, '2027-04-11',
  'material da oficina', 'pix') as p3 \gset
select is((select number from public.donation_receipts where id = :'p3'), 3, 'o cancelado não libera o número');

-- a linha que alguém mudou à mão não é tocada no cancelamento
select tests.logout() \gset
reset role;
update public.ledger_entries set notes = 'Recibo 1 (ver pasta)' where id = :'entry_p';
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.donation_receipt_cancel(:'p1', 'teste');
select is((select notes from public.ledger_entries where id = :'entry_p'), 'Recibo 1 (ver pasta)',
  'observação sem a linha exata fica como está');

-- doação pendente só conta recibo de doação
select is((select count(*)::int from public.donation_pending_rows where entry_id = :'entry_p'), 0,
  'despesa nunca é doação pendente');

-- excluído o lançamento (063): o recibo cancelado segue com o id e o histórico continua legível
select public.donation_receipt_cancel(:'p3', 'lançamento errado');
select public.delete_ledger_entry(:'entry_p');
select is((select entry_id from public.donation_receipts where id = :'p1'), :'entry_p'::uuid,
  'recibo mantém o id do lançamento excluído');
select ok(exists(select 1 from public.ledger_entry_history(:'entry_p') where action = 'ledger_entry.deleted'
  and details->'before'->>'name' = 'Oficina de nós'), 'histórico do excluído traz o snapshot');
select is((select count(*)::int from public.ledger_entry_history(:'entry_p') where action = 'ledger_entry.receipt_issued'),
  3, 'histórico do excluído traz as emissões');

-- RLS
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.donation_receipts where kind = 'pagamento'), 3,
  'Consulta do Financeiro lê os recibos de pagamento');
select throws_ok($$select public.payment_receipt_issue(current_setting('test.entry_p')::uuid, 'Pessoa Fictícia',
  '11144477735', 100, '2027-04-10', 'oficina', 'pix')$$, 'P0001',
  'lancamento_nao_encontrado_ou_sem_permissao_para_emitir', 'excluído não recebe recibo');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.donation_receipts), 0, 'outro grupo não vê os recibos');
select is((select count(*)::int from public.ledger_entry_history(current_setting('test.entry_p')::uuid)), 0,
  'outro grupo não lê o histórico do excluído');

select * from finish();
rollback;
