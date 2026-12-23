-- pgTAP: Plano de formação de adultos (Doc 19). Papéis e RLS, situação por linha/ramo e necessidades, curso ligado a um
-- evento de Ações (a situação das pessoas sobrevive a regravar a ação), guarda de curso com realizado, leitura sem
-- acesso às Ações e quarentena. Rode com `npm run test:db`.
begin;
select plan(49);
\ir _fixture.psql

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0a4', 'rls.colab.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a5', 'rls.acoes.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role) values
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'contributor', 'none'),
  (:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'viewer');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Assessora Formação', 'adulto', null, null, null, null, null, null) as apf \gset
select public.associates_create(:'gid_a', 'Adulto Formação', 'adulto', null, null, null, null, null, null) as adulto \gset
select public.associates_create(:'gid_a', 'Fora do Curso', 'adulto', null, null, null, null, null, null) as fora \gset
select public.task_plan_save(:'gid_a', null, 2031, null, '2030-11-01', 'em_execucao', null) as plano \gset
select id as org from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
\set resp '''[{"associate_id": "' :apf '"}]'''
select public.task_event_save(:'gid_a', null, :'plano', :'org', 'Curso Intermediário', null, '2031-04-10', '2031-04-12',
  null, null, null, null, null, false, null, '{}') as curso \gset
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
select throws_like(format($$select public.training_adult_save(%L, null, null, null, '[{"line": "dirigente", "level": 1}]')$$, :'adulto'), 'situacao_formativa_invalida', 'Preliminar não tem linha');
select lives_ok(format($$select public.training_adult_save(%L, null, null, null, '[{"level": 1}]')$$, :'apf'), 'necessidade de Preliminar, sem linha');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "escotista", "completed": 1}]', null)$$, :'adulto'), 'situacao_formativa_invalida', 'escotista precisa de ramo');
select throws_like(format($$select public.training_adult_save(%L, null, null, '[{"line": "dirigente", "completed": 2, "course": 1}]', null)$$, :'adulto'), 'situacao_formativa_invalida', 'curso abaixo do nível concluído');
select is((select count(*)::int from public.training_lines where associate_id = :'adulto'), 2, 'erro não apaga o que havia');

-- Tipo do curso: de quem edita o evento.
select throws_like(format($$select public.training_course_set(%L, 'intermediario', 'escotista', 'lobinho')$$, :'curso'), '%', 'sem papel nas Ações não define o curso');
select is(public.training_year(:'gid_a', 2031), '[]'::jsonb, 'evento comum não é curso');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select public.training_course_set(%L, 'inexistente', null, null)$$, :'curso'), 'curso_de_formacao_invalido', 'categoria inválida');
select lives_ok(format($$select public.training_course_set(%L, 'intermediario', 'escotista', 'lobinho')$$, :'curso'), 'quem edita o evento define o curso');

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
select throws_like(format($$select public.training_course_set(%L, '', null, null)$$, :'curso'), 'curso_com_participacao_realizada', 'nem deixa de ser curso');

-- Ações individuais.
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.training_action_save(null, :'adulto', 'concluir', 'Encaminhar conclusão', 'escotista', 'lobinho', 2, 2031, 3) as individual \gset
select is((select status from public.training_actions where id = :'individual'), 'previsto', 'ação nasce prevista');
select throws_like(format($$select public.training_action_save(null, %L, 'concluir', 'Sem nível', null, null, null, 2031, null)$$, :'adulto'), 'acao_de_formacao_invalida', 'concluir pede o nível');
select throws_like(format($$select public.training_action_status_set(%L, 'nao_realizado', null)$$, :'individual'), 'informe_por_que_nao_realizou', 'ação não realizada pede o motivo');
select lives_ok(format($$select public.training_action_status_set(%L, 'nao_realizado', 'Adiado')$$, :'individual'), 'ação não realizada');

-- Consulta e Colaborador leem e não gravam; quem só tem as Ações vê o tipo do curso e nada das pessoas.
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.training_lines where associate_id = :'adulto'), 2, 'Consulta lê');
select throws_like(format('select public.training_adult_save(%L, null, null, null, null)', :'adulto'), 'sem_permissao_formacao', 'Consulta não grava');
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_like(format($$select public.training_participation_set(%L, %L, 'previsto', null, false)$$, :'curso', :'adulto'), 'sem_permissao_formacao', 'Colaborador não grava');
select throws_like(format('select public.training_action_delete(%L)', :'individual'), 'acao_de_formacao_nao_encontrada', 'Colaborador não exclui ação');
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select is((select count(*)::int from public.training_courses where event_id = :'curso') * 10
  + (select count(*)::int from public.training_lines) + (select count(*)::int from public.training_participations), 10, 'só as Ações: vê o tipo do curso e mais nada');
select is(public.training_year(:'gid_a', 2031), '[]'::jsonb, 'só as Ações: sem o plano do ano');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.training_profiles) + (select count(*)::int from public.training_courses)
  + jsonb_array_length(public.training_year(:'gid_a', 2031)), 0, 'outro grupo não vê nada');

-- Quarentena esconde; tirar do plano apaga só o retrato.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.training_adult_remove(:'adulto');
select is((select count(*)::int from public.training_profiles where associate_id = :'adulto') * 10
  + (select count(*)::int from public.training_actions where associate_id = :'adulto'), 1, 'tirar do plano mantém as ações');
select public.associates_request_deletion(:'adulto', 'Cadastro em duplicidade');
select is((select count(*)::int from public.training_actions where associate_id = :'adulto')
  + (select count(*)::int from jsonb_array_elements(public.training_year(:'gid_a', 2031)->0->'people') p where p->>'associate_id' = :'adulto'), 0, 'quarentena esconde');

select * from finish();
rollback;
