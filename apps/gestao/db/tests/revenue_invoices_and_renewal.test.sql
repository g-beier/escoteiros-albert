begin;
select plan(47);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select id as cat_d from public.categories
where group_id = :'gid_a' and kind = 'despesa' and active and not transfer and parent_id is not null
order by code limit 1 \gset
select id as cat_r from public.categories
where group_id = :'gid_a' and kind = 'receita' and active and not transfer and not donation and parent_id is not null
order by code limit 1 \gset

select public.create_ledger_entry(:'gid_a', '2018-11-10', 'Receita de novembro', :'pix_a', null, false, 100000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_r', 'amount_cents', 100000, 'description', 'Receita')),
  :'acc_a') as revenue_entry \gset
select is((select pending_cents from public.revenue_invoice_totals
  where group_id = :'gid_a' and category_id = :'cat_r' and reference_month = '2018-11-01'),
  100000::bigint, 'receita aparece como documento pendente');
select lives_ok(format($$select public.revenue_invoice_register(%L, %L, '2018-11-01', '12', '2018-12-02', 80000)$$,
  :'gid_a', :'cat_r'), 'emissão no mês seguinte');
select is((select pending_cents from public.revenue_invoice_totals
  where group_id = :'gid_a' and category_id = :'cat_r' and reference_month = '2018-11-01'),
  0::bigint, 'a nota documenta o rateio mesmo com diferença de valor');

select ok((select document_filed from public.ledger_entry_rows where entry_id = :'revenue_entry'),
  'movimentação documentada quando o rateio tem nota');
select is((select document from public.entry_split_rows where entry_id = :'revenue_entry'),
  'NF 12', 'mostra o número da nota no rateio');
select public.update_ledger_entry(:'revenue_entry', '2018-11-10', 'Receita de novembro revisada', :'pix_a', null, false, 100000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_r', 'amount_cents', 100000, 'description', 'Receita')), :'acc_a');
select ok((select document_filed from public.entry_split_rows where entry_id = :'revenue_entry'),
  'edição do lançamento preserva o documento de rateio inalterado');

select id as revenue_root from public.categories where group_id = :'gid_a' and kind = 'receita' and parent_id is null \gset
select public.create_category(:'gid_a', :'revenue_root', 'Receita complementar para notas', null) as cat_r2 \gset
select public.create_ledger_entry(:'gid_a', '2018-11-11', 'Receita complementar', :'pix_a', null, false, 40000,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_r2', 'amount_cents', 40000, 'description', 'Receita')),
  :'acc_a') as complementary_entry \gset
select public.revenue_invoice_group_save(:'gid_a', null, 'Grupo das receitas', array[:'cat_r', :'cat_r2']::uuid[]);
select id as invoice_group from public.revenue_invoice_groups where group_id = :'gid_a' and name = 'Grupo das receitas' \gset
select is((select cash_cents from public.revenue_invoice_group_totals
  where invoice_group_id = :'invoice_group' and reference_month = '2018-11-01'),
  140000::bigint, 'agrupa o caixa das duas rubricas no mês');
select is((select issued_cents from public.revenue_invoice_group_totals
  where invoice_group_id = :'invoice_group' and reference_month = '2018-11-01'),
  80000::bigint, 'nota antiga da rubrica entra na conferência do grupo');
select throws_like(format($$select public.revenue_invoice_group_save(%L, null, 'Outro grupo', array[%L]::uuid[])$$,
  :'gid_a', :'cat_r2'), 'uma_das_rubricas_selecionadas_ja_pertence_a_outro_grupo_de', 'uma rubrica só pertence a um grupo');
select lives_ok(format($$select public.revenue_invoice_register_for_scope(%L, %L, null, '2018-11-01', '13', '2018-12-03', 60000)$$,
  :'gid_a', :'invoice_group'), 'registra uma nota para o grupo');
select is((select pending_cents from public.revenue_invoice_group_totals
  where invoice_group_id = :'invoice_group' and reference_month = '2018-11-01'),
  0::bigint, 'nota do grupo cobre o saldo das duas rubricas');
select throws_like(format($$select public.revenue_invoice_register_for_scope(%L, %L, null, '2018-11-01', '12', '2018-12-03', 80000)$$,
  :'gid_a', :'invoice_group'), 'esta_nota_ja_esta_registrada_para_o_mes_e_agrupamento', 'detecta duplicidade com a nota antiga');
select is((select count(*)::int from public.revenue_invoice_group_totals where group_id = :'gid_a'
  and reference_month = '2018-11-01' and category_id in (:'cat_r', :'cat_r2')),
  0, 'as rubricas agrupadas não aparecem separadas');

select public.create_ledger_entry(:'gid_a', '2018-12-11', 'Receita com dois rateios', :'pix_a', null, false, 3000,
  jsonb_build_array(
    jsonb_build_object('category_id', :'cat_r', 'amount_cents', 1000, 'description', 'Parcela A'),
    jsonb_build_object('category_id', :'cat_r2', 'amount_cents', 2000, 'description', 'Parcela B')),
  :'acc_a') as mixed_entry \gset
select split_id as split_a from public.entry_split_rows where entry_id = :'mixed_entry' and description = 'Parcela A' \gset
select split_id as split_b from public.entry_split_rows where entry_id = :'mixed_entry' and description = 'Parcela B' \gset
select is(public.set_split_documents_filed(:'gid_a', array[:'split_a']::uuid[], true), 1, 'marca apenas o rateio selecionado');
select ok(not (select document_filed from public.entry_split_rows where split_id = :'split_b'),
  'o outro rateio permanece pendente');
select ok(not (select document_filed from public.ledger_entry_rows where entry_id = :'mixed_entry'),
  'a movimentação continua pendente quando falta o documento de um rateio');
select is((select pending_cents from public.revenue_invoice_group_totals
  where invoice_group_id = :'invoice_group' and reference_month = '2018-12-01'),
  3000::bigint, 'arquivar sem número não documenta a receita para fins de nota fiscal');
select public.update_ledger_entry(:'mixed_entry', '2018-12-11', 'Receita com dois rateios', :'pix_a', 'NF 14', false, 3000,
  jsonb_build_array(
    jsonb_build_object('category_id', :'cat_r', 'amount_cents', 1000, 'description', 'Parcela A'),
    jsonb_build_object('category_id', :'cat_r2', 'amount_cents', 2000, 'description', 'Parcela B')),
  :'acc_a');
select is((select issued_cents from public.revenue_invoice_group_totals
  where invoice_group_id = :'invoice_group' and reference_month = '2018-12-01'),
  1000::bigint, 'número e arquivo documentam somente o rateio arquivado');
select is((select pending_cents from public.revenue_invoice_totals
  where category_id = :'cat_r2' and reference_month = '2018-12-01'),
  2000::bigint, 'número sem arquivamento mantém o rateio pendente');
select split_id as split_b from public.entry_split_rows where entry_id = :'mixed_entry' and description = 'Parcela B' \gset
select public.set_split_documents_filed(:'gid_a', array[:'split_b']::uuid[], true);
select ok((select document_filed from public.ledger_entry_rows where entry_id = :'mixed_entry'),
  'a movimentação fica documentada quando todos os rateios estão cobertos');

select public.create_ledger_entry(:'gid_a', '2018-12-12', 'Outro recebimento da mesma nota', :'pix_a', null, false, 1500,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_r2', 'amount_cents', 1500, 'description', 'Parcela C')),
  :'acc_a') as other_receipt \gset
select split_id as numbered_a from public.entry_split_rows where entry_id = :'mixed_entry' and description = 'Parcela A' \gset
select split_id as numbered_c from public.entry_split_rows where entry_id = :'other_receipt' \gset
select is(public.set_split_document(:'gid_a', array[:'numbered_a', :'numbered_c']::uuid[], 'NF 99', false),
  2, 'define a nota em rateios de dois lançamentos');
select is((select document from public.entry_split_rows where split_id = :'split_b'), 'NF 14',
  'rateio fora da seleção continua com o documento do lançamento');
select is((select pending_cents from public.revenue_invoice_group_totals
  where invoice_group_id = :'invoice_group' and reference_month = '2018-12-01'),
  1500::bigint, 'salvar o número sozinho preserva a situação de arquivo');
select is(public.set_split_document(:'gid_a', array[:'numbered_a', :'numbered_c']::uuid[], 'NF 99', true),
  1, 'arquiva somente o rateio que ainda estava pendente');
select is((select issued_cents from public.revenue_invoice_group_totals
  where invoice_group_id = :'invoice_group' and reference_month = '2018-12-01'),
  4500::bigint, 'soma o valor documentado dos rateios com número próprio ou herdado');
select split_id as linked_invoice_split from public.entry_split_rows where entry_id = :'revenue_entry' \gset
select throws_like(format($$select public.set_split_document(%L, array[%L, %L]::uuid[], 'NF 100', true)$$,
  :'gid_a', :'numbered_c', :'linked_invoice_split'), 'ha_rateios_com_nota_fiscal_ja_vinculada_retire_esses_rateios',
  'protege notas já vinculadas e rejeita toda a seleção');
select public.update_ledger_entry(:'other_receipt', '2018-12-12', 'Recebimento revisado', :'pix_a', null, false, 1500,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_r2', 'amount_cents', 1500, 'description', 'Parcela C')),
  :'acc_a');
select is((select document from public.entry_split_rows where entry_id = :'other_receipt'), 'NF 99',
  'editar o lançamento preserva a nota do rateio inalterado');
select public.update_ledger_entry(:'other_receipt', '2018-12-12', 'Recebimento com documento removido', :'pix_a', 'NF do lançamento', true, 1500,
  jsonb_build_array(jsonb_build_object('category_id', :'cat_r2', 'amount_cents', 1500, 'description', 'Parcela C',
    'document', '', 'document_filed', false)), :'acc_a');
select is((select document from public.entry_split_rows where entry_id = :'other_receipt'), null::text,
  'limpar o documento do rateio não repõe o número antigo');
select ok(not (select document_filed from public.entry_split_rows where entry_id = :'other_receipt'),
  'desmarcar o arquivamento no rateio prevalece sobre o parâmetro legado do lançamento');

select public.associates_create(:'gid_a', 'Pioneiro de teste', 'pioneiro', null, null, null, null, null, null) as aid \gset
select public.control_item_create(:'gid_a', 'Controle familiar de teste', 'etapa', 'administrativa',
  '[{"audience":"responsavel","initial_status":"pendente"}]'::jsonb, null, false) as control_id \gset
select lives_ok(format($$select public.control_status_set(%L, %L, 'ok', current_date, null, null)$$,
  :'aid', :'control_id'), 'pioneiro pode atualizar item exclusivo de responsáveis');

select public.relatives_create(:'aid', 'Familiar de teste', 'mae', null, false, false, null) as relative_id \gset
select id as link_id from public.relative_links where associate_id = :'aid' and relative_id = :'relative_id' \gset
select is((select financial from public.relative_links where id = :'link_id'), false, 'familiar não vira pagador automaticamente');
select public.relatives_set_financial(:'link_id');
select is((select financial from public.relative_links where id = :'link_id'), true, 'permite escolher pagador externo');
select public.relatives_set_financial(:'link_id');
select is((select financial from public.relative_links where id = :'link_id'), false, 'permite voltar ao próprio pagador');

select id as valid_id from public.control_items where group_id = :'gid_a' and name = 'Validade do registro' \gset
select id as year_id from public.control_items where group_id = :'gid_a' and name = 'Ano-base do registro' \gset
select is((select valid_until from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  current_date + 30, 'entrada de provisório grava o prazo de 30 dias em Validade do registro');
select is((select note from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  'provisório', 'prazo do provisório leva a nota "provisório"');
select is(public.associate_provisional_due_on(:'aid'), current_date + 30, 'prazo lido da Validade do registro');
select tests.logout() \gset
update public.control_items set directorate = 'financeira' where id in (:'valid_id', :'year_id');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.control_status_set(:'aid', :'valid_id', 'ok', current_date, '2024-02-29', null);
select gen_random_uuid() as request_id \gset
select jsonb_build_array(jsonb_build_object('category_id', :'cat_d', 'amount_cents', -5000,
  'description', 'Renovação', 'associate_id', :'aid')) as renewal_splits \gset
select public.registration_renew(:'request_id', :'gid_a', :'aid', current_date, 'Renovação', :'pix_a',
  null, false, -5000, :'renewal_splits', :'acc_a', null) as renewed_entry \gset

select is((select valid_until from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  '2025-02-28'::date, 'validade anterior mais doze meses');
select is((select value_year from public.control_statuses where associate_id = :'aid' and item_id = :'year_id'),
  extract(year from now() at time zone 'America/Sao_Paulo')::int, 'sugere o ano corrente');
select is(public.registration_renew(:'request_id', :'gid_a', :'aid', current_date, 'Renovação', :'pix_a',
  null, false, -5000, :'renewal_splits', :'acc_a', null), :'renewed_entry'::uuid, 'repetição devolve o mesmo lançamento');
select public.registration_renewal_review(:'request_id', 'undo', null, null, 'Registro duplicado');
select is((select valid_until from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  '2024-02-29'::date, 'desfazer restaura a validade anterior');

select tests.logout() \gset
delete from public.control_statuses where associate_id = :'aid' and item_id in (:'valid_id', :'year_id');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select gen_random_uuid() as provisional_request \gset
select public.registration_renew(:'provisional_request', :'gid_a', :'aid', current_date, 'Primeira renovação', :'pix_a',
  null, false, -5000, :'renewal_splits', :'acc_a', null) as provisional_entry \gset
select is((select valid_until from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  (current_date + interval '12 months')::date, 'registro provisório sem validade anterior conta da data do lançamento');
select is((select registration::text from public.associates where id = :'aid'), 'provisorio', 'renovação mantém situação cadastral');
select public.registration_renewal_review(:'provisional_request', 'undo', null, null, 'Cancelar atualização da ficha');
select is((select count(*) from public.control_statuses where associate_id = :'aid' and item_id in (:'valid_id', :'year_id')),
  0::bigint, 'desfazer remove tanto a nova validade quanto o novo ano-base');

select tests.logout() \gset
insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, note)
values (:'gid_a', :'aid', :'valid_id', 'ok', current_date - 10, current_date + 20, 'provisório');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select gen_random_uuid() as trial_request \gset
select public.registration_renew(:'trial_request', :'gid_a', :'aid', current_date, 'Renovação do provisório', :'pix_a',
  null, false, -5000, :'renewal_splits', :'acc_a', null) \gset
select is((select valid_until from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  (current_date + interval '12 months')::date, 'prazo provisório não soma: renovação conta da data do lançamento');
select is((select note from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  null, 'renovação tira a nota "provisório"');
select public.registration_renewal_review(:'trial_request', 'undo', null, null, 'Teste');

select tests.logout() \gset
update public.control_statuses set note = 'provisório' where associate_id = :'aid' and item_id = :'valid_id';
update public.associates set registration = 'definitivo' where id = :'aid';
select is((select count(*) from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  0::bigint, 'virar definitivo tira o prazo provisório');
insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason)
values (:'gid_a', :'aid', current_date, 'entrada', 'Teste');
select is((select count(*) from public.control_statuses where associate_id = :'aid' and item_id = :'valid_id'),
  0::bigint, 'entrada de definitivo não grava prazo');
select * from finish();
rollback;
