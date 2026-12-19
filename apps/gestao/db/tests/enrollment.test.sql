-- pgTAP: assistente do POP 01 (associate_enrollments). Inscrição e efetivação: abrir, assinalar, datas, tornar
-- definitivo e concluir; Colaborador conduz, Consulta só lê; uma aberta por associado e fluxo; tudo auditado.
-- Rode com `npm run test:db`.
begin;
select plan(33);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.colab.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, associates_role)
  values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'contributor');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Inscrição') as alcateia \gset
select public.associates_create(:'gid_a', 'Lobo Inscrição', 'lobinho', :'alcateia', null, '2017-05-10', null, current_date, null) as lobo \gset
select public.associates_create(:'gid_a', 'Adulto Inscrição', 'adulto', null, null, null, null, null, null) as adulto \gset

-- abrir
select throws_like(format($$select public.enrollment_start(%L, 'inscricao', 'provisorio', 'novo', '{}', '{}')$$, :'adulto'),
  'a_inscricao_pelo_assistente_e_so_de_jovens', 'só jovens');
select throws_like(format($$select public.enrollment_start(%L, 'inscricao', 'provisorio', 'novo', '{"Chave inválida"}', '{}')$$, :'lobo'),
  'item_da_inscricao_invalido', 'chave fora do formato');
select public.enrollment_start(:'lobo', 'inscricao', 'provisorio', 'novo', '{doc08,doc06c}',
  jsonb_build_object('medical_due_on', (current_date + 30)::text)) as ins \gset
select is((select array(select jsonb_object_keys(checks) order by 1) from public.associate_enrollments where id = :'ins'),
  '{doc06c,doc08}'::text[], 'itens assinalados na abertura');
select is((select checks->'doc08'->>'by' from public.associate_enrollments where id = :'ins'),
  '00000000-0000-0000-0000-00000000f0a1', 'quem assinalou');
select is((select medical_due_on from public.associate_enrollments where id = :'ins'), current_date + 30, 'prazo da ficha médica');
select throws_like(format($$select public.enrollment_start(%L, 'inscricao', 'provisorio', 'novo', '{}', '{}')$$, :'lobo'),
  'ja_existe_uma_inscricao_em_andamento_para_este_associado', 'uma aberta por fluxo');

-- assinalar
select lives_ok(format($$select public.enrollment_check(%L, 'carta', true, null)$$, :'ins'), 'assinala');
select lives_ok(format($$select public.enrollment_check(%L, 'pagamento_orientado', true, 'Isenção pedida')$$, :'ins'), 'assinala com observação');
select is((select checks->'pagamento_orientado'->>'note' from public.associate_enrollments where id = :'ins'), 'Isenção pedida', 'observação gravada');
select lives_ok(format($$select public.enrollment_check(%L, 'carta', false, null)$$, :'ins'), 'desmarca');
select ok(not (select checks ? 'carta' from public.associate_enrollments where id = :'ins'), 'item desmarcado');
select throws_like(format($$select public.enrollment_set(%L, '{"board_approved_on": "2999-01-01"}')$$, :'ins'),
  'a_aprovacao_da_diretoria_nao_pode_ser_futura', 'aprovação não futura');
select throws_like(format($$select public.enrollment_set(%L, '{"outra": "x"}')$$, :'ins'), 'item_da_inscricao_invalido', 'campo desconhecido');

-- consulta lê, não escreve
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.associate_enrollments where id = :'ins'), 1, 'consulta lê');
select throws_like(format($$select public.enrollment_check(%L, 'carta', true, null)$$, :'ins'),
  'inscricao_nao_encontrada_ou_sem_permissao', 'consulta não assinala');

-- colaborador conduz e conclui; a efetivação abre
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select lives_ok(format($$select public.enrollment_check(%L, 'whatsapp', true, null)$$, :'ins'), 'colaborador assinala');
select lives_ok(format($$select public.enrollment_finish(%L, 'concluida')$$, :'ins'), 'colaborador conclui');
select throws_like(format($$select public.enrollment_check(%L, 'carta', true, null)$$, :'ins'), 'a_inscricao_ja_foi_concluida', 'concluída não muda');
select public.enrollment_start(:'lobo', 'efetivacao', 'provisorio', 'novo', '{}', '{}') as efet \gset

-- efetivação: tornar definitivo tira o prazo do provisório
select ok((select registration = 'provisorio' from public.associates where id = :'lobo'), 'começa provisório');
select tests.logout() \gset
update public.associates set created_at = now() - interval '2 days' where id = :'lobo';
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select lives_ok(format($$select public.enrollment_make_definitive(%L)$$, :'efet'), 'torna definitivo');
select is((select registration::text from public.associates where id = :'lobo'), 'definitivo', 'cadastro definitivo');
select is((select definitive_on from public.associates where id = :'lobo'), (now() at time zone 'America/Sao_Paulo')::date,
  'definitivo em = hoje (mensalidades contam a partir deste mês)');
select is((select count(*)::int from public.control_statuses s join public.control_items i on i.id = s.item_id
  where s.associate_id = :'lobo' and lower(i.name) = 'validade do registro' and s.note = 'provisório'), 0, 'prazo do provisório saiu');
select throws_like(format($$select public.enrollment_make_definitive(%L)$$, :'efet'), 'o_registro_ja_e_definitivo', 'só uma vez');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_update(:'lobo', a.name, a.birth_date, a.promise_date, a.joined_on, a.notes, 'provisorio', a.nickname)
  from public.associates a where a.id = :'lobo' \gset
select is((select definitive_on from public.associates where id = :'lobo'), null, 'voltar a provisório limpa a data');

select tests.logout() \gset
select is((select count(*)::int from public.audit_events where entity_id = :'lobo' and action like 'enrollment.%'), 7,
  'aberturas, itens e conclusão auditados');

-- pagamento do registro anotado no passo Pagamento: receita para revisar + dívida, na rubrica do registro
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Lobo Pagamento', 'lobinho', :'alcateia', null, '2017-06-10', null, current_date, null) as lobo2 \gset
select public.enrollment_start(:'lobo2', 'inscricao', 'provisorio', 'novo', '{}', '{}') as ins2 \gset
select throws_like(format($$select public.enrollment_registration_payment(%L, current_date, %L, 3000, 0)$$, :'ins2', :'pix_a'),
  'configure_a_rubrica_de_receita_do_registro', 'sem rubrica do registro, não lança');
select public.set_registration_settings(:'gid_a', 5000, null, :'cat_a');
select throws_like(format($$select public.enrollment_registration_payment(%L, current_date, %L, 0, 0)$$, :'ins2', :'pix_a'),
  'informe_o_valor_pago_ou_a_divida_do_registro', 'precisa de valor');
select public.enrollment_registration_payment(:'ins2', current_date, :'pix_a', 3000, 2000) as reg_entry \gset
select is((select review_status::text from public.ledger_entries where id = :'reg_entry'), 'para_revisar', 'lançamento para revisar');
select is((select array_agg(amount_cents::int order by amount_cents) from public.debts where associate_id = :'lobo2' and category_id = :'cat_a'),
  '{2000}'::int[], 'o que faltou vira dívida do associado');
select is(public.enrollment_registration_payment(:'ins2', current_date, null, 0, 1000), null, 'só dívida: sem lançamento');
select is((select count(*)::int from public.debts where associate_id = :'lobo2' and category_id = :'cat_a'), 2, 'segunda dívida');
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_like(format($$select public.enrollment_registration_payment(%L, current_date, %L, 3000, 0)$$, :'ins2', :'pix_a'),
  'sem_permissao_para_lancar_no_financeiro', 'sem Financeiro, não lança');

select * from finish();
rollback;
