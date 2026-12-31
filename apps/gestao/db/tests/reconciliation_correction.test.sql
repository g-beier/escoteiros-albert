-- pgTAP: conciliar corrige data, conta e nome do lançamento pelo extrato, guarda o que era antes e desfazer devolve.
begin;
select plan(26);
\ir _fixture.psql

create function tests.entry(p_name text, p_date date, p_cents bigint, p_category uuid, p_account uuid) returns uuid language sql as $$
  select public.create_ledger_entry(current_setting('test.gid_a')::uuid, p_date, p_name, current_setting('test.pix_a')::uuid, null, false, p_cents,
    jsonb_build_array(jsonb_build_object('category_id', p_category, 'amount_cents', p_cents, 'description', 'teste')), p_account)
$$;
create function tests.state(p_entry uuid) returns text language sql as $$
  select concat_ws(' | ', e.entry_date, e.name, a.name) from public.ledger_entries e join public.accounts a on a.id = e.account_id where e.id = p_entry
$$;
select set_config('test.gid_a', :'gid_a', true) \gset
insert into public.accounts(group_id, name, kind) values (:'gid_a', 'Banco da correção', 'corrente') returning id as bank \gset
select id as unset from public.accounts where group_id = :'gid_a' and name = 'A definir' \gset
select id as cat_d from public.categories where group_id = :'gid_a' and kind = 'despesa' and active and not transfer order by code limit 1 \gset
select id as cat_r from public.categories where group_id = :'gid_a' and kind = 'receita' and active and not transfer and not donation
  and parent_id is not null and not (id = any(public.fee_category_ids(:'gid_a'))) order by code limit 1 \gset
grant execute on all functions in schema tests to authenticated;

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.import_statement_lines(:'bank', null, null, 'c.ofx', '2026-05-01', '2026-06-30', null, null,
  '[{"date":"2026-05-18","amountCents":-100,"description":"UM"},{"date":"2026-05-19","amountCents":-300,"description":"TRES"},
    {"date":"2026-05-22","amountCents":-200,"description":"QUATRO A"},{"date":"2026-05-20","amountCents":-200,"description":"QUATRO B"},
    {"date":"2026-06-01","amountCents":500,"description":"NOTA"}]') \gset
select id as l1 from public.statement_lines where account_id = :'bank' and description = 'UM' \gset
select id as l3 from public.statement_lines where account_id = :'bank' and description = 'TRES' \gset
select id as l4a from public.statement_lines where account_id = :'bank' and description = 'QUATRO A' \gset
select id as l4b from public.statement_lines where account_id = :'bank' and description = 'QUATRO B' \gset
select id as l5 from public.statement_lines where account_id = :'bank' and description = 'NOTA' \gset

-- 1:1, tudo corrigido
select tests.entry('Conta de luz', '2026-05-16', -100, :'cat_d', :'unset') as e1 \gset
select public.link_reconciliation(array[:'l1']::uuid[], array[:'e1']::uuid[], jsonb_build_object(:'e1', '  Energia  '));
select is(tests.state(:'e1'), '2026-05-18 | Energia | Banco da correção', 'data e conta do banco, nome escolhido');
select is((select correction->'before'->>'name' from public.reconciliation_link_rows where ledger_entry_id = :'e1'), 'Conta de luz', 'a visão mostra o que era antes');
select is((select details->'before'->>'entry_date' from public.ledger_entry_history(:'e1') where action = 'ledger_entry.updated' and details->>'reason' = 'conciliação'),
  '2026-05-16', 'a correção fica no histórico');
select public.unlink_reconciliation(:'l1');
select is(tests.state(:'e1'), '2026-05-16 | Conta de luz | A definir', 'desfazer devolve tudo');
select is((select status::text from public.statement_lines where id = :'l1'), 'aberta', 'e reabre a linha');
select is((select count(*)::int from public.ledger_entry_history(:'e1') where details->>'reason' = 'conciliação desfeita'), 1, 'a devolução fica no histórico');

-- Sem escolher nome, o do Gestão fica; o que alguém mudou depois não é desfeito
select public.link_reconciliation(array[:'l1']::uuid[], array[:'e1']::uuid[]);
select is(tests.state(:'e1'), '2026-05-18 | Conta de luz | Banco da correção', 'sem escolha, o nome não muda');
select public.update_ledger_entry(:'e1', '2026-05-17', 'Luz de maio', :'pix_a', null, false, -100,
  (select jsonb_agg(jsonb_build_object('id', id, 'category_id', category_id, 'amount_cents', amount_cents, 'description', description, 'document', '', 'document_filed', false))
   from public.entry_splits where entry_id = :'e1'), :'bank');
select is((select status::text from public.statement_lines where id = :'l1'), 'conciliada', 'mudar data e nome mantém o vínculo');
select public.unlink_reconciliation(:'l1');
select is(tests.state(:'e1'), '2026-05-17 | Luz de maio | A definir', 'só volta o que ninguém mudou depois');

-- Já igual ao banco: nada a guardar
select tests.entry('Igual', '2026-05-18', -100, :'cat_d', :'bank') as e2 \gset
select public.link_reconciliation(array[:'l1']::uuid[], array[:'e2']::uuid[], jsonb_build_object(:'e2', 'Igual'));
select is((select correction from public.reconciliation_link_rows where ledger_entry_id = :'e2'), null, 'sem diferença, nada é guardado');
select is((select count(*)::int from public.ledger_entry_history(:'e2') where action = 'ledger_entry.updated'), 0, 'nem vai para o histórico');

-- 1:N e N:1
select tests.entry('Parte 1', '2026-05-10', -100, :'cat_d', :'bank') as p1 \gset
select tests.entry('Parte 2', '2026-05-19', -200, :'cat_d', :'unset') as p2 \gset
select public.link_reconciliation(array[:'l3']::uuid[], array[:'p1', :'p2']::uuid[], jsonb_build_object(:'p2', 'Segunda parte'));
select is(tests.state(:'p1') || ' + ' || tests.state(:'p2'), '2026-05-19 | Parte 1 | Banco da correção + 2026-05-19 | Segunda parte | Banco da correção', 'cada lançamento com a sua correção');
select public.delete_ledger_entry(:'p1');
select is(tests.state(:'p2'), '2026-05-19 | Segunda parte | Banco da correção', 'excluir um lançamento solta o outro sem mexer nele');
select tests.entry('Quatro', '2026-05-25', -400, :'cat_d', :'bank') as e4 \gset
select public.link_reconciliation(array[:'l4a', :'l4b']::uuid[], array[:'e4']::uuid[]);
select is(tests.state(:'e4'), '2026-05-20 | Quatro | Banco da correção', 'várias linhas: vale a data da primeira');
select public.unlink_reconciliation(:'l4a');
select is(tests.state(:'e4'), '2026-05-25 | Quatro | Banco da correção', 'e desfazer por qualquer uma devolve');

-- Nota fiscal do mês e linha de dívida acompanham a data
select tests.entry('Com nota', '2026-05-31', 500, :'cat_r', :'bank') as e5 \gset
reset role;
insert into public.revenue_invoices(group_id, category_id, reference_month, number, issued_on, amount_cents)
  values (:'gid_a', :'cat_r', '2026-05-01', '77', '2026-05-31', 500) returning id as nf \gset
update public.entry_splits set revenue_invoice_id = :'nf' where entry_id = :'e5';
insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, origin, origin_entry_id, created_by, updated_by)
  values (:'gid_a', :'assoc_a', '2026-05-31', 900, 'fica devendo', :'cat_r', 'lancamento', :'e5', '00000000-0000-0000-0000-00000000f0a1', '00000000-0000-0000-0000-00000000f0a1') returning id as debt \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.link_reconciliation(array[:'l5']::uuid[], array[:'e5']::uuid[]);
reset role;
select is((select revenue_invoice_id from public.entry_splits where entry_id = :'e5'), null, 'em outro mês, a nota de maio não cobre');
select is((select debt_date from public.debts where id = :'debt'), '2026-06-01'::date, 'a dívida do lançamento segue a data');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.unlink_reconciliation(:'l5');
reset role;
select is((select revenue_invoice_id from public.entry_splits where entry_id = :'e5'), :'nf'::uuid, 'desfazer devolve a nota');
select is((select debt_date from public.debts where id = :'debt'), '2026-05-31'::date, 'e a data da dívida');

-- Desfazer a importação também devolve
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.link_reconciliation(array[:'l4a', :'l4b']::uuid[], array[:'e4']::uuid[], jsonb_build_object(:'e4', 'Do banco'));
select public.delete_statement_import(import_id) from public.statement_lines where id = :'l4a';
select is(tests.state(:'e4'), '2026-05-25 | Quatro | Banco da correção', 'desfazer a importação devolve os dados');

-- Recusas
select public.import_statement_lines(:'bank', null, null, 'd.ofx', '2026-05-01', '2026-05-31', null, null,
  '[{"date":"2026-05-18","amountCents":-100,"description":"DE NOVO"}]') \gset
select id as l6 from public.statement_lines where account_id = :'bank' and description = 'DE NOVO' \gset
select throws_like(format($$select public.link_reconciliation(array[%L]::uuid[], array[%L]::uuid[], jsonb_build_object(%L, 'x'))$$, :'l6', :'e1', :'e1'),
  'informe_um_nome_de_lancamento_com_2_a_200_caracteres', 'nome curto demais');
select throws_like(format($$select public.link_reconciliation(array[%L]::uuid[], array[%L]::uuid[], jsonb_build_object(%L, 'outro'))$$, :'l6', :'e1', :'e4'),
  'lancamento_nao_encontrado_ou_sem_permissao', 'nome de lançamento fora do vínculo');
select is(tests.state(:'e1'), '2026-05-17 | Luz de maio | A definir', 'recusado, nada muda');
select throws_like(format($$select public.apply_statement_data(%L, '{"name":"invadido"}', 'x')$$, :'e1'), 'permission denied%', 'função interna fechada');
select throws_like(format($$select public.undo_statement_data(%L, '{}')$$, :'e1'), 'permission denied%', 'a de desfazer também');
select throws_like(format($$select public.dissolve_reconciliation_sets(array[%L]::uuid[], 'x', true)$$, :'e1'), 'permission denied%', 'e a que solta os vínculos');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select * from finish();
rollback;
