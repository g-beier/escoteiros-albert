-- pgTAP: assistente do POP 03 (volunteer_admissions). Da entrevista ao começo da experiência: candidato sem
-- cadastro, cadastro, experiência e conclusão; quem não segue sem cadastro é apagado; Consulta só lê.
-- Rode com `npm run test:db`.
begin;
select plan(33);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.colab.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'viewer', 'viewer', 'contributor') \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Tutor Voluntário', 'adulto', null, null, null, null, null, null) as tutor \gset
select public.associates_create(:'gid_a', 'Adulto Voluntário', 'adulto', null, null, null, null, null, null) as adulto \gset

-- abrir
select throws_like(format($$select public.volunteer_start(%L, null, 'Ana Candidata', 'novo', 'escotista', null, current_date + 1, '{}')$$, :'gid_a'),
  'a_entrevista_nao_pode_ser_futura', 'entrevista não futura');
select throws_like(format($$select public.volunteer_start(%L, null, 'Ana Candidata', 'adulto', 'escotista', null, current_date, '{}')$$, :'gid_a'),
  'escolha_o_cadastro_do_voluntario', 'adulto pede o cadastro');
select throws_like(format($$select public.volunteer_start(%L, %L, null, 'retorno', 'escotista', null, current_date, '{}')$$, :'gid_a', :'adulto'),
  'o_cadastro_nao_corresponde_a_situacao_escolhida', 'retorno é de quem está desligado');
select public.volunteer_start(:'gid_a', null, 'Ana Candidata', 'novo', null, null, current_date - 100, '{v_vaga}') as ana \gset
select is((select candidate_name from public.volunteer_admissions where id = :'ana'), 'Ana Candidata', 'candidato guardado sem cadastro');
select is((select checks->'v_vaga'->>'by' from public.volunteer_admissions where id = :'ana'),
  '00000000-0000-0000-0000-00000000f0a1', 'quem assinalou');
select is((select count(*)::int from public.associates where name = 'Ana Candidata'), 0, 'não entra no cadastro');

-- consulta lê, não escreve; colaborador conduz
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.volunteer_admissions where id = :'ana'), 1, 'consulta lê');
select throws_like(format($$select public.volunteer_check(%L, 'v_curso', true, null)$$, :'ana'),
  'inscricao_nao_encontrada_ou_sem_permissao', 'consulta não assinala');
select throws_like(format($$select public.volunteer_finish(%L, 'desistencia')$$, :'ana'),
  'inscricao_nao_encontrada_ou_sem_permissao', 'consulta não apaga o candidato');
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select lives_ok(format($$select public.volunteer_check(%L, 'v_curso', true, 'Conferido')$$, :'ana'), 'colaborador assinala');
select is((select checks->'v_curso'->>'note' from public.volunteer_admissions where id = :'ana'), 'Conferido', 'observação gravada');
select lives_ok(format($$select public.volunteer_check(%L, 'v_curso', false, null)$$, :'ana'), 'colaborador desmarca');
select throws_like(format($$select public.volunteer_set(%L, '{"trial_end": "2030-01-01"}')$$, :'ana'), 'item_da_inscricao_invalido', 'campo desconhecido');

-- cadastro
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select public.volunteer_trial(%L, null, %L, current_date - 90, current_date + 10)$$, :'ana', :'tutor'),
  'cadastre_o_voluntario_antes_da_experiencia', 'experiência só depois do cadastro');
select public.associates_create(:'gid_a', 'Ana Candidata', 'adulto', null, null, '1990-05-10', null, null, null) as pessoa \gset
select throws_like(format($$select public.volunteer_enroll(%L, %L)$$, :'ana', :'pessoa'), 'informe_a_data_da_decisao_de_ingresso', 'cadastrar exige a data da decisão');
select public.volunteer_set(:'ana', jsonb_build_object('board_approved_on', current_date::text)) \gset
select public.associates_create(:'gid_a', 'Caio Menor', 'adulto', null, null, (current_date - interval '18 years' + interval '1 day')::date, null, null, null) as menor \gset
select throws_like(format($$select public.volunteer_enroll(%L, %L)$$, :'ana', :'menor'), 'o_voluntario_precisa_ter_18_anos', 'menor de 18 não entra');
select throws_like(format($$select public.volunteer_start(%L, %L, null, 'adulto', null, null, current_date, '{}')$$, :'gid_a', :'menor'),
  'o_voluntario_precisa_ter_18_anos', 'nem como adulto já cadastrado');
select lives_ok(format($$select public.volunteer_enroll(%L, %L)$$, :'ana', :'pessoa'), 'liga ao cadastro');
select ok((select candidate_name is null and enrolled_on = current_date and medical_due_on = current_date + 30
  from public.volunteer_admissions where id = :'ana'), 'dados do candidato saem; prazo da ficha médica entra');
select throws_like(format($$select public.volunteer_enroll(%L, %L)$$, :'ana', :'pessoa'), 'o_voluntario_ja_esta_cadastrado', 'cadastra uma vez');
select throws_like(format($$select public.volunteer_start(%L, %L, null, 'adulto', 'dirigente', null, current_date, '{}')$$, :'gid_a', :'pessoa'),
  'ja_existe_uma_inscricao_em_andamento_para_este_associado', 'uma aberta por pessoa');

-- experiência
select public.associates_add_function(p_associate_id => :'pessoa', p_kind => 'dirigente', p_title => 'Diretora', p_started_on => current_date - 90) as funcao \gset
select throws_like(format($$select public.volunteer_finish(%L, 'concluida')$$, :'ana'), 'registre_a_experiencia_antes_de_concluir', 'concluir exige a experiência');
select throws_like(format($$select public.volunteer_trial(%L, %L, %L, current_date - 90, current_date + 10)$$, :'ana', :'funcao', :'pessoa'),
  'escolha_outra_pessoa_para_acompanhar', 'ninguém acompanha a si');
select throws_like(format($$select public.volunteer_trial(%L, %L, %L, current_date - 90, current_date - 90)$$, :'ana', :'funcao', :'tutor'),
  'o_termino_da_experiencia_e_depois_do_inicio', 'término depois do início');
select throws_like(format($$select public.volunteer_trial(%L, null, %L, current_date, current_date + 90)$$, :'ana', :'tutor'),
  'funcao_nao_encontrada_ou_sem_permissao', 'experiência começada pede a função');
select lives_ok(format($$select public.volunteer_trial(%L, null, %L, current_date + 30, current_date + 120)$$, :'ana', :'tutor'), 'início marcado para depois, sem função ainda');
select throws_like(format($$select public.volunteer_finish(%L, 'concluida')$$, :'ana'), 'registre_a_experiencia_antes_de_concluir', 'marcada para depois: só conclui com a função');
select lives_ok(format($$select public.volunteer_trial(%L, %L, %L, current_date - 90, current_date + 10)$$, :'ana', :'funcao', :'tutor'), 'experiência');
select lives_ok(format($$select public.volunteer_finish(%L, 'concluida')$$, :'ana'), 'conclui');
select throws_like(format($$select public.volunteer_check(%L, 'v_curso', true, null)$$, :'ana'), 'a_inscricao_ja_foi_concluida', 'concluída não muda');

-- quem não segue sem cadastro é apagado, e o nome não fica no histórico
select public.volunteer_start(:'gid_a', null, 'Beto Candidato', 'transferencia', 'dirigente', null, current_date, '{}') as beto \gset
select lives_ok(format($$select public.volunteer_finish(%L, 'desistencia')$$, :'beto'), 'não segue');
select is((select count(*)::int from public.volunteer_admissions where id = :'beto'), 0, 'candidato apagado');
select tests.logout() \gset
select is((select count(*)::int from public.audit_events where action like 'enrollment.volunteer%' and details::text ilike '%candidat%'), 0,
  'histórico sem o nome do candidato');

select * from finish();
rollback;
