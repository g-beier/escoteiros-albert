-- pgTAP: histórico evento a evento: conforme o que a pessoa vê, cada evento sai inteiro, sem nome ou não sai.
-- Rode com `npm run test:db`.
begin;
select plan(38);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a5', 'rls.pessoa.h@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'none');
create function pg_temp.only(variadic p_codes text[]) returns void language plpgsql as $$
begin
  perform tests.logout();
  delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a5';
  insert into public.membership_permissions
  select current_setting('test.gid_a')::uuid, '00000000-0000-0000-0000-00000000f0a5', code from unnest(p_codes) code;
  perform tests.login('00000000-0000-0000-0000-00000000f0a5');
end $$;
-- ações do histórico do módulo que a pessoa lê (só as deste teste, pelo autor)
create function pg_temp.seen(p_module text) returns text language sql as $$
  select coalesce(string_agg(action, ' ' order by action), '') from public.audit_log(current_setting('test.gid_a')::uuid, p_module, p_actor => '00000000-0000-0000-0000-00000000f0a1', p_limit => 200)
  where details ? 'teste' or action in ('fee.recorded', 'debt.created', 'debt_account.updated')
$$;

update public.associates set name = 'Devedora Fictícia' where id = :'assoc_a';
delete from public.audit_events where group_id = :'gid_a';
insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
select :'gid_a', '00000000-0000-0000-0000-00000000f0a1', v.* from (values
  ('fee.recorded', 'associate', :'assoc_a', format('{"year":2026,"month":3,"nome_novo":"Devedora Fictícia","before":null,"after":{"status":"nao_pago","note":"mãe da Devedora avisou","split_ids":["%s"]}}', :'assoc_a')::jsonb),
  ('fee.settings_updated', 'group', :'gid_a', '{"teste":1}'),
  ('debt.created', 'debt', gen_random_uuid()::text, format('{"reason":"Devedora pediu","after":{"associate_id":"%s","amount_cents":2500,"description":"Lenço","origin_entry_id":"%s","payments":[{"split":"x"}]}}', :'assoc_a', :'entry_a')::jsonb),
  ('debt_account.updated', 'associate', :'assoc_a', '{"before":null,"after":"3x de R$ 50,00"}'),
  ('ledger_entry.receipt_issued', 'ledger_entry', :'entry_a', '{"teste":1,"donor_name":"Doador Fictício","notes_line":"CPF 123.456.789-09","number":1}'),
  ('associate.updated', 'associate', :'assoc_a', '{"teste":1,"after":{"name":"Devedora Fictícia"}}'),
  ('enrollment.payment', 'associate', :'assoc_a', '{"teste":1,"owed_cents":2000,"paid_cents":3000,"flow":"efetivacao"}'),
  ('enrollment.checked', 'associate', :'assoc_a', '{"teste":1,"key":"pagamento","note":"R$ 20,00 em dívida"}'),
  ('control_status.set', 'associate', :'assoc_a', '{"teste":1}'),
  ('attendance.youth_set', 'attendance', null, '{"teste":1,"names":["Devedora Fictícia"]}'),
  ('training.need_reviewed', 'associate', :'assoc_a', '{"teste":1}'),
  ('section.created', 'section', gen_random_uuid()::text, '{"teste":1,"name":"Seção"}'),
  ('task.created', 'task', gen_random_uuid()::text, '{"teste":1}'),
  ('inventory.edicao', 'inventory_material', gen_random_uuid()::text, '{"teste":1}')
) v(action, entity_type, entity_id, details);
create temp table lido (id bigint, action text, entity_id text, entity_label text, entity_live boolean, details jsonb);
grant all on lido to authenticated;
create function pg_temp.read_finance() returns void language sql as $$
  delete from lido;
  insert into lido select id, action, entity_id, entity_label, entity_live, details from public.audit_log(current_setting('test.gid_a')::uuid, 'financeiro', p_limit => 200);
$$;

-- ================================================================ quem abre
select pg_temp.only('financeiro:ver-lancamentos', 'mensalidades:ver', 'dividas:ver', 'associados:ver-fichas', 'inventario:ver', 'acoes:ver') \gset
select is(pg_temp.seen('financeiro') || pg_temp.seen('associados') || pg_temp.seen('inventario') || pg_temp.seen('acoes'), '', 'sem historico:ver: nada');
select pg_temp.only('historico:ver') \gset
select is(pg_temp.seen('financeiro') || pg_temp.seen('associados') || pg_temp.seen('inventario') || pg_temp.seen('acoes'), '', 'só historico:ver: nada');
select pg_temp.only('historico:ver', 'inventario:ver', 'acoes:ver') \gset
select is(pg_temp.seen('inventario'), 'inventory.edicao', 'Inventário: basta vê-lo');
select is(pg_temp.seen('acoes'), 'task.created', 'Ações: basta vê-las');
select is(pg_temp.seen('financeiro') || pg_temp.seen('associados'), '', 'e não abre os outros módulos');

-- ================================================================ Financeiro
select pg_temp.only('historico:ver', 'financeiro:ver-lancamentos') \gset
select is(pg_temp.seen('financeiro'), 'ledger_entry.receipt_issued', 'só lançamentos: sem mensalidades nem dívidas');
select pg_temp.read_finance() \gset
select ok((select not details ? 'donor_name' and details->>'notes_line' = 'CPF ***' from lido), 'recibo sem recibos:ver: sem o nome, CPF coberto');
select ok((select not details ? 'donor_name' from public.ledger_entry_history(:'entry_a') where action = 'ledger_entry.receipt_issued'), 'página do lançamento: também sem o nome do recibo');
select is((select count(*)::int from public.audit_events where action = 'ledger_entry.receipt_issued'), 0, 'direto na tabela: evento parcial não sai');
select pg_temp.only('historico:ver', 'financeiro:ver-lancamentos', 'recibos:ver') \gset
select pg_temp.read_finance() \gset
select is((select details->>'donor_name' || '|' || (details->>'notes_line') from lido), 'Doador Fictício|CPF ***', 'com recibos:ver: o nome, CPF ainda coberto');
select is((select details->>'donor_name' from public.ledger_entry_history(:'entry_a') where action = 'ledger_entry.receipt_issued'), 'Doador Fictício', 'página do lançamento: com o nome');

-- Comissão Fiscal: mensalidades e dívidas, sem os nomes de quem deve
select pg_temp.only('historico:ver', 'financeiro:ver-lancamentos', 'recibos:ver', 'dividas:ver', 'mensalidades:ver') \gset
select is(pg_temp.seen('financeiro'), 'debt_account.updated debt.created fee.recorded fee.settings_updated ledger_entry.receipt_issued', 'Comissão Fiscal: todos os eventos do Financeiro');
select pg_temp.read_finance() \gset
select is((select string_agg(distinct entity_label, ',') from lido where action in ('fee.recorded', 'debt.created', 'debt_account.updated')), 'Nome oculto', 'sem ver quem deve: nome oculto');
select ok((select bool_and(entity_id is null and not entity_live) from lido where action in ('fee.recorded', 'debt.created', 'debt_account.updated')), 'sem o registro nem o link');
select is((select count(*)::int from lido where action in ('fee.recorded', 'debt.created', 'debt_account.updated') and (details::text ilike '%devedora%' or details::text like '%' || :'assoc_a' || '%')), 0, 'nome e id não saem em campo nenhum');
select is((select details from lido where action = 'fee.recorded'), '{"year":2026,"month":3,"before":null,"after":{"status":"nao_pago"}}'::jsonb, 'mensalidade: mês e situação; observação e campo desconhecido ficam de fora');
select is((select details from lido where action = 'debt.created'), '{"after":{"amount_cents":2500,"description":"Lenço"}}'::jsonb, 'dívida: valor e descrição, como em Devedores; sem motivo nem lançamento');
select is((select details->>'after' from lido where action = 'debt_account.updated'), '3x de R$ 50,00', 'acordo: como em Devedores');
select is((select count(*)::int from public.audit_log(:'gid_a', 'financeiro', p_entity_id => :'assoc_a')), 0, 'filtrar pelo registro não revela de quem é');
select is((select count(*)::int from public.audit_events where action in ('fee.recorded', 'debt.created', 'debt_account.updated')), 0, 'direto na tabela: evento sem nome não sai');
select pg_temp.only('historico:ver', 'dividas:ver') \gset
select is(pg_temp.seen('financeiro'), 'debt_account.updated debt.created', 'só dívidas');
select pg_temp.only('historico:ver', 'dividas:ver', 'dividas:ver-nomes', 'mensalidades:ver') \gset
select pg_temp.read_finance() \gset
select is((select string_agg(distinct entity_label, ',') from lido where action in ('fee.recorded', 'debt.created', 'debt_account.updated')), 'Devedora Fictícia', 'com ver-nomes: o nome, inclusive na dívida');
select ok((select details->'after' ? 'note' from lido where action = 'fee.recorded'), 'com ver-nomes: evento inteiro');
select is((select count(*)::int from public.audit_log(:'gid_a', 'financeiro', p_entity_id => :'assoc_a')), 2, 'com ver-nomes: filtra pelo registro');
select is((select count(*)::int from public.audit_events where action = 'fee.recorded'), 1, 'direto na tabela: evento inteiro');

-- ================================================================ Associados
select pg_temp.only('historico:ver', 'associados:ver-fichas') \gset
select is(pg_temp.seen('associados'), 'associate.updated enrollment.checked enrollment.payment section.created', 'fichas: sem controle, frequência nem formação');
select is((select count(*)::int from public.audit_log(:'gid_a', 'associados') where details ?| array['owed_cents', 'paid_cents'] or details->>'note' like '%dívida%'), 0, 'inscrição: sem dizer quanto ficou devendo');
select pg_temp.only('historico:ver', 'associados:ver-fichas', 'dividas:ver', 'dividas:ver-nomes') \gset
select is((select details->>'owed_cents' from public.audit_log(:'gid_a', 'associados') where action = 'enrollment.payment'), '2000', 'inscrição: com ver-nomes, os valores');
select pg_temp.only('historico:ver', 'associados:ver-lista') \gset
select is(pg_temp.seen('associados'), 'section.created', 'só a lista: nenhuma ficha');
select pg_temp.only('historico:ver', 'controle:ver') \gset
select is(pg_temp.seen('associados'), 'control_status.set section.created', 'só o controle');
select pg_temp.only('historico:ver', 'frequencia:ver') \gset
select is(pg_temp.seen('associados'), 'attendance.youth_set section.created', 'só a frequência');
select pg_temp.only('historico:ver', 'formacao:ver') \gset
select is(pg_temp.seen('associados'), 'section.created training.need_reviewed', 'só a formação');

-- quem vê só a própria seção
select tests.logout() \gset
insert into public.sections(group_id, name, branch) values (:'gid_a', 'Seção Hist', 'lobinho') returning id as sec \gset
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Escotista Hist', 'adulto') returning id as chefe \gset
insert into public.associates(group_id, name, branch, section_id) values (:'gid_a', 'Jovem Hist', 'lobinho', :'sec') returning id as jovem \gset
insert into public.associate_functions(group_id, associate_id, kind, section_id, started_on) values (:'gid_a', :'chefe', 'escotista', :'sec', '2020-01-01');
update public.memberships set associate_id = :'chefe' where user_id = '00000000-0000-0000-0000-00000000f0a5';
insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details) values
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a2', 'associate.reviewed', 'associate', :'jovem', '{"teste":1}');
select pg_temp.only('historico:ver', 'associados:ver-minha-secao') \gset
select is((select string_agg(distinct entity_id, ',') from public.audit_log(:'gid_a', 'associados', p_limit => 200) where entity_type = 'associate'), :'jovem', 'minha seção: só as fichas dela');
select ok(exists(select 1 from public.audit_actors(:'gid_a', 'associados') where actor_id = '00000000-0000-0000-0000-00000000f0a2'), 'filtro "Quem": quem mexeu na seção');

-- ================================================================ filtro "Quem" e acessos
select pg_temp.only('historico:ver', 'dividas:ver') \gset
select is((select string_agg(actor_id::text, ',') from public.audit_actors(:'gid_a', 'financeiro')), '00000000-0000-0000-0000-00000000f0a1', 'filtro "Quem": só autores do que a pessoa lê');
select ok(not public.can_read_audit(:'gid_a', 'geral'), 'mudanças de acesso: pedem usuarios:gerenciar');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.audit_log(:'gid_a', 'financeiro')) + (select count(*)::int from public.audit_actors(:'gid_a', 'financeiro')), 0, 'outro grupo: nada');
select throws_ok($$select public.audit_details('{}', 'inteiro', 'x', '{}')$$, '42501', null, 'audit_details é interna');
select tests.logout() \gset

select * from finish();
rollback;
