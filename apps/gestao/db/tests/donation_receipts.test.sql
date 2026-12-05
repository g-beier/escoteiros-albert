-- pgTAP: recibos de doação (046, 048): assinatura do presidente, emissão numerada por ano, cancelamento, CNPJ,
-- rubricas de doação, dispensa (doação de empresa), doações sem recibo, RLS.
-- Rode com `npm run test:db`.
begin;
select plan(39);
\ir _fixture.psql

-- CPF (dígitos verificadores)
select ok(public.cpf_valid('52998224725'), 'CPF válido');
select ok(not public.cpf_valid('52998224724'), 'dígito errado');
select ok(not public.cpf_valid('11111111111'), 'repetido');
select ok(not public.cpf_valid('529.982.247-25'), 'só dígitos');
select ok(public.cnpj_valid('64376475000160'), 'CNPJ válido');
select ok(not public.cnpj_valid('11222333000182'), 'CNPJ com dígito errado');

-- Assinatura: só o administrador do Financeiro
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_ok($$select public.donation_receipt_issue(current_setting('test.entry_a')::uuid, 'Doador Fictício',
  '11144477735', 1000, '2026-03-10', 'pix')$$,
  'P0001', 'Cadastre a assinatura do presidente em Configurações › Recibos antes de emitir', 'sem assinatura não emite');
select throws_ok($$select public.donation_signature_set(current_setting('test.gid_a')::uuid, 'Presidente Fictício',
  '52998224725', decode('89504e470d0a1a0a' || repeat('00', 200), 'hex'))$$,
  'P0001', 'Sem permissão: a assinatura dos recibos é do administrador do Financeiro', 'Editor não troca a assinatura');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok($$select public.donation_signature_set(current_setting('test.gid_a')::uuid, 'Presidente Fictício',
  '52998224725', null)$$, 'P0001', 'Envie a imagem da assinatura (PNG)', 'primeira versão precisa da imagem');
select throws_ok($$select public.donation_signature_set(current_setting('test.gid_a')::uuid, 'Presidente Fictício',
  '52998224725', decode(repeat('ff', 200), 'hex'))$$, 'P0001', 'A assinatura precisa ser um PNG', 'só PNG');
select public.donation_signature_set(:'gid_a', 'Presidente Fictício', '52998224725',
  decode('89504e470d0a1a0a' || repeat('00', 200), 'hex')) as sig1 \gset
select isnt(:'sig1'::uuid, null, 'assinatura gravada');

-- Emissão (Editor)
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_ok($$select public.donation_receipt_issue(current_setting('test.entry_a')::uuid, 'Doador Fictício',
  '11144477736', 1000, '2026-03-10', 'pix')$$, 'P0001', 'CPF ou CNPJ do doador inválido', 'CPF inválido');
select throws_ok($$select public.donation_receipt_issue(current_setting('test.entry_a')::uuid, 'Doador Fictício',
  '11144477735', 1000, '2026-03-10', 'outra', '')$$, 'P0001', 'Especifique a outra forma de pagamento',
  'outra forma exige texto');
select public.donation_receipt_issue(:'entry_a', 'Doador Fictício', '11144477735', 1000, '2026-03-10', 'pix') as r1 \gset
select public.donation_receipt_issue(:'entry_a', 'Outra Doadora', '52998224725', 2000, '2026-03-11', 'outra', 'Cheque') as r2 \gset
select results_eq($$select number, year from public.donation_receipts order by number$$,
  $$values (1, 2026), (2, 2026)$$, 'numeração sequencial no ano');
select is((select signature_id from public.donation_receipts where id = :'r1'), :'sig1'::uuid, 'aponta a assinatura usada');
select is((select entry_reference from public.donation_receipts where id = :'r1'), '10/03/2026 · Lançamento RLS A',
  'referência do lançamento');
select throws_ok($$select public.donation_receipt_issue(current_setting('test.entry_a')::uuid, 'Doador Fictício',
  '11144477735', 1, '2026-03-10', 'pix')$$, 'P0001',
  'O valor passa do total do lançamento (R$ 30,00 já em outros recibos)', 'soma dos recibos até o total');
select is((select count(*)::int from public.ledger_entry_history(:'entry_a') where action = 'ledger_entry.receipt_issued'),
  2, 'emissão no histórico do lançamento');

-- Lançamento com recibo válido não é apagado
select throws_ok($$select public.delete_ledger_entry(current_setting('test.entry_a')::uuid)$$, 'P0001',
  'Lançamento com recibo de doação nº 001/2026 emitido: cancele o recibo antes', 'não apaga lançamento com recibo');

-- Cancelamento: número não volta
select throws_ok(format('select public.donation_receipt_cancel(%L, %L)', :'r2', ''), 'P0001',
  'Informe o motivo do cancelamento', 'motivo obrigatório');
select public.donation_receipt_cancel(:'r2', 'valor errado');
select is((select cancel_reason from public.donation_receipts where id = :'r2'), 'valor errado', 'cancelado com motivo');
select public.donation_receipt_issue(:'entry_a', 'Outra Doadora', '52998224725', 1500, '2026-03-11', 'dinheiro') as r3 \gset
select is((select number from public.donation_receipts where id = :'r3'), 3, 'o cancelado não libera o número');

-- Nova assinatura (só nome) não muda os recibos já emitidos
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.donation_signature_set(:'gid_a', 'Novo Presidente', '11144477735', null) as sig2 \gset
select is((select png from public.donation_signatures where id = :'sig2'),
  (select png from public.donation_signatures where id = :'sig1'), 'troca de nome reaproveita a imagem');
select is((select signature_id from public.donation_receipts where id = :'r1'), :'sig1'::uuid, 'recibo antigo mantém a versão');

-- Rubricas de doação e doações sem recibo (048)
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select ok((select donation from public.categories where group_id = :'gid_a' and code = '1.8'), '1.8 Doações nasce marcada');
select id as cat_don from public.categories where group_id = :'gid_a' and code = '1.8' \gset
select is((select count(*)::int from public.donation_pending_rows where entry_id = :'entry_a'), 0,
  'lançamento fora de rubrica de doação não pede recibo');
select public.create_ledger_entry(:'gid_a', '2026-04-05', 'Doação RLS', :'pix_a', null, false, 5000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_don', 'amount_cents', 5000, 'description', 'doação')),
  :'acc_a') as entry_d \gset
select set_config('test.entry_d', :'entry_d', true);
select results_eq(format('select donation_cents, receipted_cents from public.donation_pending_rows where entry_id = %L', :'entry_d'),
  $$values (5000::bigint, 0::bigint)$$, 'doação sem recibo aparece pendente');
select public.donation_receipt_issue(:'entry_d', 'Empresa Fictícia Ltda', '11222333000181', 2000, '2026-04-05', 'pix') as r4 \gset
select is((select donor_document from public.donation_receipts where id = :'r4'), '11222333000181', 'recibo para CNPJ');
select results_eq(format('select receipted_cents from public.donation_pending_rows where entry_id = %L', :'entry_d'),
  $$values (2000::bigint)$$, 'recibo parcial: continua pendente pelo resto');
select throws_ok($$select public.donation_waiver_set(current_setting('test.entry_d')::uuid, 'Empresa Fictícia Ltda',
  '11222333000181')$$, 'P0001', 'O lançamento já tem recibo emitido: cancele o recibo antes de dispensar',
  'não dispensa com recibo válido');
select public.donation_receipt_cancel(:'r4', 'era dispensa');
select throws_ok($$select public.donation_waiver_set(current_setting('test.entry_d')::uuid, 'Empresa Fictícia Ltda',
  '52998224725')$$, 'P0001', 'CNPJ da empresa inválido', 'dispensa só com CNPJ');
select public.donation_waiver_set(:'entry_d', 'Empresa Fictícia Ltda', '11222333000181');
select is((select count(*)::int from public.donation_pending_rows where entry_id = :'entry_d'), 0,
  'doação de empresa dispensada sai das pendentes');
select throws_ok($$select public.donation_receipt_issue(current_setting('test.entry_d')::uuid, 'Doador Fictício',
  '11144477735', 1000, '2026-04-05', 'pix')$$, 'P0001',
  'Este lançamento está dispensado de recibo (doação de empresa): desfaça a dispensa antes', 'dispensado não emite');
select is((select count(*)::int from public.ledger_entry_history(:'entry_d') where action = 'ledger_entry.receipt_waived'),
  1, 'dispensa no histórico do lançamento');
select public.donation_waiver_remove(:'entry_d');
select is((select count(*)::int from public.donation_pending_rows where entry_id = :'entry_d'), 1,
  'desfeita a dispensa, volta a pedir recibo');
select public.donation_waiver_set(:'entry_d', 'Empresa Fictícia Ltda', '11222333000181');

-- RLS: consulta lê, outro grupo não
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.donation_receipts), 4, 'Consulta do Financeiro lê os recibos');
select is((select count(*)::int from public.donation_receipt_waivers), 1, 'Consulta do Financeiro lê as dispensas');
select throws_ok($$select public.donation_waiver_remove(current_setting('test.entry_d')::uuid)$$, 'P0001',
  'Dispensa não encontrada ou sem permissão', 'Consulta não desfaz a dispensa');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.donation_receipts) + (select count(*)::int from public.donation_signatures)
  + (select count(*)::int from public.donation_receipt_waivers), 0, 'outro grupo não vê recibos, assinaturas nem dispensas');

select * from finish();
rollback;
