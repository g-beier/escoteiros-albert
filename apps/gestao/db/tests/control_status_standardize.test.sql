begin;
select plan(27);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.associates_create(:'gid_a', 'Outro jovem teste', 'lobinho', null, null, null, null, null, null) as assoc_a2 \gset
select public.relatives_create(:'assoc_a', 'Familiar teste', 'mae', null, false, false, null) as relative_a \gset
select public.control_item_create(:'gid_a', 'Coluna padronizável', 'documento', 'administrativa',
  '[{"audience":"jovem"},{"audience":"responsavel"}]', null, false) as status_item \gset
select public.control_item_create(:'gid_a', 'Ano padronizável', 'documento', 'administrativa',
  '[{"audience":"jovem"}]', null, false, 'ano') as year_item \gset
select public.control_item_create(:'gid_a', 'Data padronizável', 'documento', 'administrativa',
  '[{"audience":"jovem"}]', null, false, 'data') as date_item \gset
select public.control_item_create(:'gid_a', 'Curso padronizável', 'documento', 'administrativa',
  '[{"audience":"jovem","initial_status":"nao"}]', 24, false, 'data_registro', true) as record_item \gset
select public.control_item_create(:'gid_a', 'Estágio padronizável', 'etapa', 'administrativa',
  '[{"audience":"jovem","initial_status":"pendente"}]', null, false, 'data_etapa') as stage_item \gset

select is(public.control_status_standardize(:'status_item',
  jsonb_build_array(
    jsonb_build_object('id', :'assoc_a', 'relative', false),
    jsonb_build_object('id', :'assoc_a2', 'relative', false),
    jsonb_build_object('id', :'relative_a', 'relative', true)
  ), 'pendente', current_date, null, null), 3, 'padroniza associados e familiar em uma chamada');
select is((select count(*)::int from public.control_statuses
  where group_id = :'gid_a' and item_id = :'status_item' and status = 'pendente'), 3, 'as três situações foram atualizadas');
select is((select status::text from public.control_statuses where relative_id = :'relative_a' and item_id = :'status_item'),
  'pendente', 'atualiza a situação do familiar');
select throws_like(format($$select public.control_status_standardize(%L,
  jsonb_build_array(jsonb_build_object('id', %L, 'relative', false),
    jsonb_build_object('id', '00000000-0000-0000-0000-000000000099', 'relative', false)),
  'ok', current_date, null, null)$$, :'status_item', :'assoc_a'),
  'associado_nao_encontrado_ou_sem_permissao', 'um alvo inválido recusa toda a operação');
select is((select count(*)::int from public.control_statuses
  where group_id = :'gid_a' and item_id = :'status_item' and status = 'pendente'), 3,
  'falha não deixa atualização parcial');
select throws_like(format($$select public.control_status_standardize(%L,
  jsonb_build_array(jsonb_build_object('id', %L, 'relative', false),
    jsonb_build_object('id', %L, 'relative', false)), 'ok', current_date, null, null)$$,
  :'status_item', :'assoc_a', :'assoc_a'),
  'pessoa_repetida_na_lista', 'a lista rejeita pessoas repetidas');
select is(public.control_status_standardize(:'year_item',
  jsonb_build_array(
    jsonb_build_object('id', :'assoc_a', 'relative', false),
    jsonb_build_object('id', :'assoc_a2', 'relative', false)
  ), null, current_date, null, 2026), 2, 'padroniza valor de ano');
select is((select string_agg(value_year::text, ',' order by associate_id)
  from public.control_statuses where group_id = :'gid_a' and item_id = :'year_item'), '2026,2026',
  'aplica o ano escolhido aos associados');
select is(public.control_status_standardize(:'date_item',
  jsonb_build_array(
    jsonb_build_object('id', :'assoc_a', 'relative', false),
    jsonb_build_object('id', :'assoc_a2', 'relative', false)
  ), null, current_date, current_date + 200, null), 2, 'padroniza valor de data');
select is((select count(*)::int from public.control_statuses
  where group_id = :'gid_a' and item_id = :'date_item' and valid_until = current_date + 200), 2,
  'aplica a data escolhida aos associados');
select throws_like(format($$select public.control_status_standardize(%L,
  jsonb_build_array(jsonb_build_object('id', %L, 'relative', false)), null, current_date, null, 2026)$$,
  :'status_item', :'assoc_a'),
  'o_item_nao_guarda_ano_2', 'recusa um valor incompatível com a coluna');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.control_status_standardize(%L,
  jsonb_build_array(jsonb_build_object('id', %L, 'relative', false)), 'ok', current_date, null, null)$$,
  :'status_item', :'assoc_a'),
  'sem_permissao_para_padronizar_o_controle', 'consulta não padroniza colunas');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is(public.control_status_standardize(:'record_item',
  jsonb_build_array(jsonb_build_object('id', :'assoc_a', 'relative', false)),
  'nao', null, null, null), 1, 'padroniza Não sem data de curso');
select is((select status::text from public.control_statuses where associate_id = :'assoc_a' and item_id = :'record_item'),
  'nao', 'Não é armazenado como situação distinta de pendente');
select lives_ok(format($$select public.control_status_set(%L, %L, 'nao', null, null, null)$$,
  :'assoc_a', :'record_item'), 'salva Não sem exigir uma data do curso');
select is((select status::text || ':' || coalesce(status_date::text, '-') from public.control_statuses
  where associate_id = :'assoc_a' and item_id = :'record_item'),
  'nao:-', 'Não não mantém uma data de curso');
select lives_ok(format($$select public.control_status_set(%L, %L, 'nao', null, null, null)$$,
  :'assoc_a', :'status_item'), 'Não é aceito sem configuração na coluna');
select is((select status::text from public.control_statuses where associate_id = :'assoc_a' and item_id = :'status_item'),
  'nao', 'Não fica distinto de pendente na coluna padrão');
select lives_ok(format($$select public.control_item_update(
  %L, 'Coluna padronizável', 'documento', 'administrativa',
  '[{"audience":"jovem"},{"audience":"responsavel"}]'::jsonb, null, false, true, 'situacao', false
)$$, :'status_item'), 'importar configuração antiga não desabilita Não');
select ok((select allow_no from public.control_items where id = :'status_item'),
  'Não permanece habilitado em todos os itens');
select is(public.control_status_standardize(:'record_item',
  jsonb_build_array(jsonb_build_object('id', :'assoc_a', 'relative', false)),
  null, '2026-03-10', null, null), 1, 'padroniza data do curso');
select is((select valid_until from public.control_statuses where associate_id = :'assoc_a' and item_id = :'record_item'),
  '2028-03-10'::date, 'calcula a validade a partir da data do curso');
select is(public.control_status_standardize(:'stage_item',
  jsonb_build_array(jsonb_build_object('id', :'assoc_a', 'relative', false)),
  'pendente', '2026-03-10', null, null), 1, 'padroniza início do estágio');
select public.import_batch(:'gid_a', jsonb_build_array(jsonb_build_object(
  'kind', 'controle',
  'rows', jsonb_build_array(jsonb_build_object(
    'line', 2, 'audience', 'jovem', 'personId', :'assoc_a', 'person', 'Associado RLS A',
    'cells', jsonb_build_array(jsonb_build_object('itemId', :'stage_item', 'status', 'ok'))
  ))
))) \gset
select is((select status::text || ':' || status_date::text from public.control_statuses
  where associate_id = :'assoc_a' and item_id = :'stage_item'),
  'ok:2026-03-10', 'importar OK mantém a data de início do estágio');

-- início de estágio marcado para depois
select lives_ok(format($$select public.control_status_set(%L, %L, 'pendente', current_date + 40, null, null)$$, :'assoc_a', :'stage_item'), 'estágio pendente aceita início futuro');
select throws_ok(format($$select public.control_status_set(%L, %L, 'ok', current_date + 40, null, null)$$, :'assoc_a', :'stage_item'), 'a_data_da_situacao_nao_pode_ser_futura', 'concluído, não');
select throws_ok(format($$select public.control_status_set(%L, %L, 'pendente', current_date + 40, null, null)$$, :'assoc_a', :'status_item'), 'a_data_da_situacao_nao_pode_ser_futura', 'nem os outros itens');

select * from finish();
rollback;
