-- pgTAP: Plano de formação de adultos (Doc 19). Papéis e RLS, situação por linha/ramo e necessidades, curso = evento
-- de um órgão de cursos das Ações (a situação das pessoas sobrevive a regravar a ação), guarda de curso com realizado, leitura sem
-- acesso às Ações e quarentena. Rode com `npm run test:db`.
begin;
select plan(65);
\ir _fixture.psql

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0a4', 'rls.colab.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a5', 'rls.acoes.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'contributor') \gset
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'viewer') \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Assessora Formação', 'adulto', null, null, null, null, null, null) as apf \gset
select public.associates_create(:'gid_a', 'Adulto Formação', 'adulto', null, null, null, null, null, null) as adulto \gset
select public.associates_create(:'gid_a', 'Fora do Curso', 'adulto', null, null, null, null, null, null) as fora \gset
select public.task_plan_save(:'gid_a', null, 2031, null, '2030-11-01', 'em_execucao', null) as plano \gset
select id as org from public.task_organizers where group_id = :'gid_a' and name = 'Cursos' \gset
select id as geas from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_event_save(:'gid_a', null, :'plano', :'geas', 'Acampamento', null, '2031-05-10', null,
  null, null, null, null, null, null, '{}') as comum \gset
\set resp '''[{"associate_id": "' :apf '"}]'''
select public.task_event_save(:'gid_a', null, :'plano', :'org', 'Curso Intermediário', null, '2031-04-10', '2031-04-12',
  null, null, null, null, null, null, '{}') as curso \gset
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Curso Intermediário', null, :'curso', '2031-01-01',
  null, null, null, null, null, null, :resp::jsonb, '[]', 'pessoa', false, array[:'adulto', :'apf']::uuid[]) as acao \gset

-- Editor do Associados, sem papel nas Ações.
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
\set linhas '''[{"line": "escotista", "branch": "lobinho", "completed": 1, "course": 2}, {"line": "dirigente", "branch": null, "completed": 0, "course": 0}]'''
\set necessidades '''[{"line": "escotista", "branch": "lobinho", "level": 2}, {"title": "EAD de teste", "done": true, "done_on": "2030-05-01"}]'''
select lives_ok(format('select public.training_adult_save(%L, %L, %L, %L, %L)', :'adulto', :'apf', ' nota ', :linhas, :necessidades), 'Editor grava o adulto');
select is((select advisor_id from public.training_profiles where associate_id = :'adulto'), :'apf'::uuid, 'APF gravado');
select is((select notes from public.training_profiles where associate_id = :'adulto'), 'nota', 'observação aparada');
select is((select count(*)::int from public.training_lines where associate_id = :'adulto'), 2, 'duas linhas');
select is((select count(*)::int from public.training_needs where associate_id = :'adulto' and done), 1, 'uma necessidade realizada');
select is((select count(*)::int from public.audit_events where action = 'training.adult_saved' and entity_id = :'adulto'), 1, 'gravação auditada');
select public.training_adult_save(:'adulto', :'apf', 'nota', :linhas, :necessidades);
select is((select count(*)::int from public.audit_events where action = 'training.adult_saved' and entity_id = :'adulto'), 1, 'regravar igual não gera histórico');
select is((select count(*)::int from public.training_lines where associate_id = :'adulto'), 2, 'as listas substituem as anteriores');

select throws_like(format('select public.training_adult_save(%L, %L, null, null, null)', :'adulto', :'adulto'), 'apf_de_si_mesmo', 'APF de si mesmo');
select throws_like(format('select public.training_adult_save(%L, %L, null, null, null)', :'adulto', :'assoc_a'), 'apf_nao_encontrado', 'APF precisa ser adulto');
select throws_like(format('select public.training_adult_save(%L, null, null, null, null)', :'assoc_a'), 'formacao_so_de_adultos', 'jovem não entra no plano');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "dirigente"}, {"line": "dirigente"}]', null)$$, :'adulto'), 'linha_de_formacao_repetida', 'linha repetida');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "formador", "completed": 4}]', null)$$, :'adulto'), 'situacao_formativa_invalida', 'formador vai até o nível 3 (ECF, CNGA-1, CNGA-2)');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "programa", "completed": 3}]', null)$$, :'adulto'), 'situacao_formativa_invalida', 'programa vai até o nível 2');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "institucional", "completed": 3}]', null)$$, :'adulto'), 'situacao_formativa_invalida', 'institucional também');
savepoint gi;
select lives_ok(format($$select public.training_adult_save(%L, null, null, '[{"line": "institucional", "completed": 1, "course": 2}]', '[{"line": "institucional", "level": 1}, {"line": "institucional", "level": 2}]')$$, :'adulto'), 'Gestor Institucional: CNGI-1 e CNGI-2');
select is((select count(*)::int from public.training_needs where associate_id = :'adulto' and line = 'institucional'), 2, 'e as duas necessidades');
rollback to gi;
select throws_like(format($$select public.training_adult_save(%L, null, null, null, '[{"line": "dirigente", "level": 1}]')$$, :'adulto'), 'situacao_formativa_invalida', 'Preliminar não tem linha');
select lives_ok(format($$select public.training_adult_save(%L, null, null, null, '[{"level": 1}]')$$, :'apf'), 'necessidade de Preliminar, sem linha');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "escotista", "completed": 1}]', null)$$, :'adulto'), 'situacao_formativa_invalida', 'escotista precisa de ramo');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "dirigente", "completed": 2, "course": 1}]', null)$$, :'adulto'), 'situacao_formativa_invalida', 'curso abaixo do nível concluído');
select is((select count(*)::int from public.training_lines where associate_id = :'adulto'), 2, 'erro não apaga o que havia');

-- O órgão diz que é um curso (quem lê os órgãos é das Ações).
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is((select array_agg(name) from public.task_organizers where group_id = :'gid_a' and courses), array['Cursos'], 'Cursos nasce como órgão de cursos');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is((select array_agg(c->>'title') from jsonb_array_elements(public.training_year(:'gid_a', 2031)) c), array['Curso Intermediário'], 'só o evento do órgão de cursos aparece, sem mais nada no cadastro');
select throws_like(format($$select public.training_participation_set(%L, %L, 'previsto', null, true)$$, :'comum', :'adulto'), 'sem_permissao_formacao', 'evento comum não recebe participação');
select throws_like(format('select public.training_course_price_set(%L, 100)', :'comum'), 'sem_permissao_formacao', 'nem valor');

-- Situação das pessoas, valor e custeio: Editor do Associados.
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is(jsonb_array_length(public.training_year(:'gid_a', 2031)->0->'people'), 2, 'pessoas do evento, sem acesso às Ações');
select is(public.training_year(:'gid_a', 2031)->0->'people'->0->>'status', 'previsto', 'sem registro = previsto');
select throws_like(format($$select public.training_participation_set(%L, %L, 'inscrito', null, false)$$, :'curso', :'fora'), 'pessoa_fora_do_curso', 'só quem está na lista');
select throws_like(format($$select public.training_participation_set(%L, %L, 'nao_realizado', ' ', false)$$, :'curso', :'apf'), 'informe_por_que_nao_realizou', 'não realizado pede o motivo');
select throws_like(format($$select public.training_participation_set(%L, %L, 'talvez', null, false)$$, :'curso', :'apf'), 'situacao_de_curso_invalida', 'situação inválida');
select lives_ok(format($$select public.training_participation_set(%L, %L, 'realizado', null, true)$$, :'curso', :'adulto'), 'realizado e custeado');
select lives_ok(format('select public.training_course_price_set(%L, 21500)', :'curso'), 'valor do curso');
select throws_like(format('select public.training_course_price_set(%L, -1)', :'curso'), 'curso_de_formacao_invalido', 'valor negativo');

-- Regravar a ação do evento (task_people é apagada e refeita) não perde a situação; quem sai da lista e realizou fica.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_save(:'gid_a', :'acao', :'plano', 'evento', 'mensal', 'Curso Intermediário', null, :'curso', '2031-01-01',
  null, null, null, null, null, null, :resp::jsonb, '[]', 'pessoa', false, array[:'adulto', :'apf']::uuid[]) \gset
select is((select status from public.training_participations where event_id = :'curso' and associate_id = :'adulto'), 'realizado', 'regravar as pessoas preserva a situação');
select public.task_save(:'gid_a', :'acao', :'plano', 'evento', 'mensal', 'Curso Intermediário', null, :'curso', '2031-01-01',
  null, null, null, null, null, null, :resp::jsonb, '[]', 'pessoa', false, array[:'fora']::uuid[]) \gset
select is((select count(*)::int from jsonb_array_elements(public.training_year(:'gid_a', 2031)->0->'people') p
  where p->>'associate_id' = :'adulto' and p->>'status' = 'realizado' and not (p->>'listed')::boolean), 1, 'saiu da lista, mas realizou: continua');
select is(jsonb_array_length(public.training_year(:'gid_a', 2031)->0->'people'), 2, 'previsto que saiu da lista some');
select throws_like(format('select public.task_event_delete(%L)', :'curso'), 'curso_com_participacao_realizada', 'evento com realizado não é excluído');
select throws_like(format('select public.task_event_save(%L, %L, %L, %L, %L, null, %L, null, null, null, null, null, null, null, %L)', :'gid_a', :'curso', :'plano', :'geas', 'Curso Intermediário', '2031-04-10', '{}'), 'curso_com_participacao_realizada', 'nem muda para um órgão que não é de cursos');

-- Necessidade: mês e cursos que a atendem.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_event_save(:'gid_a', null, :'plano', :'org', 'Outro Curso', null, '2031-06-10', null,
  null, null, null, null, null, null, '{}') as outro \gset
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select id as need from public.training_needs where associate_id = :'adulto' and level = 2 \gset
select updated_at::text as versao from public.training_profiles where associate_id = :'adulto' \gset
select lives_ok(format('select public.training_need_plan(%L, array[%L, %L]::uuid[], %L)', :'need', :'outro', :'curso', '2031-03-15'), 'dois cursos possíveis');
select is((select array_agg(event_id order by position) from public.training_need_events where need_id = :'need'), array[:'outro', :'curso']::uuid[], 'na ordem de preferência');
select is((select month from public.training_needs where id = :'need'), '2031-03-01'::date, 'o mês vale o 1º dia');
select throws_like(format('select public.training_need_plan(%L, array[%L]::uuid[], null)', :'need', :'comum'), 'cursos_da_necessidade_invalidos', 'evento comum não atende');
select lives_ok(format('select public.training_need_reviewed(%L, %L)', :'need', :'outro'), 'aviso conferido');
select public.training_need_plan(:'need', array[:'outro']::uuid[], '2031-03-01');
select is((select array_agg(event_id || ' ' || reviewed) from public.training_need_events where need_id = :'need'), array[:'outro' || ' true'], 'escolher um tira os outros e mantém o conferido');
select lives_ok(format($$select public.training_participation_set(%L, %L, 'inscrito', null, false)$$, :'outro', :'adulto'), 'quem escolheu o curso na necessidade pode ser marcado');
select is((select p->>'listed' from jsonb_array_elements(public.training_year(:'gid_a', null)) c, jsonb_array_elements(c->'people') p
  where c->>'id' = :'outro' and p->>'associate_id' = :'adulto'), 'false', 'aparece no curso, fora da lista do evento');
select is((select c->>'tracked' from jsonb_array_elements(public.training_year(:'gid_a', 2031)) c where c->>'id' = :'outro'), 'false', 'curso sem acompanhamento nas Ações');

-- Gravar o adulto: a necessidade é a mesma pelo id, e uma tela velha não grava por cima. (now() é fixo na transação.)
select throws_like(format('select public.training_adult_save(%L, null, null, null, null, %L)', :'adulto', '2000-01-01 00:00:00-02'), 'formacao_mudou', 'versão antiga é recusada');
select public.training_adult_save(:'adulto', :'apf', 'nota', :linhas,
  jsonb_build_array(jsonb_build_object('id', :'need', 'line', 'escotista', 'branch', 'lobinho', 'level', 2)), :'versao');
select is((select id || ' ' || month || ' ' || (select count(*) from public.training_need_events x where x.need_id = n.id)
  from public.training_needs n where associate_id = :'adulto'), :'need' || ' 2031-03-01 1', 'mantém id, mês e cursos');
select lives_ok(format('select public.training_need_mark(%L, true)', :'need'), 'realizada');
select is((select done_on from public.training_needs where id = :'need'), public.tasks_today(), 'com a data de hoje');
select public.training_need_mark(:'need', false);
select is((select done::text || coalesce(done_on::text, '') from public.training_needs where id = :'need'), 'false', 'e desfeita');
select is((select count(*)::int from public.audit_events where action = 'training.need_marked' and entity_id = :'adulto'), 2, 'marcas auditadas');

-- Consulta e Colaborador leem e não gravam; quem só tem as Ações não vê nada do plano.
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.training_lines where associate_id = :'adulto'), 2, 'Consulta lê');
select throws_like(format('select public.training_adult_save(%L, null, null, null, null)', :'adulto'), 'sem_permissao_formacao', 'Consulta não grava');
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_like(format($$select public.training_participation_set(%L, %L, 'previsto', null, false)$$, :'curso', :'adulto'), 'sem_permissao_formacao', 'Colaborador não grava');
select throws_like(format('select public.training_need_mark(%L, true)', :'need'), 'sem_permissao_formacao', 'nem marca necessidade');
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select is((select count(*)::int from public.training_courses where event_id = :'curso') * 10
  + (select count(*)::int from public.training_lines) + (select count(*)::int from public.training_participations), 0, 'só as Ações: nada do plano');
select is(public.training_year(:'gid_a', 2031), '[]'::jsonb, 'só as Ações: sem o plano do ano');
select is((select count(*)::int from jsonb_array_elements(public.training_board(:'gid_a')->'people') p where p->>'id' = :'adulto'), 1, 'o cartão do mês, sim');
select ok(public.training_board(:'gid_a')::text !~ '"(funded|reason|price_cents|notes|advisor_id)"', 'sem valores, custeio, motivos, APF nem observação');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.training_profiles) + (select count(*)::int from public.training_courses)
  + jsonb_array_length(public.training_year(:'gid_a', 2031)) + (public.training_board(:'gid_a') is not null)::int, 0, 'outro grupo não vê nada');

-- Quarentena esconde; tirar do plano apaga só o retrato.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.training_adult_remove(:'adulto');
select is((select count(*)::int from public.training_profiles where associate_id = :'adulto') * 10
  + (select count(*)::int from public.training_participations where associate_id = :'adulto' and status = 'realizado'), 1, 'tirar do plano mantém os cursos feitos');
select public.associates_request_deletion(:'adulto', 'Cadastro em duplicidade');
select is((select count(*)::int from public.training_participations where associate_id = :'adulto')
  + (select count(*)::int from jsonb_array_elements(public.training_year(:'gid_a', 2031)) c, jsonb_array_elements(c->'people') p where p->>'associate_id' = :'adulto'), 0, 'quarentena esconde');

select * from finish();
rollback;
