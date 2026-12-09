-- pgTAP: exportar tudo → importar no Financeiro (rubricas, contas, formas, mensalidades, dívidas e lançamentos com
-- ids preservados, linhas de dívida e pagamentos). `npm run test:db`.
begin;
select plan(24);
\ir _fixture.psql

-- Quem saiu do grupo continua citado nos lançamentos antigos.
insert into public.associates(group_id, name, branch, active) values (:'gid_a', 'Saída Exportada', 'adulto', false) returning id as gone \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select '1.' || (count(*) + 1) as new_code from public.categories c
  join public.categories p on p.id = c.parent_id where p.group_id = :'gid_a' and p.code = '1' and not c.transfer \gset
select public.set_fee_year_settings(:'gid_a', 2026, 5000, 0, null) \gset

select public.import_batch(:'gid_a', format($$[
  {"kind":"rubricas","rows":[
    {"line":2,"key":"n:%1$s","parent":"%2$s","position":99,"name":"Rubrica Importada","ledgerCode":null,"active":false,"sellsItems":false,"donation":true}
  ]},
  {"kind":"contas","rows":[
    {"line":2,"name":"Conta Exportada","kind":"poupanca","bank":"Banco X","branch":"1","number":"2","openingBalance":-1500,"openingDate":"2026-01-01","ledgerCode":null,"active":false}
  ]},
  {"kind":"formas-pagamento","rows":[{"line":2,"name":"Forma Exportada","account":"Conta Exportada","active":true}]},
  {"kind":"mensalidades-config","rows":[
    {"line":2,"year":2027,"monthly":6000,"annualDiscount":10,"annualDeadline":"2027-03-31","siblingDiscount":12.5,"siblingFrom":2}
  ]},
  {"kind":"mensalidades-associados","rows":[
    {"line":2,"personId":"%5$s","person":"Saída Exportada","year":2027,"adultPays":true},
    {"line":3,"personId":"%3$s","person":"Associado RLS A","year":2026,"exemption":"Bolsa parcial"}
  ]},
  {"kind":"mensalidades","rows":[
    {"line":2,"personId":"%3$s","person":"Associado RLS A","year":2026,"month":4,"status":"nao_pago","note":"Combinado"},
    {"line":3,"personId":"%3$s","person":"Associado RLS A","year":2026,"month":5,"status":"pago","note":null}
  ]},
  {"kind":"dividas","rows":[
    {"line":2,"personId":"%3$s","person":"Associado RLS A","presetId":"00000000-0000-4000-8000-0000000dd001","date":"2026-04-01",
     "category_id":"%4$s","amount":4800,"description":"Mensalidade abr./2026","feeMonth":"2026-04-01"},
    {"line":3,"personId":"%3$s","person":"Associado RLS A","presetId":"00000000-0000-4000-8000-0000000dd002","date":"2026-04-10",
     "category_code":"%1$s","amount":3500,"description":"Camiseta","agreement":"Paga em 2 vezes"}
  ]},
  {"kind":"lancamentos","rows":[
    {"line":2,"presetId":"00000000-0000-4000-8000-0000000ee001","date":"2026-04-15","name":"Venda e cobrança","account":"Conta Exportada",
     "payment_method":"Forma Exportada","total_cents":1000,"splits":[
       {"category_code":"%1$s","amount_cents":1000,"description":"Boné","personId":"%5$s","person":"Saída Exportada"},
       {"kind":"divida","category_code":"%1$s","amount_cents":2000,"description":"Boné fiado","personId":"%3$s","person":"Associado RLS A",
        "presetDebtId":"00000000-0000-4000-8000-0000000dd003"}
     ]},
    {"line":4,"date":"2026-04-20","name":"Pagamentos","account":"Conta Exportada","payment_method":"Forma Exportada","total_cents":13300,"splits":[
       {"category_id":"%4$s","amount_cents":4800,"description":"Mensalidade abril","personId":"%3$s","person":"Associado RLS A",
        "debt_id":"00000000-0000-4000-8000-0000000dd001"},
       {"category_code":"%1$s","amount_cents":2000,"description":"Boné pago","personId":"%3$s","person":"Associado RLS A",
        "debt_id":"00000000-0000-4000-8000-0000000dd003"},
       {"category_id":"%4$s","amount_cents":6500,"description":"Mensalidades","personId":"%3$s","person":"Associado RLS A",
        "fees":["2026-05-01","2026-06-01"]}
     ]}
  ]}
]$$, :'new_code', (select id from public.categories where group_id = :'gid_a' and code = '1'), :'assoc_a', :'cat_a', :'gone')::jsonb) as done \gset

-- rubricas
select is((select name from public.categories where group_id = :'gid_a' and code = :'new_code'), 'Rubrica Importada', 'rubrica criada com o código do arquivo');
select is((select active from public.categories where group_id = :'gid_a' and code = :'new_code'), false, 'rubrica criada inativa fica inativa no fim do envio');
select is((select donation from public.categories where group_id = :'gid_a' and code = :'new_code'), true, 'doação');
-- contas e formas
select is((select concat_ws(' ', kind, opening_balance_cents, active) from public.accounts where group_id = :'gid_a' and name = 'Conta Exportada'),
  'poupanca -1500 f', 'conta com tipo, saldo inicial e inativa no fim');
select is((select a.name from public.payment_methods m join public.accounts a on a.id = m.default_account_id
  where m.group_id = :'gid_a' and m.name = 'Forma Exportada'), null, 'conta inativa deixa de ser padrão da forma');
-- mensalidades
select is((select concat_ws(' ', monthly_cents, sibling_discount_pct) from public.fee_year_settings where group_id = :'gid_a' and year = 2027),
  '6000 12.50', 'ano das mensalidades');
select ok(exists (select 1 from public.fee_adult_payers where associate_id = :'gone' and year = 2027), 'adulto paga');
select is((select note from public.fee_records where associate_id = :'assoc_a' and year = 2026 and month = 4), 'Combinado', 'observação do mês');
-- dívidas
select is((select concat_ws(' ', amount_cents, description) from public.debts where id = '00000000-0000-4000-8000-0000000dd001'),
  '4800 Mensalidade abr./2026', 'dívida do mês com o id e o valor do arquivo');
select is((select r.month from public.debts d join public.fee_records r on r.id = d.fee_record_id where d.id = '00000000-0000-4000-8000-0000000dd001'),
  4, 'ligada ao mês');
select is((select origin::text from public.debts where id = '00000000-0000-4000-8000-0000000dd002'), 'manual', 'dívida avulsa com o id do arquivo');
select is((select agreement from public.debt_accounts where associate_id = :'assoc_a'), 'Paga em 2 vezes', 'acordo');
-- lançamentos
select is((select name from public.ledger_entries where id = '00000000-0000-4000-8000-0000000ee001'), 'Venda e cobrança', 'lançamento com o id do arquivo');
select is((select origin_entry_id from public.debts where id = '00000000-0000-4000-8000-0000000dd003'),
  '00000000-0000-4000-8000-0000000ee001'::uuid, 'linha de dívida do lançamento com o id do arquivo');
select is((select total_cents::int from public.ledger_entries where id = '00000000-0000-4000-8000-0000000ee001'), 1000, 'dívida fora do total');
select is((select associate_id from public.entry_splits where entry_id = '00000000-0000-4000-8000-0000000ee001'), :'gone'::uuid, 'associado que saiu');
select is(public.debt_paid_cents('00000000-0000-4000-8000-0000000dd003'), 2000::bigint, 'linha de dívida paga pelo lançamento seguinte');
select is((select status::text from public.fee_records where associate_id = :'assoc_a' and year = 2026 and month = 4), 'pago', 'mês pago pela dívida');
select is((select count(*)::int from public.fee_record_splits f join public.fee_records r on r.id = f.fee_record_id
  where r.associate_id = :'assoc_a' and r.year = 2026 and r.month in (5, 6)), 2, 'rateio ligado aos meses que paga');
select is((select status::text from public.fee_records where associate_id = :'assoc_a' and year = 2026 and month = 6), 'pago', 'mês que faltava criado pago');
select is(current_setting('geas.import_id.debts', true), '', 'ids de dívida não sobram');
select is(current_setting('geas.import_any_associate', true), '', 'associado inativo só durante a importação');

-- Reimportar a mesma situação do mês não perde o rateio ligado.
select public.import_batch(:'gid_a', format($$[{"kind":"mensalidades","rows":[
  {"line":3,"personId":"%1$s","person":"Associado RLS A","year":2026,"month":5,"status":"pago","note":"Ok"}]}]$$, :'assoc_a')::jsonb) \gset
select is((select count(*)::int from public.fee_record_splits f join public.fee_records r on r.id = f.fee_record_id
  where r.associate_id = :'assoc_a' and r.year = 2026 and r.month = 5), 1, 'mês reimportado continua ligado ao rateio');

-- Só o administrador do Financeiro importa.
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_like(format($$select public.import_batch(%L, '[{"kind":"contas","rows":[{"line":2,"name":"Outra","kind":"corrente","openingBalance":0,"active":true}]}]')$$, :'gid_a'),
  'importar_lancamentos_e_do_administrador_do_financeiro', 'editor não importa contas');

select * from finish();
rollback;
