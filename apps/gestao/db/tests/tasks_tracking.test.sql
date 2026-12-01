-- pgTAP: formatos de acompanhamento das Ações (035): período (mensal, contínua, semestral, única) × unidade (grupo,
-- seção + linha do grupo, pessoa); ação do mês; antecedência e datas comemorativas dos órgãos. Rode com
-- `npm run test:db`.
begin;
select plan(23);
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

-- órgãos: antecedência e comemorativas
select is((select lead_months from public.task_organizers where group_id = :'gid_a' and name = 'GEAS')::int, 2, 'grupo: 2 meses');
select is((select lead_months from public.task_organizers where group_id = :'gid_a' and name = 'Região')::int, 4, 'de fora: 4 meses');
select ok((select commemorative from public.task_organizers where group_id = :'gid_a' and name = 'Datas especiais'), 'datas especiais são comemorativas');

-- calendário impresso: a cada semestre, por seção
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'semestral', 'Calendário impresso', null, null, null, null,
  'A cada ciclo de programa', null, array[:'alcateia', :'tropa']::uuid[], null, null, :resp::jsonb, '[]', 'secao', false,
  '{1,2}', '{}', 'dia') as cal \gset
select is((select semesters from public.tasks where id = :'cal'), '{1,2}'::smallint[], 'semestres gravados');
select lives_ok(format($$select public.task_check_set(%L, '2027-01-01', %L, null, '2026-11-20', null)$$, :'cal', :'alcateia'),
  '1º semestre da Alcateia com data');
select throws_like(format($$select public.task_check_set(%L, '2027-03-01', %L, 'ok', null, null)$$, :'cal', :'alcateia'),
  'Informe o semestre%', 'semestral só aceita o 1º dia do semestre');
select throws_like(format($$select public.task_check_set(%L, '2027-01-01', null, 'ok', null, null)$$, :'cal'),
  'Escolha a seção%', 'sem linha do grupo, precisa da seção');

-- primeiro semestre só
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'semestral', 'Marco simbólico', null, null, null, null,
  'Primeiro semestre', null, array[:'alcateia']::uuid[], null, null, :resp::jsonb, '[]', 'secao', false, '{1}', '{}', 'dia') as marco \gset
select throws_like(format($$select public.task_check_set(%L, '2027-08-01', %L, 'ok', null, null)$$, :'marco', :'alcateia'),
  '%nesse semestre%', 'fora do semestre marcado');

-- plano de segurança: contínua por seção + linha do grupo
select public.task_save(:'gid_a', null, :'plano', 'continua', 'continua', 'Plano de segurança', null, null, null, null,
  'Sempre', '{2,3,4}', array[:'tropa']::uuid[], null, null, :resp::jsonb, '[]', 'secao', true, '{}', '{}', 'dia') as seg \gset
select lives_ok(format($$select public.task_check_set(%L, '2027-02-10', null, 'ok', null, null)$$, :'seg'), 'linha do grupo');
select lives_ok(format($$select public.task_check_set(%L, '2027-02-10', %L, 'nao', null, null)$$, :'seg', :'tropa'), 'linha da seção');
select is((select count(*)::int from public.task_checks where task_id = :'seg'), 2, 'uma marca por linha no mesmo mês');
select throws_like(format($$select public.task_check_set(%L, '2027-01-10', null, 'ok', null, null)$$, :'seg'),
  '%nesse mês%', 'janeiro não se aplica');

-- inscrição num curso: nominal (pessoas acompanhadas, não os responsáveis)
select public.task_save(:'gid_a', null, :'plano', 'pontual', 'unica', 'Inscrição no CI', null, null, null, '2027-05-20',
  null, null, null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'dme')), '[]', 'pessoa', false, '{}',
  array[:'vol1', :'vol2']::uuid[], 'ate') as ci \gset
select is((select jsonb_array_length(people) from public.task_rows where id = :'ci'), 2, 'pessoas na visão');
select lives_ok(format($$select public.task_check_set(%L, null, null, 'ok', '2026-11-20', null, %L)$$, :'ci', :'vol1'),
  'marca a pessoa');
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'ci'),
  'A pessoa não é acompanhada%', 'nominal precisa da pessoa');
select throws_like(format($$select public.task_check_set(%L, null, %L, 'ok', null, null)$$, :'ci', :'tropa'),
  '%por pessoa%', 'nominal não aceita seção');
select throws_like(format($$select public.task_save(%L, null, %L, 'pontual', 'unica', 'Sem pessoas', null, null, null, null,
  null, null, null, null, null, %L, '[]', 'pessoa', false, '{}', '{}', 'dia')$$, :'gid_a', :'plano', :resp),
  'Escolha as pessoas%', 'nominal pede pessoas');

-- ação do mês: o prazo vira o último dia do mês
select public.task_save(:'gid_a', null, :'plano', 'pontual', 'unica', 'Fichas médicas', null, null, null, '2027-04-10',
  null, null, null, null, null, :resp::jsonb, '[]', 'grupo', false, '{}', '{}', 'mes') as mes \gset
select is((select due_on from public.tasks where id = :'mes'), '2027-04-30'::date, 'ação do mês vence no fim do mês');
select is((select due_kind from public.tasks where id = :'mes'), 'mes', 'tipo de prazo gravado');

-- trocar de unidade limpa o que não vale mais
select public.task_save(:'gid_a', :'cal', :'plano', 'sem_data', 'semestral', 'Calendário impresso', null, null, null, null,
  null, null, null, null, null, :resp::jsonb, '[]', 'grupo', false, '{1,2}', '{}', 'dia') \gset
select is((select count(*)::int from public.task_sections where task_id = :'cal'), 0, 'unidade grupo: sem seções');

-- órgão com antecedência própria
select lives_ok(format($$select public.task_organizer_save(%L, null, 'Fórum E2E', null, true, 6, false)$$, :'gid_a'), 'órgão novo');
select is((select lead_months from public.task_organizers where group_id = :'gid_a' and name = 'Fórum E2E')::int, 6, 'antecedência própria');
select is((select cadence::text from public.tasks where id = :'marco'), 'semestral', 'cadência semestral');

select * from finish();
rollback;
