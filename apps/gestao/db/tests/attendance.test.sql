-- pgTAP: frequência (071). Jovens: marcas por associado + seção + sábado (só sábados), em lote, limpar, sábado sem
-- atividade por seção; adultos: lançamentos (vários na mesma data) e marcas; revisão escolhida; só Editor do
-- Associados escreve, Consulta lê, outro grupo não vê. Exclusão de seção leva a frequência ao destino. Importação
-- (frequencia-jovens.csv, frequencia-adultos.csv) por import_batch.
-- Rode com `npm run test:db`.
begin;
select plan(49);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Freq') as alc \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Freq 2') as alc2 \gset
select public.associates_create(:'gid_a', 'Lobo Freq', 'lobinho', :'alc', null, '2017-01-10', null, '2024-03-01', null) as lobo \gset
select public.associates_create(:'gid_a', 'Loba Freq', 'lobinho', :'alc', null, '2017-02-10', null, '2024-03-01', null) as loba \gset
select public.associates_create(:'gid_a', 'Adulto Freq', 'adulto', null, null, null, null, null, null) as adulto \gset

-- jovens
select is(public.attendance_youth_set(:'gid_a', jsonb_build_array(
  jsonb_build_object('associate_id', :'lobo', 'section_id', :'alc', 'day', '2026-03-07'),
  jsonb_build_object('associate_id', :'loba', 'section_id', :'alc', 'day', '2026-03-07')), 'ok'), 2, 'marca em lote');
select is((select review_status from public.attendance_youth_marks where associate_id = :'lobo'), 'revisado', 'nasce revisada');
select is(public.attendance_youth_set(:'gid_a', jsonb_build_array(
  jsonb_build_object('associate_id', :'lobo', 'section_id', :'alc', 'day', '2026-03-07')), 'ok'), 0, 'mesma marca não conta');
select lives_ok(format($$select public.attendance_youth_set(%L, jsonb_build_array(jsonb_build_object('associate_id', %L, 'section_id', %L, 'day', '2026-03-07')), 'fj')$$,
  :'gid_a', :'lobo', :'alc2'), 'o mesmo sábado em outra seção (transição)');
select is((select count(*)::int from public.attendance_youth_marks where associate_id = :'lobo'), 2, 'marcas duplicadas por seção');
select throws_like(format($$select public.attendance_youth_set(%L, jsonb_build_array(jsonb_build_object('associate_id', %L, 'section_id', %L, 'day', '2026-03-08')), 'ok')$$,
  :'gid_a', :'lobo', :'alc'), 'celulas_de_frequencia_invalidas', 'só aos sábados');
select throws_like(format($$select public.attendance_youth_set(%L, jsonb_build_array(jsonb_build_object('associate_id', %L, 'section_id', %L, 'day', '2026-03-07')), 'sim')$$,
  :'gid_a', :'lobo', :'alc'), 'marca_de_frequencia_invalida', 'marca de adulto recusada');
select is(public.attendance_youth_set(:'gid_a', jsonb_build_array(
  jsonb_build_object('associate_id', :'loba', 'section_id', :'alc', 'day', '2026-03-07')), null), 1, 'limpa');
select lives_ok(format($$select public.attendance_section_off_set(%L, '2026-03-14', true)$$, :'alc'), 'sábado sem atividade');
select throws_like(format($$select public.attendance_section_off_set(%L, '2026-03-15', true)$$, :'alc'), 'frequencia_so_aos_sabados', 'sem atividade só aos sábados');

-- adultos
select public.attendance_session_save(:'gid_a', null, '2026-04-23', 'CDE') as s1 \gset
select public.attendance_session_save(:'gid_a', null, '2026-04-23', 'Reunião') as s2 \gset
select is((select array_agg(position order by position) from public.attendance_sessions where day = '2026-04-23' and group_id = :'gid_a'), array[0, 1], 'dois lançamentos na mesma data');
select is((select label from public.attendance_sessions where id = :'s2'), 'REUNIÃO', 'rótulo gravado em maiúsculas');
select public.attendance_session_move(:'gid_a', :'s2', :'s1', 'before');
select is((select array_agg(label order by position) from public.attendance_sessions where day = '2026-04-23' and group_id = :'gid_a'),
  array['REUNIÃO', 'CDE'], 'muda a ordem na mesma data');
select is((select details->'after'->>'position' from public.audit_events where action = 'attendance.session_moved' and entity_id = :'s2'), '1', 'ordem auditada');
select public.attendance_session_save(:'gid_a', null, '2026-04-30', 'OUTRO') as s3 \gset
select throws_like(format($$select public.attendance_session_move(%L, %L, %L, 'after')$$, :'gid_a', :'s3', :'s1'),
  'ordem_de_lancamentos_invalida', 'só na mesma data');
select public.attendance_session_move(:'gid_a', :'s2', :'s1', 'after');
select is((select array_agg(label order by position) from public.attendance_sessions where day = '2026-04-23' and group_id = :'gid_a'),
  array['CDE', 'REUNIÃO'], 'volta para depois');
select is(public.attendance_adult_set(:'gid_a', jsonb_build_array(jsonb_build_object('session_id', :'s1', 'associate_id', :'adulto')), 'sim'), 1, 'marca de adulto');
select throws_like(format($$select public.attendance_adult_set(%L, jsonb_build_array(jsonb_build_object('session_id', %L, 'associate_id', %L)), 'ok')$$,
  :'gid_a', :'s1', :'adulto'), 'marca_de_frequencia_invalida', 'marca de jovem recusada');
select is(public.attendance_review_set(:'gid_a', jsonb_build_array(jsonb_build_object('associate_id', :'lobo', 'section_id', :'alc', 'day', '2026-03-07')),
  jsonb_build_array(jsonb_build_object('session_id', :'s1', 'associate_id', :'adulto')), 'para_revisar'), 2, 'marca para revisar quando escolhido');

select lives_ok(format('select public.attendance_adult_note(%L, %L, %L, %L, %L)', :'gid_a', :'s1', :'adulto', 'sim', '  Apoio fora da sede '),
  'observação na marca');
select public.attendance_adult_set(:'gid_a', jsonb_build_array(jsonb_build_object('session_id', :'s1', 'associate_id', :'adulto')), 'nao');
select is((select mark || ':' || note from public.attendance_adult_marks where session_id = :'s1' and associate_id = :'adulto'),
  'nao:Apoio fora da sede', 'trocar a marca mantém a observação');
select public.attendance_adult_set(:'gid_a', jsonb_build_array(jsonb_build_object('session_id', :'s1', 'associate_id', :'adulto')), 'sim');
select throws_like(format('select public.attendance_adult_note(%L, %L, %L, %L, %L)', :'gid_a', :'s1', :'adulto', 'sim', repeat('x', 501)),
  'observacao_de_frequencia_longa', 'observação com mais de 500 caracteres recusada');

-- permissões
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format('select public.attendance_adult_note(%L, %L, %L, %L, %L)', :'gid_a', :'s1', :'adulto', 'sim', 'x'),
  'sem_permissao_frequencia', 'consulta não anota');
select is((select count(*)::int from public.attendance_youth_marks where group_id = :'gid_a'), 2, 'consulta lê');
select throws_like(format($$select public.attendance_youth_set(%L, jsonb_build_array(jsonb_build_object('associate_id', %L, 'section_id', %L, 'day', '2026-03-07')), 'f')$$,
  :'gid_a', :'lobo', :'alc'), 'sem_permissao_frequencia', 'consulta não lança');
select throws_like(format($$select public.attendance_session_delete(%L)$$, :'s2'), 'lancamento_de_frequencia_nao_encontrado', 'consulta não exclui lançamento');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.attendance_youth_marks), 0, 'outro grupo não vê');

-- exclusão de seção leva a frequência ao destino (marca repetida: fica a do destino)
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_update(:'lobo', 'Lobo Freq', '2017-01-10', null, '2024-03-01', null, 'provisorio', null, 'lobinho', :'alc2', null) \gset
select public.associates_update(:'loba', 'Loba Freq', '2017-02-10', null, '2024-03-01', null, 'provisorio', null, 'lobinho', :'alc2', null) \gset
select lives_ok(format($$select public.section_delete(%L, %L)$$, :'alc', :'alc2'), 'exclui a seção com destino');
select is((select string_agg(mark, ',') from public.attendance_youth_marks where associate_id = :'lobo'), 'fj', 'fica a marca do destino');
select is((select count(*)::int from public.attendance_section_off where section_id = :'alc2'), 1, 'sábado sem atividade vai junto');

-- importação (import_batch): marcas em lote por valor, sábado sem atividade; lançamento = data + rótulo
select is(public.import_batch(:'gid_a', jsonb_build_array(jsonb_build_object('kind', 'frequencia-jovens', 'rows', jsonb_build_array(
    jsonb_build_object('line', 2, 'personId', :'lobo', 'sectionId', :'alc2', 'date', '2026-05-02', 'mark', 'ok'),
    jsonb_build_object('line', 3, 'person', 'Loba Freq', 'personBirth', '2017-02-10', 'section', 'Alcateia Freq 2', 'date', '2026-05-02', 'mark', 'ok'),
    jsonb_build_object('line', 4, 'personId', :'loba', 'sectionId', :'alc2', 'date', '2026-05-09', 'mark', 'f'),
    jsonb_build_object('line', 5, 'sectionId', :'alc2', 'date', '2026-05-16', 'mark', 'sem_atividade'))))),
  jsonb_build_object('frequencia-jovens', jsonb_build_object('marcas', 3, 'sabados_sem_atividade', 1)), 'importa jovens');
select is((select count(*)::int from public.attendance_youth_marks where day in ('2026-05-02', '2026-05-09')), 3, 'marcas gravadas');
select is((select count(*)::int from public.attendance_section_off where section_id = :'alc2' and day = '2026-05-16'), 1, 'sábado sem atividade gravado');
select throws_like(format($$select public.import_batch(%L, jsonb_build_array(jsonb_build_object('kind', 'frequencia-jovens', 'rows',
    jsonb_build_array(jsonb_build_object('line', 7, 'personId', %L, 'sectionId', %L, 'date', '2026-05-03', 'mark', 'ok')))))$$,
  :'gid_a', :'lobo', :'alc2'), '{"key": "frequencia_jovens_csv_linha"%', 'erro com a linha');
select is(public.import_batch(:'gid_a', jsonb_build_array(jsonb_build_object('kind', 'frequencia-adultos', 'rows', jsonb_build_array(
    jsonb_build_object('line', 2, 'date', '2026-04-23', 'label', 'cde', 'personId', :'adulto', 'mark', 'nao'),
    jsonb_build_object('line', 3, 'date', '2026-06-01', 'label', 'Pedal', 'personId', :'adulto', 'mark', 'sim'),
    jsonb_build_object('line', 4, 'date', '2026-06-01', 'label', 'Pedal'),
    jsonb_build_object('line', 5, 'date', '2026-06-06', 'label', ''))))),
  jsonb_build_object('frequencia-adultos', jsonb_build_object('lancamentos', 2, 'marcas', 2)), 'importa adultos');
select is((select mark from public.attendance_adult_marks where session_id = :'s1' and associate_id = :'adulto'), 'nao',
  'mesmo dia e rótulo (sem diferenciar maiúsculas) = o mesmo lançamento');
select is((select count(*)::int from public.attendance_sessions where group_id = :'gid_a' and day in ('2026-06-01', '2026-06-06')), 2,
  'cria só os lançamentos que faltam');

-- período de atividades e destaque dos adultos
select lives_ok(format($$select public.attendance_period_set(%L, 2026, '2026-02-28', '2026-12-12')$$, :'gid_a'), 'grava o período');
select is((select ends_on from public.attendance_periods where group_id = :'gid_a' and year = 2026), '2026-12-12'::date, 'período gravado');
select throws_like(format($$select public.attendance_period_set(%L, 2026, '2026-12-12', '2026-02-28')$$, :'gid_a'),
  'periodo_de_frequencia_invalido', 'fora de ordem recusado');
select throws_like(format($$select public.attendance_period_set(%L, 2026, '2026-02-28', '2027-01-02')$$, :'gid_a'),
  'periodo_de_frequencia_invalido', 'outro ano recusado');
select lives_ok(format($$select public.attendance_period_set(%L, 2026, null, null)$$, :'gid_a'), 'sem datas = ano inteiro');
select is((select count(*)::int from public.attendance_periods where group_id = :'gid_a'), 0, 'período apagado');
select lives_ok(format($$select public.attendance_settings_set(%L, 70)$$, :'gid_a'), 'grava o destaque');
select throws_like(format($$select public.attendance_settings_set(%L, 0)$$, :'gid_a'), 'percentual_de_frequencia_invalido', 'percentual fora de 1 a 100');

-- OK da DME no alerta de faltas
select lives_ok(format($$select public.attendance_absence_ack(%L, %L, '2026-03-21')$$, :'gid_a', :'lobo'), 'DME dá OK nas faltas');
select lives_ok(format($$select public.attendance_absence_ack(%L, %L, '2026-03-07')$$, :'gid_a', :'lobo'), 'OK mais antigo não volta atrás');
select is((select through_day from public.attendance_absence_acks where associate_id = :'lobo'), '2026-03-21'::date, 'vale até o último sábado visto');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.attendance_absence_ack(%L, %L, '2026-04-04')$$, :'gid_a', :'lobo'),
  'sem_permissao_frequencia', 'só Editor do Associados dá OK');

select * from finish();
rollback;
