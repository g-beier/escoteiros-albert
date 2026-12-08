-- pgTAP: formatos de acompanhamento das Ações (035): período (mensal, contínua, etapas (037), única) × unidade (grupo,
-- seção + linha do grupo, pessoa); ação do mês; antecedência e datas comemorativas dos órgãos. Rode com
-- `npm run test:db`.
begin;
select plan(32);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Acomp') as alcateia \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Acomp') as tropa \gset
select public.associates_create(:'gid_a', 'Voluntário Um', 'adulto', null, null, null, null, null, null) as vol1 \gset
select public.associates_create(:'gid_a', 'Voluntário Dois', 'adulto', null, null, null, null, null, null) as vol2 \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', 'em_execucao', null) as plano \gset
select id as chefias from public.task_areas where group_id = :'gid_a' and short = 'chefias' \gset
select id as dme from public.task_areas where group_id = :'gid_a' and short = 'DME' \gset
\set resp '''[{"area_id": "' :chefias '"}]'''

-- órgãos: do grupo, de fora e comemorativas (a antecedência é a mesma em todo evento e se ajusta no evento, 036)
select ok(not (select external from public.task_organizers where group_id = :'gid_a' and name = 'GEAS'), 'GEAS é do grupo');
select ok((select external from public.task_organizers where group_id = :'gid_a' and name = 'Região'), 'Região é de fora');
select ok((select commemorative from public.task_organizers where group_id = :'gid_a' and name = 'Datas especiais'), 'datas especiais são comemorativas');

-- calendário impresso: por etapas (os semestres), por seção
\set semestres '[{"label": "1º semestre", "starts_on": "2027-01-01", "ends_on": "2027-07-01"}, {"label": "2º semestre", "starts_on": "2027-08-01", "ends_on": "2027-12-01"}]'
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'etapas', 'Calendário impresso', null, null, null, null,
  'A cada ciclo de programa', null, array[:'alcateia', :'tropa']::uuid[], null, null, :resp::jsonb, '[]', 'secao', false,
  '{}', 'dia', :'semestres'::jsonb) as cal \gset
select is((select count(*)::int from public.task_stages where task_id = :'cal'), 2, 'etapas gravadas');
select is((select jsonb_agg(s->>'label') from public.task_rows t, jsonb_array_elements(t.stages) s where t.id = :'cal'),
  '["1º semestre", "2º semestre"]'::jsonb, 'etapas na visão, na ordem');
select id as s1 from public.task_stages where task_id = :'cal' and position = 0 \gset
select id as s2 from public.task_stages where task_id = :'cal' and position = 1 \gset
select lives_ok(format($$select public.task_check_set(%L, null, %L, null, '2026-11-20', null, null, %L)$$, :'cal', :'alcateia', :'s1'),
  '1º semestre da Alcateia com data');
select throws_like(format($$select public.task_check_set(%L, '2027-03-01', %L, 'ok', null, null)$$, :'cal', :'alcateia'),
  'informe_a_etapa', 'por etapas precisa da etapa');
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null, null, %L)$$, :'cal', :'s1'),
  'escolha_a_secao', 'sem linha do grupo, precisa da seção');

-- salvar de novo mantém a etapa com id (e a marca); a que falta some com as marcas
select public.task_save(:'gid_a', :'cal', :'plano', 'sem_data', 'etapas', 'Calendário impresso', null, null, null, null,
  null, null, array[:'alcateia', :'tropa']::uuid[], null, null, :resp::jsonb, '[]', 'secao', false, '{}', 'dia',
  jsonb_build_array(jsonb_build_object('id', :'s1', 'label', 'Escolha', 'starts_on', '2027-01-01', 'ends_on', '2027-02-01'))) \gset
select is((select label from public.task_stages where id = :'s1'), 'Escolha', 'etapa renomeada no lugar');
select is((select count(*)::int from public.task_checks where stage_id = :'s1'), 1, 'marca da etapa mantida');
select ok(not exists (select 1 from public.task_stages where id = :'s2'), 'etapa tirada some');

-- etapa fora do plano, sem etapas, e marca de etapa de outra ação
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'etapas', 'Fora', null, null, null, null,
  null, null, null, null, null, %L, '[]', 'grupo', false, '{}', 'dia', '[{"label": "X", "starts_on": "2028-01-01", "ends_on": "2028-02-01"}]')$$,
  :'gid_a', :'plano', :resp), '{"key": "a_etapa_fica_fora_do_plano"%', 'etapa fora do plano');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'etapas', 'Sem etapas', null, null, null, null,
  null, null, null, null, null, %L, '[]', 'grupo', false, '{}', 'dia', '[]')$$, :'gid_a', :'plano', :resp),
  'informe_as_etapas', 'por etapas pede etapas');
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'etapas', 'Marco simbólico', null, null, null, null,
  null, null, null, null, null, :resp::jsonb, '[]', 'grupo', false, '{}', 'dia',
  '[{"label": "Julho", "starts_on": "2027-07-01", "ends_on": "2027-07-01"}]') as marco \gset
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null, null, %L)$$, :'marco', :'s1'),
  'informe_a_etapa', 'etapa de outra ação');

-- plano de segurança: contínua por seção + linha do grupo
select public.task_save(:'gid_a', null, :'plano', 'continua', 'continua', 'Plano de segurança', null, null, null, null,
  'Sempre', '{2,3,4}', array[:'tropa']::uuid[], null, null, :resp::jsonb, '[]', 'secao', true, '{}', 'dia') as seg \gset
select lives_ok(format($$select public.task_check_set(%L, '2027-02-10', null, 'ok', null, null)$$, :'seg'), 'linha do grupo');
select lives_ok(format($$select public.task_check_set(%L, '2027-02-10', %L, 'nao', null, null)$$, :'seg', :'tropa'), 'linha da seção');
select is((select count(*)::int from public.task_checks where task_id = :'seg'), 2, 'uma marca por linha no mesmo mês');
select throws_like(format($$select public.task_check_set(%L, '2027-01-10', null, 'ok', null, null)$$, :'seg'),
  'a_acao_nao_e_acompanhada_nesse_mes', 'janeiro não se aplica');

-- inscrição num curso: nominal (pessoas acompanhadas, não os responsáveis)
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Inscrição no CI', null, null, null, '2027-05-20',
  null, null, null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'dme')), '[]', 'pessoa', false,
  array[:'vol1', :'vol2']::uuid[], 'ate') as ci \gset
select is((select jsonb_array_length(people) from public.task_rows where id = :'ci'), 2, 'pessoas na visão');
select lives_ok(format($$select public.task_check_set(%L, null, null, 'ok', '2026-11-20', null, %L)$$, :'ci', :'vol1'),
  'marca a pessoa');
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'ci'),
  'a_pessoa_nao_e_acompanhada_nesta_acao', 'nominal precisa da pessoa');
select throws_like(format($$select public.task_check_set(%L, null, %L, 'ok', null, null)$$, :'ci', :'tropa'),
  'a_acao_e_acompanhada_por_pessoa', 'nominal não aceita seção');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Sem pessoas', null, null, null, null,
  null, null, null, null, null, %L, '[]', 'pessoa', false, '{}', 'dia')$$, :'gid_a', :'plano', :resp),
  'escolha_as_pessoas_acompanhadas', 'nominal pede pessoas');

-- ação do mês: o prazo vira o último dia do mês
select public.task_save(:'gid_a', null, :'plano', 'mes', 'unica', 'Fichas médicas', null, null, null, '2027-04-10',
  null, null, null, null, null, :resp::jsonb, '[]', 'grupo', false, '{}', 'mes') as mes \gset
select is((select due_on from public.tasks where id = :'mes'), '2027-04-30'::date, 'ação do mês vence no fim do mês');
select is((select due_kind from public.tasks where id = :'mes'), 'mes', 'tipo de prazo gravado');
-- tipos sem sobreposição (041): cada tipo só aceita o próprio acompanhamento e prazo
select throws_like(format($$select public.task_save(%L, null, %L, 'continua', 'continua', 'Contínua com prazo', null, null, null,
  '2027-04-10', null, '{3,4}', null, null, null, %L, '[]')$$, :'gid_a', :'plano', :resp), 'a_acao_continua_nao_tem_prazo',
  'contínua não tem prazo');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'etapas', 'Etapas com prazo', null, null, null,
  '2027-04-10', null, null, null, null, null, %L, '[]', p_due_kind => 'ate',
  p_stages => '[{"label": "1º semestre", "starts_on": "2027-01-01", "ends_on": "2027-07-01"}]')$$, :'gid_a', :'plano', :resp),
  'na_acao_sem_data_fixa_o_prazo_e_so_ate_uma_data_quando_ela_e', 'sem data fixa: prazo só na uma vez');
select throws_like(format($$select public.task_save(%L, null, %L, 'mes', 'etapas', 'Mês em etapas', null, null, null,
  '2027-04-10', null, null, null, null, null, %L, '[]', p_due_kind => 'mes',
  p_stages => '[{"label": "1º semestre", "starts_on": "2027-01-01", "ends_on": "2027-07-01"}]')$$, :'gid_a', :'plano', :resp),
  'a_acao_do_mes_tem_um_registro_so', 'ação do mês é uma vez');

-- trocar de unidade limpa o que não vale mais
select public.task_save(:'gid_a', :'cal', :'plano', 'sem_data', 'etapas', 'Calendário impresso', null, null, null, null,
  null, null, null, null, null, :resp::jsonb, '[]', 'grupo', false, '{}', 'dia', :'semestres'::jsonb) \gset
select is((select count(*)::int from public.task_sections where task_id = :'cal'), 0, 'unidade grupo: sem seções');

-- órgão novo
select lives_ok(format($$select public.task_organizer_save(%L, null, 'Fórum E2E', null, true, false)$$, :'gid_a'), 'órgão novo');
select ok((select external from public.task_organizers where group_id = :'gid_a' and name = 'Fórum E2E'), 'órgão novo de fora');
select is((select cadence::text from public.tasks where id = :'marco'), 'etapas', 'cadência por etapas');

select * from finish();
rollback;
