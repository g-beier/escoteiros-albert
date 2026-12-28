-- pgTAP: acesso por módulo (002, 003). Os mesmos cinco níveis nos três módulos: "Sem acesso" tira a leitura do
-- módulo; o Colaborador faz o dia a dia e o que grava fica para revisar; o Editor revisa e configura; o Administrador
-- gerencia os usuários só do seu módulo. O chefe (só Inventário) vê no Início só os jovens das seções em que é
-- escotista, pelo associado ligado ao acesso, com as estrelas de atividade deles (026).
-- Rode com `npm run test:db`.
begin;
select plan(67);
\ir _fixture.psql

-- Chefe: sem Financeiro, sem Associados, Colaborador no Inventário.
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.chefe.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'contributor', 'none');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Papéis') as tropa \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Papéis') as alcateia \gset
select public.associates_create(:'gid_a', 'Chefe Papéis', 'adulto', null, null, null, null, null, null) as chefe \gset
select public.associates_create(:'gid_a', 'Outro Adulto', 'adulto', null, null, null, null, null, null) as outro \gset
select public.associates_create(:'gid_a', 'Jovem da Tropa', 'escoteiro', :'tropa', null, '2014-05-10', null, null, null) as jovem_tropa \gset
select public.associates_create(:'gid_a', 'Jovem da Alcateia', 'lobinho', :'alcateia', null, '2018-05-10', null, null, null) as jovem_alcateia \gset
select public.associates_add_function(:'chefe', 'escotista', null, current_date - 30, :'tropa') \gset
select id as funcao from public.associate_functions where associate_id = :'chefe' \gset

-- ================================================================ chefe: leitura
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select ok(exists(select 1 from public.groups where id = :'gid_a'), 'chefe lê o grupo');
select ok(exists(select 1 from public.sections where id = :'tropa'), 'chefe lê as seções');
select is((select count(*)::int from public.accounts), 0, 'chefe não lê accounts');
select is((select count(*)::int from public.categories), 0, 'chefe não lê categories');
select is((select count(*)::int from public.ledger_entries), 0, 'chefe não lê ledger_entries');
select is((select count(*)::int from public.entry_splits), 0, 'chefe não lê entry_splits');
select is((select count(*)::int from public.ledger_entry_rows), 0, 'chefe não lê ledger_entry_rows');
select is((select count(*)::int from public.statement_lines), 0, 'chefe não lê statement_lines');
select is((select count(*)::int from public.reconciliation_links), 0, 'chefe não lê reconciliation_links');
select is((select count(*)::int from public.fee_records) + (select count(*)::int from public.fee_record_splits), 0, 'chefe não lê fee_*');
select is((select count(*)::int from public.ledger_entry_history(:'entry_a')), 0, 'chefe não lê o histórico do lançamento');
select ok(not public.can_read_attachment_object(:'path_a'), 'chefe não abre comprovante');
select is((select count(*)::int from public.associates), 0, 'chefe não lê associates');
select is((select count(*)::int from public.associate_functions), 0, 'chefe não lê associate_functions');
select is((select count(*)::int from public.control_items), 0, 'chefe não lê control_items');
select is((select count(*)::int from public.associate_profile_rows), 0, 'chefe não lê associate_profile_rows');
select throws_like(format($$select public.associates_create(%L, 'Novo', 'lobinho', %L, null, null, null, null, null)$$, :'gid_a', :'alcateia'),
  'sem_permissao_para_cadastrar_associados_neste_grupo', 'chefe não cadastra associado');
select is((select count(*)::int from public.associates_section_alert_rows(:'gid_a')), 0, 'chefe sem associado ligado: sem avisos');

-- ================================================================ ligação do acesso ao associado
select throws_like(format($$select public.admin_link_member_associate(%L, %L, %L)$$, :'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'chefe'),
  'apenas_o_administrador_do_associados_liga_o_acesso_ao', 'o próprio chefe não se liga');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select public.admin_link_member_associate(%L, %L, %L)$$, :'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'jovem_tropa'),
  'so_um_associado_adulto_pode_ser_ligado_a_um_acesso', 'só adulto se liga a um acesso');
select throws_like(format($$select public.admin_link_member_associate(%L, %L, %L)$$, :'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'assoc_a'),
  'so_um_associado_adulto_pode_ser_ligado_a_um_acesso', 'associado lobinho do fixture também não');
select lives_ok(format($$select public.admin_link_member_associate(%L, %L, %L)$$, :'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'chefe'),
  'administrador liga o chefe ao associado');
select throws_like(format($$select public.admin_link_member_associate(%L, %L, %L)$$, :'gid_a', '00000000-0000-0000-0000-00000000f0a3', :'chefe'),
  'este_associado_ja_esta_ligado_a_outro_acesso', 'um associado, um acesso');
select is((select associate_id from public.group_users(:'gid_a') where user_id = '00000000-0000-0000-0000-00000000f0a4'), :'chefe'::uuid,
  'group_users mostra o associado ligado');
select ok(exists(select 1 from public.audit_events where action = 'user.associate_linked' and entity_id = '00000000-0000-0000-0000-00000000f0a4'),
  'ligação auditada');

-- ================================================================ avisos da seção
-- Vida escoteira dos dois jovens (026: estrelas para o chefe) e um jovem da tropa em quarentena de exclusão.
select public.life_period_save(:'jovem_tropa', null, 'lobinho', '2020-01-01', '2021-01-01', 'Outro Grupo') \gset
select public.life_exclusion_save(:'jovem_tropa', null, '2020-03-01', '2020-06-01', 'licenca', 'Viagem') \gset
select public.life_star_set_branch(:'jovem_tropa', 1, 'lobinho') \gset
select public.life_period_save(:'jovem_alcateia', null, 'lobinho', '2022-01-01', '2023-01-01', null) \gset
select public.associates_create(:'gid_a', 'Jovem Excluído', 'escoteiro', :'tropa', null, '2014-06-10', null, null, null) as excluido \gset
select public.associates_request_deletion(:'excluido', 'Cadastro em duplicidade') \gset
-- frequência (071): uma falta de cada jovem, na seção de cada um
select public.attendance_youth_set(:'gid_a', jsonb_build_array(
  jsonb_build_object('associate_id', :'jovem_tropa', 'section_id', :'tropa', 'day', '2026-03-07')), 'f') \gset
select public.attendance_youth_set(:'gid_a', jsonb_build_array(
  jsonb_build_object('associate_id', :'jovem_alcateia', 'section_id', :'alcateia', 'day', '2026-03-07')), 'f') \gset

select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select jsonb_agg(s->>'id') from jsonb_array_elements(public.attendance_section_data(:'gid_a', 2026)->'sections') s),
  jsonb_build_array(:'tropa'::text), 'frequência: chefe recebe só a seção em que é escotista');
select is((select jsonb_agg(p->>'name') from jsonb_array_elements(public.attendance_section_data(:'gid_a', 2026)->'people') p),
  '["Jovem da Tropa"]'::jsonb, 'frequência: só os jovens da seção, sem quem está em quarentena');
select is(jsonb_array_length(public.attendance_section_data(:'gid_a', 2026)->'marks'), 1, 'frequência: só as marcas da seção');
select results_eq(format($$select name from public.associates_section_alert_rows(%L)$$, :'gid_a'), array['Jovem da Tropa'],
  'chefe vê só os jovens da seção em que é escotista (sem quem está em quarentena)');
select results_eq(format($$select associate_id from public.associates_section_star_rows(%L)$$, :'gid_a'), array[:'jovem_tropa'::uuid],
  'estrelas: chefe recebe a vida escoteira só dos jovens da sua seção');
select ok((select periods @> '[{"branch": "lobinho", "started_on": "2020-01-01", "ended_on": "2021-01-01"}]'
    and stars @> '[{"star": 1, "branch": "lobinho", "delivered_on": null}]'
    and exclusions = '[{"started_on": "2020-03-01", "ended_on": "2020-06-01"}]'
  from public.associates_section_star_rows(:'gid_a')), 'estrelas: períodos, estrelas registradas e períodos não contabilizados');
select is((select array_agg(distinct k order by k) from public.associates_section_star_rows(:'gid_a'),
    jsonb_array_elements(periods || stars || exclusions) e, jsonb_object_keys(e) k),
  array['branch', 'delivered_on', 'ended_on', 'star', 'started_on'], 'estrelas: só o que a conta usa (sem lugar, motivo, observação)');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.associates_section_star_rows(:'gid_a')), 0, 'estrelas: sem associado ligado, nada');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.associates_section_star_rows(:'gid_a')), 0, 'estrelas: outro grupo, nada');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_update_function(:'funcao', 'escotista', :'tropa', null, current_date - 30, current_date - 1);
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select count(*)::int from public.associates_section_alert_rows(:'gid_a')), 0, 'função encerrada: sem avisos');
select is((select count(*)::int from public.associates_section_star_rows(:'gid_a')), 0, 'função encerrada: sem estrelas');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_add_function(:'chefe', 'escotista', null, current_date, :'alcateia') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', null);
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select count(*)::int from public.associates_section_alert_rows(:'gid_a')), 0, 'desligado do associado: sem avisos');
select is((select count(*)::int from public.associates_section_star_rows(:'gid_a')), 0, 'desligado do associado: sem estrelas');

-- ================================================================ consulta sem Associados; administrador
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.admin_set_module_role(:'gid_a', '00000000-0000-0000-0000-00000000f0a3', 'associates', 'none');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select ok(exists(select 1 from public.ledger_entries where id = :'entry_a'), 'consulta sem Associados continua lendo o Financeiro');
select ok(exists(select 1 from public.finance_associate_rows where id = :'chefe') and not exists(select 1 from public.associates),
  'consulta sem Associados lê só o nome, pela visão do Financeiro');
select is((select count(*)::int from public.associate_functions), 0, 'mas não lê as tabelas do Associados');

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select ok(exists(select 1 from public.ledger_entries where id = :'entry_a')
  and exists(select 1 from public.associates where id = :'chefe'), 'Editor no Financeiro e no Associados lê os dois módulos');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.admin_set_module_role(:'gid_a', '00000000-0000-0000-0000-00000000f0a2', 'finance', 'none');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is((select count(*)::int from public.ledger_entries), 0, 'sem acesso ao Financeiro, não lê lançamentos');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select ok(exists(select 1 from public.ledger_entries where id = :'entry_a')
  and exists(select 1 from public.associates where id = :'chefe'), 'administrador lê os dois módulos');

-- ================================================================ Colaborador: o dia a dia fica para revisar
select tests.logout() \gset
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a7', 'rls.colaborador.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a7', 'contributor', 'none', 'contributor');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.inventory_save_location(:'gid_a', null, null, 'Depósito Papéis', null) as deposito \gset
select public.associates_create(:'gid_a', 'Adulto Revisado', 'adulto', null, null, null, null, null, null) as adulto \gset

select tests.login('00000000-0000-0000-0000-00000000f0a7') \gset
select throws_like(format($$select public.delete_ledger_entry(%L)$$, :'entry_a'), 'lancamento_ja_revisado_peca_a_um_editor_do_financeiro_para',
  'colaborador não apaga lançamento revisado');
select throws_like(format($$select public.set_entry_document_filed(%L, true)$$, :'entry_a'), 'lancamento_nao_encontrado_ou_sem_permissao', 'colaborador não arquiva o documento');
select lives_ok(format($$select public.update_ledger_entry(%L, '2026-03-10', 'Mudado', %L, null, false, 3000,
  '[{"category_id":"%s","amount_cents":3000,"description":"mensalidade","associate_id":"%s"}]', %L)$$, :'entry_a', :'pix_a', :'cat_a', :'assoc_a', :'acc_a'),
  'colaborador mexe em lançamento revisado');
select is((select review_status from public.ledger_entries where id = :'entry_a'), 'para_revisar', 'que volta a ficar para revisar');
select public.create_ledger_entry(:'gid_a', '2026-03-20', 'Colaborador', :'pix_a', null, false, 100,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_a', 'amount_cents', 100, 'description', 'material')), :'acc_a') as entry_c \gset
select is((select review_status from public.ledger_entries where id = :'entry_c'), 'para_revisar', 'lançamento do colaborador fica para revisar');
select throws_like(format($$select public.review_ledger_entries(%L, array[%L]::uuid[])$$, :'gid_a', :'entry_c'), 'sem_permissao_para_revisar_lancamentos_neste_grupo', 'colaborador não revisa lançamento');
select throws_like(format($$select public.create_account(%L, 'Conta Colaborador', 'caixa', null, null, null, 0, null, null)$$, :'gid_a'),
  'sem_permissao_para_alterar_contas_neste_grupo', 'colaborador não cria conta');
select lives_ok(format($$select public.delete_ledger_entry(%L)$$, :'entry_c'), 'colaborador apaga o próprio lançamento ainda não revisado');

select public.associates_create(:'gid_a', 'Novo do Colaborador', 'lobinho', :'alcateia', null, null, null, null, null) as novo_c \gset
select is((select review_status from public.associates where id = :'novo_c'), 'para_revisar', 'associado do colaborador fica para revisar');
select lives_ok(format($$select public.associates_add_function(%L, 'colaborador', 'Apoio', current_date)$$, :'adulto'), 'colaborador inclui função');
select is((select review_status from public.associates where id = :'adulto'), 'para_revisar', 'associado com função nova fica para revisar');
select throws_like(format($$select public.associates_review(%L, array[%L]::uuid[])$$, :'gid_a', :'adulto'), 'sem_permissao_para_revisar_associados_neste_grupo', 'colaborador não revisa associado');
select throws_like(format($$select public.create_section(%L, 'senior', 'Tropa Colaborador')$$, :'gid_a'), 'sem_permissao_para_alterar_secoes_neste_grupo', 'colaborador não cria seção');
select is((select count(*)::int from public.inventory_locations where id = :'deposito'), 0, 'sem acesso ao Inventário, não lê divisões');

-- ================================================================ administrador de um módulo só
select tests.logout() \gset
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a8', 'rls.adm.inventario.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a8', 'none', 'admin', 'none');
select tests.login('00000000-0000-0000-0000-00000000f0a8') \gset
select ok((select count(*) from public.group_users(:'gid_a')) > 0, 'administrador do Inventário vê os usuários');
select ok((select count(*) from public.audit_events where group_id = :'gid_a') > 0, 'e lê a auditoria');
select throws_like(format($$select public.admin_add_member(%L, 'rls.novo.inv@exemplo.org', 'viewer', 'viewer', 'none')$$, :'gid_a'),
  'voce_so_pode_dar_acesso_aos_modulos_que_administra', 'não dá acesso ao Financeiro');
select lives_ok(format($$select public.admin_add_member(%L, 'rls.novo.inv@exemplo.org', 'none', 'contributor', 'none')$$, :'gid_a'),
  'cadastra com acesso só ao Inventário');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a3', 'finance', 'editor')$$, :'gid_a'),
  'apenas_o_administrador_do_modulo_pode_alterar_papeis_nele', 'não muda papel no Financeiro');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a8', 'inventory', 'editor')$$, :'gid_a'),
  'voce_nao_pode_tirar_sua_propria_funcao_de_administrador', 'não tira o próprio papel de administrador');
select is(public.admin_remove_member(:'gid_a', '00000000-0000-0000-0000-00000000f0a3'), false,
  'remover tira só o Inventário: quem tem outros módulos continua no grupo');
select is((select inventory_role::text || '/' || finance_role::text from public.memberships where user_id = '00000000-0000-0000-0000-00000000f0a3'),
  'none/viewer', 'Financeiro de quem foi removido do Inventário não muda');
select is(public.admin_remove_member(:'gid_a', (select g.user_id from public.group_users(:'gid_a') g where g.email = 'rls.novo.inv@exemplo.org')), true,
  'sem acesso a nenhum módulo, sai do grupo');

select * from finish();
rollback;
