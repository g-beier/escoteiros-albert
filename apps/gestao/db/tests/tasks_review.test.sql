-- pgTAP: "para revisar" e "a confirmar" nas Ações (050). Colaborador grava ação, evento e marca como para revisar; marca
-- da fila sem sinal (`p_quick`) também, mesmo de Editor; Editor revisa (`tasks_review`). Data futura = prevista;
-- gravar de novo com data passada confirma. Realização do evento: responsável ou Editor. Rode com `npm run test:db`.
begin;
select plan(25);
\ir _fixture.psql

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0a4', 'rls.chefe.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a5', 'rls.outro.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role) values
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'none', 'contributor'),
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'contributor');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Chefe Revisão', 'adulto', null, null, null, null, null, null) as chefe \gset
select public.associates_create(:'gid_a', 'Outro Revisão', 'adulto', null, null, null, null, null, null) as outro \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'chefe') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a5', :'outro') \gset
select public.task_plan_save(:'gid_a', null, extract(year from current_date)::int + 1, null,
  (date_trunc('year', current_date) - interval '2 months')::date, 'em_execucao', null) as plano \gset
select id as org_geas from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
\set resp_chefe '''[{"associate_id": "' :chefe '"}]'''

-- Editor: ação e evento já revisados.
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Ação do Editor', null, null, null,
  null, null, null, null, null, null, :resp_chefe::jsonb, '[]') as acao \gset
select is((select review_status from public.tasks where id = :'acao'), 'revisado', 'Editor: ação revisada');
-- evento já passado, do GEAS, com a ação de acompanhamento do chefe
select public.task_event_save(:'gid_a', null, :'plano', :'org_geas', 'Atividade passada', null, current_date - 5,
  current_date - 4, null, null, null, false, null, null, false, null, '{}') as passado \gset
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Atividade passada', null, :'passado',
  (date_trunc('month', current_date) - interval '1 month')::date, null, null, null, null, null, null, :resp_chefe::jsonb, '[]');
select public.task_event_save(:'gid_a', null, :'plano', :'org_geas', 'Atividade futura', null, current_date + 20,
  null, null, null, null, false, null, null, false, null, '{}') as futuro \gset
select is((select review_status from public.task_events where id = :'passado'), 'revisado', 'Editor: evento revisado');

-- Colaborador (chefe): ação nova e marca ficam para revisar.
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Ação do chefe', null, null, null,
  null, null, null, null, null, null, :resp_chefe::jsonb, '[]') as acao_chefe \gset
select is((select review_status from public.tasks where id = :'acao_chefe'), 'para_revisar', 'Colaborador: ação para revisar');
select lives_ok(format($$select public.task_check_set(%L, null, null, 'ok', current_date - 1, null)$$, :'acao'),
  'Colaborador marca a ação dele');
select is((select review_status from public.task_checks where task_id = :'acao'), 'para_revisar', 'Colaborador: marca para revisar');

-- Data futura = prevista; NÃO com data futura é recusado; regravar com data passada confirma.
select lives_ok(format($$select public.task_check_set(%L, null, null, null, current_date + 7, 'vamos fazer')$$, :'acao_chefe'),
  'data futura aceita (prevista)');
select ok((select planned from public.task_checks where task_id = :'acao_chefe'), 'marca prevista');
select throws_like(format($$select public.task_check_set(%L, null, null, 'nao', current_date + 7, null)$$, :'acao_chefe'),
  'data_futura_e_prevista_marque_ok_quando_acontecer', 'NÃO com data futura recusado');
select lives_ok(format($$select public.task_check_set(%L, null, null, 'ok', current_date, null)$$, :'acao_chefe'),
  'confirma com a data de hoje');
select ok(not (select planned from public.task_checks where task_id = :'acao_chefe'), 'confirmada deixa de ser prevista');

-- Realização do evento: o responsável confirma (e, Colaborador, fica para revisar); outro Colaborador não.
select lives_ok(format($$select public.task_event_outcome_set(%L, 'realizado')$$, :'passado'), 'responsável confirma realizado');
select is((select outcome from public.task_events where id = :'passado'), 'realizado', 'evento realizado');
select is((select review_status from public.task_events where id = :'passado'), 'para_revisar',
  'confirmação de Colaborador fica para revisar');
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select throws_like(format($$select public.task_event_outcome_set(%L, 'cancelado')$$, :'passado'), 'so_quem_responde_pelo_evento_ou_um_editor_das_acoes_confirma',
  'quem não responde não confirma');
select throws_like(format($$select public.tasks_review(%L, array[%L]::uuid[], null, null)$$, :'gid_a', :'acao_chefe'),
  'so_um_editor_das_acoes_revisa', 'Colaborador não revisa');

-- Editor: evento futuro não fica realizado; marca da fila sem sinal fica para revisar; revisa tudo.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select public.task_event_outcome_set(%L, 'realizado')$$, :'futuro'), 'o_evento_ainda_nao_comecou_para_mudar_a_data_edite_o_evento',
  'evento futuro não fica realizado');
select lives_ok(format($$select public.task_event_outcome_set(%L, 'cancelado')$$, :'futuro'), 'evento futuro pode ser cancelado');
select public.task_check_set(:'acao', null, null, 'nao', null, 'da fila', null, null, true);
select is((select review_status from public.task_checks where task_id = :'acao'), 'para_revisar',
  'marca da fila (Editor) para revisar');
select is(public.tasks_review(:'gid_a', array[:'acao_chefe']::uuid[], array[:'passado']::uuid[],
  array(select id from public.task_checks where group_id = :'gid_a' and review_status = 'para_revisar')), 4, 'revisa 4');
select is((select count(*)::int from public.task_checks where group_id = :'gid_a' and review_status = 'para_revisar'), 0,
  'nada mais para revisar');
select is((select review_status from public.task_rows where id = :'acao_chefe'), 'revisado', 'visão da ação mostra a situação');
select is((select outcome from public.task_event_rows where id = :'futuro'), 'cancelado', 'visão do evento mostra a realização');

select public.task_check_set(:'acao', null, null, 'ok', current_date, 'mudança da fila', null, null, true);
select id as undone_check from public.task_checks where task_id = :'acao' \gset
select public.task_check_undo_review(:'undone_check', 'Marca indevida');
select is((select value from public.task_checks where id = :'undone_check'), 'nao', 'restaura marca anterior');
select is((select review_status from public.task_checks where id = :'undone_check'), 'revisado', 'encerra revisão da marca');

select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select public.task_event_outcome_set(:'passado', 'cancelado');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_edit_undo_review(:'passado', true, 'Realização conferida');
select is((select outcome from public.task_events where id = :'passado'), 'realizado', 'restaura realização do evento');

select * from finish();
rollback;
