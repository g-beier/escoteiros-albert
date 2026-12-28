-- pgTAP: cada permissão do Financeiro com ela e sem ela, e o que não sai para quem não a tem (docs/permissoes.md, etapa 4).
-- `pg_temp.only` deixa a pessoa só com a lista dada. Rode com `npm run test:db`.
begin;
select plan(64);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.pessoa.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'none', 'none');
create function pg_temp.only(variadic p_codes text[]) returns void language plpgsql as $$
begin
  perform tests.logout();
  delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a4';
  insert into public.membership_permissions
  select current_setting('test.gid_a')::uuid, '00000000-0000-0000-0000-00000000f0a4', code from unnest(p_codes) code;
  perform tests.login('00000000-0000-0000-0000-00000000f0a4');
end $$;

-- extrato com CPF, dívida, lançamento que gera dívida e recibo de doação (tesouraria com tudo)
update public.statement_lines set description = 'Transferência recebida pelo Pix - FULANO TESTE - 529.982.247-25 - BANCO X (0001)' where id = :'line_a';
insert into public.associates(group_id, name, branch, birth_date) values (:'gid_a', 'Outro RLS A', 'escoteiro', '2014-05-01') returning id as outro \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select (public.create_debt_lines(:'gid_a', '2026-03-01', jsonb_build_array(jsonb_build_object('associate_id', :'assoc_a',
  'category_id', :'cat_a', 'description', 'Camiseta', 'amount_cents', 5000))))[1] as divida \gset
select public.create_ledger_entry(:'gid_a', '2026-03-12', 'Com dívida', :'pix_a', null, false, 100, jsonb_build_array(
  jsonb_build_object('category_id', :'cat_a', 'amount_cents', 100, 'description', 'parte'),
  jsonb_build_object('kind', 'divida', 'category_id', :'cat_a', 'associate_id', :'assoc_a', 'amount_cents', 900, 'description', 'resto')), :'acc_a') as fiado \gset
select public.create_ledger_entry(:'gid_a', '2026-03-13', 'Livre', :'pix_a', null, false, 100, jsonb_build_array(
  jsonb_build_object('category_id', :'cat_a', 'amount_cents', 100, 'description', 'livre')), :'acc_a') as livre \gset
select public.donation_signature_set(:'gid_a', 'Presidente Teste', '11144477735', decode('89504e470d0a1a0a' || repeat('00', 200), 'hex')) \gset
select tests.logout() \gset

select pg_temp.only(variadic '{}') \gset
select ok(not exists(select 1 from public.accounts) and not exists(select 1 from public.categories) and not exists(select 1 from public.ledger_entries)
  and not exists(select 1 from public.finance_associate_rows), 'sem nada: não lê nada');

select pg_temp.only('financeiro:ver-resumo') \gset
select is((select sum(amount_cents)::int from public.realized_by_month(:'gid_a', 2026)), 3200, 'resumo: totais do ano');

select pg_temp.only('financeiro:ver-resumo') \gset
select is((public.account_balance_before(:'acc_a', '2027-01-01')->>'balance_cents')::int, 3200, 'resumo: saldo da conta');

select pg_temp.only('financeiro:ver-resumo') \gset
select ok(not exists(select 1 from public.ledger_entries) and not exists(select 1 from public.entry_splits) and not exists(select 1 from public.finance_associate_rows), 'resumo: nenhum lançamento nem pessoa');

select pg_temp.only('mensalidades:ver') \gset
select is((select count(*)::int from public.realized_by_month(:'gid_a', 2026)), 0, 'sem o resumo: sem totais');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select is((select associate_name from public.entry_split_rows where split_id = :'split_a'), 'Associado RLS A', 'lançamentos: nome de quem é o rateio');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select is((select external_ids[1] from public.ledger_entry_rows where entry_id = :'entry_a'), 'RLS1', 'lançamentos: ID OFX');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select ok((select reconciled from public.ledger_entry_rows where entry_id = :'entry_a'), 'lançamentos: conciliado');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select ok(not exists(select 1 from public.associates) and not exists(select 1 from public.statement_lines)
  and not exists(select 1 from public.reconciliation_link_rows), 'lançamentos: nem ficha, nem extrato');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select is((select line_description from public.entry_statement_lines(:'entry_a')), 'Transferência recebida pelo Pix - FULANO TESTE - *** - BANCO X (0001)', 'extrato no lançamento: sem CPF');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select ok((select string_agg(details::text, '') from public.ledger_entry_history(:'entry_a')) not like '%529.982%', 'histórico do lançamento: sem CPF');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'extrato:conciliar') \gset
select ok((select line_description from public.entry_statement_lines(:'entry_a')) like '%529.982.247-25%', 'quem concilia vê o CPF');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'recibos:ver', 'recibos:emitir') \gset
select ok((select line_description from public.entry_statement_lines(:'entry_a')) like '%529.982.247-25%', 'quem emite recibo vê o CPF');

select pg_temp.only('financeiro:ver-resumo') \gset
select is((select count(*)::int from public.entry_statement_lines(:'entry_a')), 0, 'só resumo: nem as linhas');

select tests.logout() \gset
select is(public.mask_cpf('***.982.247-**'), '***', 'mascara ***.982.247-**');

select tests.logout() \gset
select is(public.mask_cpf('52998224725 x'), '*** x', 'mascara 52998224725 x');

select tests.logout() \gset
select is(public.mask_cpf('11.222.333/0001-81 fd0f7bd0-12c5-449f-8d49-123456789012 300000'), '11.222.333/0001-81 fd0f7bd0-12c5-449f-8d49-123456789012 300000', 'CNPJ, UUID e valor ficam');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select throws_like(format($$select public.create_ledger_entry(%L, '2026-03-20', 'Novo', %L, null, false, 100, '[{"category_id":"%s","amount_cents":100,"description":"novo"}]', %L)$$, :'gid_a', :'pix_a', :'cat_a', :'acc_a'),
  'sem_permissao_para_lancar_neste_grupo', 'sem lancar: não lança');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar') \gset
select lives_ok(format($$select public.create_ledger_entry(%L, '2026-03-20', 'Novo', %L, null, false, 100, '[{"category_id":"%s","amount_cents":100,"description":"novo"}]', %L)$$, :'gid_a', :'pix_a', :'cat_a', :'acc_a'), 'lancar: lança');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar') \gset
select is((select review_status from public.ledger_entries where name = 'Novo'), 'para_revisar', 'sem revisar: fica para revisar');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar') \gset
select throws_like(format($$select public.review_ledger_entries(%L, array(select id from public.ledger_entries where name = 'Novo'))$$, :'gid_a'),
  'sem_permissao_para_revisar%', 'sem revisar: não revisa');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos') \gset
select lives_ok(format($$select public.review_ledger_entries(%L, array(select id from public.ledger_entries where name = 'Novo'))$$, :'gid_a'), 'revisar: revisa um');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos') \gset
select throws_like(format($$select public.review_ledger_entries(%L, array[%L, %L]::uuid[])$$, :'gid_a', :'livre', :'fiado'),
  'revisar_em_lote%', 'revisar vários pede o lote');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos', 'financeiro:editar-em-lote') \gset
select lives_ok(format($$select public.review_ledger_entries(%L, array[%L, %L]::uuid[])$$, :'gid_a', :'livre', :'fiado'), 'lote: revisa vários');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar') \gset
select throws_like(format($$select public.create_ledger_entry(%L, '2026-03-20', 'Fiado', %L, null, false, 100, '[{"category_id":"%s","amount_cents":100,"description":"parte"},{"kind":"divida","category_id":"%s","associate_id":"%s","amount_cents":100,"description":"devo"}]', %L)$$, :'gid_a', :'pix_a', :'cat_a', :'cat_a', :'assoc_a', :'acc_a'),
  'sem_permissao_para_lancar_dividas', 'sem ver nomes: não cria dívida no lançamento');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'dividas:ver', 'dividas:ver-nomes') \gset
select lives_ok(format($$select public.create_ledger_entry(%L, '2026-03-20', 'Fiado', %L, null, false, 100, '[{"category_id":"%s","amount_cents":100,"description":"parte"},{"kind":"divida","category_id":"%s","associate_id":"%s","amount_cents":100,"description":"devo"}]', %L)$$, :'gid_a', :'pix_a', :'cat_a', :'cat_a', :'assoc_a', :'acc_a'), 'com nomes: cria');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar') \gset
select throws_like(format($$select public.update_ledger_entry(%L, '2026-03-12', 'Mudou', %L, null, false, 100, '[{"category_id":"%s","amount_cents":100,"description":"parte"}]', %L)$$, :'fiado', :'pix_a', :'cat_a', :'acc_a'),
  'sem_permissao_para_lancar_dividas', 'sem ver nomes: não apaga a dívida ao mudar o lançamento');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos') \gset
select throws_like(format($$select public.delete_ledger_entry(%L)$$, :'fiado'),
  'sem_permissao_para_lancar_dividas', 'nem ao excluir');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select ok((select associate_id is null and amount_cents = 900 from public.entry_debt_lines(:'fiado')), 'linha de dívida do lançamento: sem a pessoa');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos') \gset
select throws_like(format($$select public.create_account(%L, 'Outra', 'caixa', null, null, null, 0, null, null)$$, :'gid_a'),
  'sem_permissao%', 'sem configurar: não cria conta');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:configurar') \gset
select lives_ok(format($$select public.create_account(%L, 'Outra', 'caixa', null, null, null, 0, null, null)$$, :'gid_a'), 'configurar: cria conta');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:configurar') \gset
select is((select uses::int from public.finance_usage(:'gid_a') where kind = 'extrato'), 2, 'configurar: contagem de uso sem ler o extrato');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:configurar') \gset
select throws_like(format($$select public.ignore_statement_line(%L, 'tarifa')$$, :'line_a2'),
  'linha_do_extrato%', 'sem conciliar: não ignora linha');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'extrato:conciliar') \gset
select lives_ok(format($$select public.ignore_statement_line(%L, 'tarifa')$$, :'line_a2'), 'conciliar: ignora');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'extrato:conciliar') \gset
select is((select count(*)::int from public.statement_lines), 2, 'conciliar: lê o extrato');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'recibos:ver') \gset
select throws_like(format($$select public.donation_receipt_issue(%L, 'Doador Teste', '52998224725', 1000, '2026-03-10', 'pix')$$, :'livre'),
  '%permissao%', 'ver recibos não emite');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'recibos:ver') \gset
select is((select count(*)::int from public.donation_signatures), 1, 'recibos:ver: lê a assinatura');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select is((select count(*)::int from public.donation_signatures), 0, 'sem recibos:ver: nem a assinatura');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'recibos:ver', 'recibos:emitir') \gset
select throws_like(format($$select public.donation_signature_set(%L, 'Outra', '11144477735', decode('89504e470d0a1a0a' || repeat('00', 200), 'hex'))$$, :'gid_a'),
  '%', 'emitir não troca a assinatura');

select pg_temp.only('financeiro:ver-resumo', 'recibos:ver', 'recibos:configurar') \gset
select lives_ok(format($$select public.donation_signature_set(%L, 'Outra', '11144477735', decode('89504e470d0a1a0a' || repeat('00', 200), 'hex'))$$, :'gid_a'), 'recibos:configurar: troca');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'dividas:ver') \gset
select ok(not exists(select 1 from public.fee_records) and not exists(select 1 from public.fee_exemptions) and not exists(select 1 from public.fee_associate_prices), 'sem mensalidades:ver: nem quem paga, nem isento');

select pg_temp.only('mensalidades:ver') \gset
select ok(not exists(select 1 from public.fee_records) and not exists(select 1 from public.fee_exemptions) and not exists(select 1 from public.fee_associate_prices)
  and not exists(select 1 from public.fee_record_splits) and not exists(select 1 from public.finance_associate_rows) and public.fee_month_cents(:'assoc_a', 2026) is null,
  'mensalidades:ver sem ver-nomes: as tabelas, que dizem de quem é, não abrem');
select pg_temp.only('mensalidades:ver', 'dividas:ver', 'dividas:ver-nomes') \gset
select ok(exists(select 1 from public.fee_records) and exists(select 1 from public.fee_exemptions), 'mensalidades:ver com ver-nomes: lê');

select pg_temp.only('financeiro:ver-resumo') \gset
select ok((select d->'associates' @> '[{"name":""}]' and d::text not like '%RLS A%' and d::text not like '%2014-05-01%' and d::text not like '%' || :'assoc_a' || '%'
    and d::text not like '%Irmãos%' and jsonb_array_length(d->'records') = 1 from public.fee_year_data(:'gid_a', 2026) d), 'resumo: calcula os atrasados sem saber de quem');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'associados:ver-lista', 'mensalidades:ver', 'dividas:ver') \gset
select ok((select d->'associates'->0->>'name' ~ '^Associado [0-9]+$' and d::text not like '%RLS A%' and d::text not like '%2014-05-01%' and d::text not like '%' || :'assoc_a' || '%'
    and d::text not like '%Irmãos%' and jsonb_array_length(d->'records') = 1 from public.fee_year_data(:'gid_a', 2026) d), 'grade sem ver-nomes: "Associado N", sem nome, nascimento, id nem motivo');
select ok(not exists(select 1 from public.entry_splits s, public.fee_year_data(:'gid_a', 2026) d where d::text like '%' || s.id || '%' or d::text like '%' || s.entry_id || '%'),
  'grade sem ver-nomes: pagamento sem o id do lançamento, que diria de quem é');
select is((select string_agg(v->>'name', ',' order by v->>'name') from jsonb_array_elements(public.fee_year_data(:'gid_a', 2026)->'associates') v),
  (select string_agg(v->>'name', ',' order by v->>'name') from jsonb_array_elements(public.fee_year_data(:'gid_a', 2025)->'associates') v), 'grade sem ver-nomes: o número de cada um não muda de um ano para o outro');
select pg_temp.only('mensalidades:ver', 'dividas:ver', 'dividas:ver-nomes') \gset
select ok(public.fee_year_data(:'gid_a', 2026)->'associates' @> jsonb_build_array(jsonb_build_object('id', :'assoc_a', 'name', 'Associado RLS A')), 'mensalidades:ver com ver-nomes: com nome');

select pg_temp.only('dividas:ver') \gset
select ok(public.fee_year_data(:'gid_a', 2026) is null, 'sem resumo nem mensalidades: nada');

select pg_temp.only('mensalidades:ver') \gset
select throws_like(format($$select public.set_fee_record(%L, 2026, 4, 'pago', null, '{}')$$, :'assoc_a'),
  'associado_nao_encontrado_ou_sem_permissao', 'ver mensalidades não muda');

select pg_temp.only('mensalidades:ver', 'mensalidades:editar') \gset
select lives_ok(format($$select public.set_fee_record(%L, 2026, 4, 'pago', null, '{}')$$, :'assoc_a'), 'mensalidades:editar: muda');

select pg_temp.only('mensalidades:ver', 'mensalidades:editar') \gset
select throws_like(format($$select public.set_fee_year_settings(%L, 2028, 3000, null, null)$$, :'gid_a'),
  'sem_permissao%', 'editar não configura valores');

select pg_temp.only('mensalidades:configurar') \gset
select lives_ok(format($$select public.set_fee_year_settings(%L, 2028, 3000, null, null)$$, :'gid_a'), 'mensalidades:configurar: muda o valor do ano');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos') \gset
select is((select count(*)::int from public.debt_rows(:'gid_a')), 0, 'sem dividas:ver: nenhuma dívida');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'dividas:ver') \gset
select ok((select bool_and(associate_id is null and associate_name is null and payments is null and origin_entry_id is null and debtor_number = 1) and count(*) >= 2
  from public.debt_rows(:'gid_a')) and not exists(select 1 from public.debts), 'dividas:ver: Devedor 1, sem nome');

select pg_temp.only('dividas:ver', 'dividas:ver-nomes') \gset
select ok((select bool_and(associate_name = 'Associado RLS A') from public.debt_rows(:'gid_a')), 'dividas:ver-nomes: com nome');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'dividas:ver', 'dividas:ver-nomes') \gset
select throws_like(format($$select public.delete_debt(%L)$$, :'divida'),
  'divida_nao_encontrada_ou_sem_permissao', 'lançar e ver nomes não exclui dívida');

select pg_temp.only('dividas:ver', 'dividas:ver-nomes', 'dividas:editar') \gset
select lives_ok(format($$select public.delete_debt(%L)$$, :'divida'), 'dividas:editar: exclui');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'dividas:ver') \gset
select throws_like(format($$select public.create_debt_lines(%L, '2026-03-01', '[{"associate_id":"%s","category_id":"%s","description":"Nova","amount_cents":100}]')$$, :'gid_a', :'assoc_a', :'cat_a'),
  'sem_permissao_para_lancar_no_financeiro', 'sem ver nomes: não anota dívida');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'dividas:ver', 'dividas:ver-nomes') \gset
select lives_ok(format($$select public.create_debt_lines(%L, '2026-03-01', '[{"associate_id":"%s","category_id":"%s","description":"Nova","amount_cents":100}]')$$, :'gid_a', :'assoc_a', :'cat_a'), 'lançar e ver nomes: anota');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:configurar') \gset
select is((select count(*)::int from public.audit_events), 0, 'configurar sozinha não lê a auditoria com nomes');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'dividas:ver', 'dividas:ver-nomes', 'financeiro:revisar-lancamentos', 'mensalidades:ver', 'historico:ver') \gset
select ok(exists(select 1 from public.audit_events), 'quem revisa e vê os nomes lê');

select pg_temp.only('financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:configurar') \gset
select throws_like(format($$select public.finance_publication_set(%L, (date_trunc('month', current_date) - interval '1 day')::date)$$, :'gid_a'),
  'so_o_administrador%', 'sem publicar: não publica as contas');

select pg_temp.only('site:publicar-contas') \gset
select lives_ok(format($$select public.finance_publication_set(%L, (date_trunc('month', current_date) - interval '1 day')::date)$$, :'gid_a'), 'site:publicar-contas: publica');

select tests.logout() \gset
select * from finish();
rollback;
