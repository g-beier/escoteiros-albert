-- pgTAP: papéis dentro do mesmo grupo (A). Consulta lê tudo e não escreve nada; tesouraria escreve
-- lançamentos, cadastros, extrato e associados (estes só pelas funções auditadas), mas não administra usuários nem lê a auditoria;
-- administração faz tudo, inclusive papéis e remoções. Rode com `npm run test:db` (pg_prove no container, `scripts/db.mjs test`).
begin;
select plan(70);
\ir _fixture.psql

-- ================================================================ consulta (viewer)
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset

select ok(exists(select 1 from public.groups where id = :'gid_a'), 'consulta lê groups');
select is((select count(*)::int from public.memberships where group_id = :'gid_a'), 3, 'consulta lê memberships do grupo');
select ok(exists(select 1 from public.accounts where id = :'acc_a'), 'consulta lê accounts');
select ok(exists(select 1 from public.categories where id = :'cat_a'), 'consulta lê categories');
select ok(exists(select 1 from public.payment_methods where id = :'pix_a'), 'consulta lê payment_methods');
select ok(exists(select 1 from public.associates where id = :'assoc_a'), 'consulta lê associates');
select ok(exists(select 1 from public.associate_movements where associate_id = :'assoc_a'), 'consulta lê associate_movements');
select ok(exists(select 1 from public.ledger_entry_rows where entry_id = :'entry_a'), 'consulta lê ledger_entry_rows');
select ok(exists(select 1 from public.entry_split_rows where entry_id = :'entry_a'), 'consulta lê entry_split_rows');
select ok(exists(select 1 from public.entry_attachments where id = :'attach_a'), 'consulta lê entry_attachments');
select ok(public.can_read_attachment_object(:'path_a'), 'consulta pode abrir o arquivo do comprovante');
select ok(exists(select 1 from public.import_profiles where id = :'profile_a'), 'consulta lê import_profiles');
select ok(exists(select 1 from public.statement_imports where id = :'import_a'), 'consulta lê statement_imports');
select ok(exists(select 1 from public.reconciliation_links where statement_line_id = :'line_a'), 'consulta lê reconciliation_links');
select ok(exists(select 1 from public.fee_settings where group_id = :'gid_a')
  and exists(select 1 from public.fee_year_settings where group_id = :'gid_a')
  and exists(select 1 from public.fee_records where id = :'fee_rec_a')
  and exists(select 1 from public.fee_record_splits where fee_record_id = :'fee_rec_a')
  and exists(select 1 from public.fee_exemptions where associate_id = :'assoc_a')
  and exists(select 1 from public.fee_associate_prices where associate_id = :'assoc_a'), 'consulta lê fee_*');
select ok((select count(*) from public.ledger_entry_history(:'entry_a')) > 0, 'consulta lê o histórico do lançamento');
select is((select count(*)::int from public.audit_events), 0, 'consulta não lê audit_events');

select throws_like(format($$select public.create_ledger_entry(%L, '2026-03-15', 'Consulta', %L, null, false, 100,
  '[{"category_id":"%s","amount_cents":100,"description":"material"}]', %L)$$, :'gid_a', :'pix_a', :'cat_a', :'acc_a'),
  'sem_permissao_para_lancar_neste_grupo', 'consulta não cria lançamento');
select throws_like(format($$select public.update_ledger_entry(%L, '2026-03-10', 'Consulta', %L, null, false, 3000,
  '[{"category_id":"%s","amount_cents":3000,"description":"material"}]', %L)$$, :'entry_a', :'pix_a', :'cat_a', :'acc_a'),
  'lancamento_nao_encontrado_ou_sem_permissao', 'consulta não edita lançamento');
select throws_like(format($$select public.delete_ledger_entry(%L)$$, :'entry_a'), 'lancamento_nao_encontrado_ou_sem_permissao', 'consulta não exclui lançamento');
select throws_like(format($$select public.set_entry_document_filed(%L, true)$$, :'entry_a'), 'lancamento_nao_encontrado_ou_sem_permissao', 'consulta não marca documento');
select throws_like(format($$select public.move_ledger_entries_account(array[%L]::uuid[], %L)$$, :'entry_a', :'acc_a'), 'sem_permissao_acoes_em_lote_sao_do_administrador_do',
  'consulta não move lançamentos');
select throws_like(format($$select public.create_account(%L, 'Consulta', 'corrente', null, null, null, 0, null, null)$$, :'gid_a'),
  'sem_permissao_para_alterar_contas_neste_grupo', 'consulta não cria conta');
select throws_like(format($$select public.set_account_active(%L, false)$$, :'acc_a'), 'conta_nao_encontrada_ou_sem_permissao', 'consulta não desativa conta');
select throws_like(format($$select public.create_category(%L, %L, 'Consulta', null)$$, :'gid_a', :'cat_a'), 'sem_permissao_para_alterar_rubricas_neste_grupo', 'consulta não cria rubrica');
select throws_like(format($$select public.create_payment_method(%L, 'Consulta')$$, :'gid_a'), 'sem_permissao_para_alterar_formas_de_pagamento_neste_grupo', 'consulta não cria forma de pagamento');
select throws_like(format($$select public.import_statement_lines(%L, null, null, 'x.ofx', '2026-03-01', '2026-03-31', null, null,
  '[{"date":"2026-03-20","amountCents":100,"description":"Consulta","externalId":"X1"}]')$$, :'acc_a'), 'conta_nao_encontrada_ou_sem_permissao', 'consulta não importa extrato');
select throws_like(format($$select public.ignore_statement_lines(array[%L]::uuid[], 'x')$$, :'line_a2'), 'linha_do_extrato_nao_encontrada_ou_sem_permissao', 'consulta não ignora linha');
select throws_like(format($$select public.unlink_reconciliation(%L)$$, :'line_a'), 'linha_do_extrato_nao_encontrada_ou_sem_permissao', 'consulta não desfaz conciliação');
select throws_like(format($$select public.delete_entry_attachment(%L)$$, :'attach_a'), 'anexo_nao_encontrado_ou_sem_permissao', 'consulta não exclui anexo');
select throws_like(format($$select public.import_batch(%L, '[{"kind":"pessoas","rows":[{"line":2,"name":"Consulta","branch":"adulto"}]}]')$$, :'gid_a'), 'sem_permissao_para_importar_no_associados',
  'consulta não importa associados');
select throws_like(format($$select public.set_fee_record(%L, 2026, 4, 'pago', null, '{}')$$, :'assoc_a'), 'associado_nao_encontrado_ou_sem_permissao',
  'consulta não registra mensalidade');
select throws_like(format($$select public.save_import_profile(%L, null, 'Consulta', 'ofx', null, '{}')$$, :'gid_a'), 'sem_permissao_para_alterar_perfis_de_importacao_neste_grupo',
  'consulta não cria perfil de importação');
select throws_ok(format($$insert into public.associates(group_id, name, branch) values (%L, 'Consulta', 'adulto')$$, :'gid_a'),
  '42501', null, 'consulta não insere associado direto');
select is(tests.affected(format($$update public.associates set name = 'Consulta' where id = %L$$, :'assoc_a')), 0,
  'consulta não altera associado direto');
select ok(not public.can_write_attachment_object(:'gid_a' || '/' || :'entry_a' || '/' || gen_random_uuid() || '.pdf'), 'consulta não envia arquivo');
select ok(not public.can_delete_attachment_object(:'path_a'), 'consulta não apaga arquivo');
select throws_like(format($$select public.admin_add_member(%L, 'rls.novo.a@exemplo.org', 'viewer')$$, :'gid_a'),
  'apenas_administradores_podem_cadastrar_usuarios', 'consulta não cadastra usuário');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a3', 'finance', 'admin')$$, :'gid_a'),
  'apenas_o_administrador_do_modulo_pode_alterar_papeis_nele', 'consulta não se promove');

-- ================================================================ tesouraria (Editor no Financeiro)
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is((select count(*)::int from public.audit_events where public.audit_module(action) not in ('financeiro', 'associados')), 0,
  'tesouraria lê só o histórico dos módulos em que é Editor (067)');
select lives_ok(format($$select public.create_ledger_entry(%L, '2026-03-15', 'Tesouraria', %L, null, false, 100,
  '[{"category_id":"%s","amount_cents":100,"description":"material"}]', %L)$$, :'gid_a', :'pix_a', :'cat_a', :'acc_a'),
  'tesouraria cria lançamento');
select lives_ok(format($$select public.set_entry_document_filed(%L, true)$$, :'entry_a'), 'tesouraria marca documento');
select lives_ok(format($$select public.create_account(%L, 'Conta Tesouraria', 'caixa', null, null, null, 0, null, null)$$, :'gid_a'),
  'tesouraria cria conta');
select lives_ok(format($$select public.create_category(%L, %L, 'Rubrica Tesouraria', null)$$, :'gid_a', :'cat_a'), 'tesouraria cria rubrica');
select lives_ok(format($$select public.create_payment_method(%L, 'Forma Tesouraria')$$, :'gid_a'), 'tesouraria cria forma de pagamento');
select lives_ok(format($$select public.ignore_statement_lines(array[%L]::uuid[], 'tarifa')$$, :'line_a2'), 'tesouraria ignora linha do extrato');
select throws_ok(format($$insert into public.associates(group_id, name, branch) values (%L, 'Novo Tesouraria', 'adulto')$$, :'gid_a'),
  '42501', null, 'tesouraria não insere associado direto (026: só pelas funções auditadas)');
select is(tests.affected(format($$update public.associates set name = name where id = %L$$, :'assoc_a')), 0,
  'tesouraria não altera associado direto');
select ok(exists(select 1 from public.associates where id = :'assoc_a'), 'tesouraria continua lendo associates');
select lives_ok(format($$select public.set_fee_record(%L, 2026, 4, 'atencao', 'metade', '{}')$$, :'assoc_a'), 'tesouraria registra mensalidade');
select throws_like(format($$select public.admin_add_member(%L, 'rls.novo.a@exemplo.org', 'viewer')$$, :'gid_a'),
  'apenas_administradores_podem_cadastrar_usuarios', 'tesouraria não cadastra usuário');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a2', 'finance', 'admin')$$, :'gid_a'),
  'apenas_o_administrador_do_modulo_pode_alterar_papeis_nele', 'tesouraria não se promove');
select throws_like(format($$select public.admin_remove_member(%L, '00000000-0000-0000-0000-00000000f0a3')$$, :'gid_a'),
  'apenas_administradores_podem_remover_usuarios', 'tesouraria não remove membro');
select lives_ok(format($$select public.rename_import_profile(%L, 'Perfil RLS A renomeado')$$, :'profile_a'), 'tesouraria renomeia perfil de importação');

-- ================================================================ administração (Administrador nos três módulos)
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select ok((select count(*) from public.audit_events where group_id = :'gid_a') > 0, 'administração lê audit_events do grupo');
select lives_ok(format($$select public.admin_add_member(%L, 'rls.novo.a@exemplo.org', 'viewer')$$, :'gid_a'),
  'administração cadastra usuário');
select lives_ok(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a3', 'finance', 'editor')$$, :'gid_a'),
  'administração muda papel');
select is((select finance_role::text from public.memberships where user_id = '00000000-0000-0000-0000-00000000f0a3'), 'editor', 'papel mudou');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0a1', 'finance', 'viewer')$$, :'gid_a'),
  'voce_nao_pode_tirar_sua_propria_funcao_de_administrador', 'administração não rebaixa a si mesma');
select throws_like(format($$select public.admin_remove_member(%L, '00000000-0000-0000-0000-00000000f0a1')$$, :'gid_a'),
  'voce_nao_pode_remover_seu_proprio_acesso', 'administração não remove a si mesma');
select throws_like(format($$select public.admin_set_module_role(%L, '00000000-0000-0000-0000-00000000f0b1', 'finance', 'viewer')$$, :'gid_a'),
  'usuario_nao_encontrado_no_grupo', 'administração não muda papel de quem não é do grupo');
select lives_ok(format($$select public.delete_import_profile(%L)$$, :'profile_a'), 'administração exclui perfil de importação');
select lives_ok(format($$select public.admin_remove_member(%L, '00000000-0000-0000-0000-00000000f0a3')$$, :'gid_a'),
  'administração remove membro');

-- quem foi removido perde o acesso na hora
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.ledger_entries where group_id = :'gid_a'), 0, 'removido não lê mais lançamentos');
select ok(not public.can_read_attachment_object(:'path_a'), 'removido não abre mais arquivos');
select throws_like(format($$select public.create_ledger_entry(%L, '2026-03-15', 'Removido', %L, null, false, 100,
  '[{"category_id":"%s","amount_cents":100,"description":"material"}]', %L)$$, :'gid_a', :'pix_a', :'cat_a', :'acc_a'),
  'sem_permissao_para_lancar_neste_grupo', 'removido não cria lançamento');

-- ================================================================ auditoria das ações acima (lida como postgres)
select tests.logout() \gset
select is((select count(*)::int from public.audit_events where group_id = :'gid_a' and action = 'user.invited'
  and actor_id = '00000000-0000-0000-0000-00000000f0a1'), 1, 'convite auditado');
select is((select details from public.audit_events where group_id = :'gid_a' and action = 'user.role_changed'),
  '{"module": "finance", "from": "viewer", "to": "editor"}'::jsonb, 'mudança de papel auditada com módulo e de/para');
select is((select details->>'finance_role' from public.audit_events where group_id = :'gid_a' and action = 'user.access_removed'),
  'editor', 'remoção auditada com os papéis anteriores');
select is((select count(*)::int from public.audit_events where group_id = :'gid_a' and action = 'user.removed'), 1,
  'sem acesso a nenhum módulo, a pessoa sai do grupo');

select * from finish();
rollback;
