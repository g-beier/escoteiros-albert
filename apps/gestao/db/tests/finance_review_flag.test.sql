-- pgTAP: sinalizar lançamento para revisar (065): motivo, permissões, lote, revisão apaga o motivo, trava do Colaborador.
-- Rode com `npm run test:db`.
begin;
select plan(17);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.colab.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role) values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'contributor');

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select id as cat_d from public.categories where group_id = :'gid_a' and kind = 'despesa' and active order by code limit 1 \gset
select public.create_ledger_entry(:'gid_a', '2026-04-01', 'Papelaria', :'pix_a', null, false, -3000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -3000, 'description', 'cartolina')), :'acc_a') as e1 \gset
select public.create_ledger_entry(:'gid_a', '2026-04-02', 'Lanche', :'pix_a', null, false, -1000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -1000, 'description', 'pão')), :'acc_a') as e2 \gset

-- Consulta não sinaliza
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.flag_ledger_entries_for_review(%L, array[%L]::uuid[], 'x')$$, :'gid_a', :'e1'),
  'sem_permissao_para_sinalizar_lancamentos_neste_grupo', 'consulta não sinaliza');

-- Colaborador sinaliza um, com motivo
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_like(format($$select public.flag_ledger_entries_for_review(%L, array[%L]::uuid[], '   ')$$, :'gid_a', :'e1'),
  'escreva_o_motivo_o_que_precisa_ser_conferido', 'motivo obrigatório');
select throws_like(format($$select public.flag_ledger_entries_for_review(%L, array[%L, %L]::uuid[], 'x')$$, :'gid_a', :'e1', :'e2'),
  'sinalizar_em_lote_e_do_administrador_do_financeiro_sinalize', 'colaborador não sinaliza em lote');
select is(public.flag_ledger_entries_for_review(:'gid_a', array[:'e1']::uuid[], '  valor não bate com a nota '), 1, 'colaborador sinaliza');
select is((select review_status || ' | ' || review_note from public.ledger_entries where id = :'e1'),
  'para_revisar | valor não bate com a nota', 'para revisar, motivo sem espaços nas pontas');
select is((select details->>'reason' from public.ledger_entry_history(:'e1') where action = 'ledger_entry.flagged'),
  'valor não bate com a nota', 'histórico com o motivo');
select is(public.flag_ledger_entries_for_review(:'gid_a', array[:'e1']::uuid[], 'valor não bate com a nota'), 0, 'mesmo motivo: nada muda');
select throws_like(format($$select public.delete_ledger_entry(%L)$$, :'e1'),
  'lancamento_ja_revisado_peca_a_um_editor_do_financeiro_para', 'colaborador não apaga o que já foi revisado (passou para revisar ao sinalizar)');

-- Editor revisa: motivo sai, fica no histórico
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_like(format($$select public.flag_ledger_entries_for_review(%L, array[%L]::uuid[], 'x')$$, :'gid_a', :'entry_b'),
  'lancamento_nao_encontrado_neste_grupo', 'lançamento de outro grupo');
select is(public.review_ledger_entries(:'gid_a', array[:'e1']::uuid[]), 1, 'editor revisa');
select is((select review_status || ' | ' || coalesce(review_note, '-') from public.ledger_entries where id = :'e1'),
  'revisado | -', 'revisado, sem motivo');
select is((select details->>'note' from public.ledger_entry_history(:'e1') where action = 'ledger_entry.reviewed'),
  'valor não bate com a nota', 'revisão guarda o motivo no histórico');

-- Administrador sinaliza em lote
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.flag_ledger_entries_for_review(:'gid_a', array[:'e1', :'e2', :'e1']::uuid[], 'conferir com o extrato'), 2, 'admin sinaliza 2');
select is((select count(*)::int from public.ledger_entries where id in (:'e1', :'e2') and review_status = 'para_revisar'
  and review_note = 'conferir com o extrato'), 2, 'os dois para revisar');
select is((select (details->>'bulk')::boolean from public.ledger_entry_history(:'e2') where action = 'ledger_entry.flagged'), true, 'lote no histórico');
select is(public.flag_ledger_entries_for_review(:'gid_a', array[:'e2']::uuid[], 'outro motivo'), 1, 'troca o motivo de quem já estava para revisar');
select throws_like(format($$select public.flag_ledger_entries_for_review(%L, array[%L]::uuid[], %L)$$, :'gid_a', :'e2', repeat('a', 501)),
  'motivo_longo_demais_ate_500_caracteres', 'motivo até 500 caracteres');

select * from finish();
rollback;
