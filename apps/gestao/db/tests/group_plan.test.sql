-- pgTAP: Plano de Grupo (Doc 02): indicadores do grupo, edições, diagnóstico, metas e importação. `npm run test:db`.
begin;
select plan(62);
\ir _fixture.psql

select is((select count(*)::int from public.group_indicators where group_id = :'gid_a' and merged_into is null), 116, 'o grupo novo nasce com o catálogo');
select is((select edition || '|' || priority from public.group_indicators where group_id = :'gid_a' and code = '069'), '15|1', 'com nova edição e prioridade');

select id as other_area from public.task_areas where group_id = :'gid_b' and short = 'DME' \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.group_indicator_save(:'gid_a', null, 'Valores', '  O grupo  cuida do material comum? ', 1, null), 'G01', 'próprio recebe G01');
select is((select text from public.group_indicators where group_id = :'gid_a' and code = 'G01'), 'O grupo cuida do material comum?', 'texto limpo');
select is(public.group_indicator_save(:'gid_a', null, 'Gestão', 'Outro indicador próprio?', null, null), 'G02', 'o seguinte, G02');
select throws_ok(format('select public.group_indicator_save(%L, %L, %L, %L, null, null)', :'gid_a', 'G09', 'Valores', 'Com código inventado?'), 'indicador_nao_encontrado');
select throws_ok(format('select public.group_indicator_save(%L, %L, %L, %L, null, null)', :'gid_a', '070', 'Valores', 'Código unido a outro?'), 'indicador_nao_encontrado');
select throws_ok(format('select public.group_indicator_save(%L, null, %L, %L, null, null)', :'gid_a', 'Outra', 'Área que não existe?'), 'escolha_a_area_do_indicador');
select throws_ok(format('select public.group_indicator_delete(%L, %L)', :'gid_a', '059'), 'indicador_do_catalogo_nao_se_apaga');

select public.group_plan_create(:'gid_a', 2027) as plan \gset
select is((select year || '|' || status || '|' || starts_on from public.task_plans where id = :'plan'), '2027|rascunho|2026-11-01', 'o plano é o próprio ano das Ações');
select is(public.group_plan_create(:'gid_a', 2027), :'plan', 'sem indicadores, criar de novo aproveita o ano');
select count(public.group_plan_indicator_set(:'plan', c, true)::text) from unnest(array['002', '069', 'G01']) c \gset
select throws_ok(format('select public.group_plan_indicator_set(%L, %L, true)', :'plan', '070'), 'indicador_nao_encontrado');
select public.group_indicator_set_active(:'gid_a', 'G02', false) \gset
select throws_ok(format('select public.group_plan_indicator_set(%L, %L, true)', :'plan', 'G02'), 'indicador_aposentado');
select lives_ok(format('select public.group_indicator_delete(%L, %L)', :'gid_a', 'G02'), 'apaga o próprio sem uso');
select throws_ok(format('select public.group_indicator_delete(%L, %L)', :'gid_a', 'G01'), 'indicador_em_uso_aposente');
select throws_ok(format('select public.group_plan_create(%L, 2027)', :'gid_a'), 'ja_existe_plano_de_grupo_nesse_ano');
select public.group_indicator_save(:'gid_a', 'G01', 'Gestão', 'Texto novo do rascunho?', 1, null) \gset
select is((select text from public.group_plan_indicators where plan_id = :'plan' and code = 'G01'), 'Texto novo do rascunho?', 'o rascunho acompanha o cadastro');

select public.group_plan_diagnosis_save(:'plan', '002', 'parcial', E'Vai bem.\nFalta constância.') \gset
select is((select answer || '|' || situation from public.group_plan_indicators where plan_id = :'plan' and code = '002'), E'parcial|Vai bem.\nFalta constância.', 'diagnóstico com as linhas');
select throws_ok(format('select public.group_plan_diagnosis_save(%L, %L, %L, null)', :'plan', '059', 'sim'), 'indicador_fora_do_plano');
select throws_ok(format('select public.group_plan_diagnosis_save(%L, %L, %L, null)', :'plan', '002', 'talvez'), 'resposta_do_diagnostico_invalida');

select id as area from public.task_areas where group_id = :'gid_a' and short = 'DME' \gset
select public.group_plan_goal_save(:'plan', null, 'Ter *100%* dos adultos *com PPF*', array['069', 'G01'], :'area', 2029, 'Relação dos adultos') as goal \gset
select public.group_plan_goal_save(:'plan', null, 'Ter *80%* dos jovens', array['002'], null, 2027) as single \gset
select throws_ok(format('select public.group_plan_goal_save(%L, null, %L, array[%L], null)', :'plan', 'Fora do plano', '059'), 'indicador_fora_do_plano');
select throws_ok(format('select public.group_plan_goal_save(%L, null, %L, %L, null)', :'plan', 'Sem indicador', '{}'), 'ligue_a_meta_a_um_indicador');
select throws_ok(format('select public.group_plan_goal_save(%L, null, %L, array[%L], %L)', :'plan', 'Área de outro grupo', '002', :'other_area'), 'area_nao_encontrada_2');
select throws_ok(format('select public.group_plan_indicator_set(%L, %L, false)', :'plan', '002'), 'indicador_tem_metas_so_dele');
select lives_ok(format('select public.group_plan_indicator_set(%L, %L, false)', :'plan', 'G01'), 'meta com outro indicador deixa tirar este');
select is((select array_agg(code) from public.group_plan_goal_indicators where goal_id = :'goal'), array['069'], 'e continua no outro');
select throws_ok(format('select public.group_plan_goal_save(%L, null, %L, array[%L], null, 2026)', :'plan', 'Prazo antes do plano', '002'), 'prazo_da_meta_fora_do_plano');
select throws_ok(format('select public.group_plan_goal_set_outcome(%L, %L)', :'goal', 'atingida'), 'aprove_o_plano_de_grupo_antes');
select throws_ok(format('select public.group_plan_goal_result_save(%L, current_date, %L, null)', :'goal', '10%'), 'aprove_o_plano_de_grupo_antes');
select throws_ok(format('select public.group_plan_version_save(%L, %L)', :'plan', 'Cedo demais'), 'aprove_o_plano_de_grupo_antes');
select throws_ok(format('select public.group_plan_set_status(%L, %L)', :'plan', 'encerrado'), 'aprove_o_plano_de_grupo_antes_de_encerrar');

select public.group_plan_set_status(:'plan', 'aprovado') \gset
select is((select label || '|' || jsonb_array_length(content->'goals') from public.group_plan_versions where plan_id = :'plan'), 'Plano aprovado|2', 'aprovar guarda como o plano estava');
-- aprovado: corrige quem tem a permissão própria
select tests.logout() \gset
delete from public.membership_permissions where group_id = :'gid_a' and user_id = '00000000-0000-0000-0000-00000000f0a1' and permission = 'acoes:corrigir-plano-de-grupo';
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(format('select public.group_plan_indicators_replace(%L, array[%L, %L])', :'plan', '002', '059'), 'sem_permissao_para_corrigir_o_plano_de_grupo');
select throws_ok(format('select public.group_plan_goal_result_save(%L, current_date, %L, null)', :'goal', '10%'), 'sem_permissao_para_corrigir_o_plano_de_grupo');
select tests.logout() \gset
insert into public.membership_permissions(group_id, user_id, permission) values (:'gid_a', '00000000-0000-0000-0000-00000000f0a1', 'acoes:corrigir-plano-de-grupo');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(format('select public.group_plan_indicators_replace(%L, array[%L])', :'plan', '002'), 'indicador_tem_metas_so_dele');
select lives_ok(format('select public.group_plan_indicators_replace(%L, array[%L, %L, %L])', :'plan', '002', '069', '059'), 'corrige os indicadores do aprovado');
select is((select answer from public.group_plan_indicators where plan_id = :'plan' and code = '002'), 'parcial', 'os que ficam guardam o diagnóstico');
select public.group_plan_goal_save(:'plan', :'goal', 'Ter *90%* dos adultos *com PPF*', array['069'], null, 2030, null) \gset
select is((select (content->'goals'->0->>'dueYear') from public.group_plan_versions where plan_id = :'plan'), '2029', 'a versão aprovada não muda');
select is(public.group_plan_snapshot(:'plan')->'goals'->0->>'dueYear', '2030', 'o plano de agora, sim');
select lives_ok(format('select public.group_plan_version_save(%L, %L)', :'plan', 'Revisão de junho'), 'guarda uma versão no caminho');
select public.group_plan_goal_result_save(:'goal', current_date - 1, '40%', 'Primeira conta') \gset
select public.group_plan_goal_result_save(:'goal', current_date - 1, '45%', null) \gset
select is((select string_agg(result, ',') from public.group_plan_goal_results where goal_id = :'goal'), '45%', 'um registro por dia');
select throws_ok(format('select public.group_plan_goal_result_save(%L, current_date + 1, %L, null)', :'goal', '99%'), 'data_do_resultado_invalida');
select throws_ok(format('select public.group_plan_goal_set_outcome(%L, %L)', :'goal', 'atingida'), 'meta_ainda_no_prazo');
select throws_ok(format('select public.group_plan_delete(%L)', :'plan'), 'plano_de_grupo_nao_esta_em_rascunho');
select public.group_indicator_save(:'gid_a', '002', 'Valores', 'Texto mudado depois de aprovar?', 1, '02') \gset
select isnt((select text from public.group_plan_indicators where plan_id = :'plan' and code = '002'), 'Texto mudado depois de aprovar?', 'o aprovado guarda o texto');

select public.group_plan_diagnosis_save(:'plan', '002', 'parcial', null, true) \gset
select is((select text from public.group_plan_indicators where plan_id = :'plan' and code = '002'), 'Texto mudado depois de aprovar?', 'a correção pode trazer o texto de hoje');

select public.group_plan_create(:'gid_a', 2028, :'plan') as next \gset
select is((select string_agg(code || ':' || coalesce(answer, '-'), ' ' order by code) from public.group_plan_indicators where plan_id = :'next'),
  '002:- 059:- 069:-', 'o plano seguinte leva os indicadores, sem o diagnóstico');
select is((select string_agg(due_year || ':' || (continues_id = :'goal'), ',') from public.group_plan_goals where plan_id = :'next'), '2030:true',
  'e as metas que não venceram, com o prazo delas');
select public.group_plan_create(:'gid_a', 2029, :'plan', array['002', '059']) as chosen \gset
select is((select string_agg(code, ' ' order by code) from public.group_plan_indicators where plan_id = :'chosen'), '002 059', 'ou os escolhidos na criação');

select public.group_plan_set_status(:'plan', 'encerrado') \gset
select throws_ok(format('select public.group_plan_goal_delete(%L)', :'goal'), public.err('o_ano_esta_encerrado', '[2027]'));
select tests.logout() \gset
update public.group_plan_goals set outcome = 'atingida' where id = :'goal';
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(format('select public.group_plan_set_status(%L, %L)', :'plan', 'rascunho'), 'metas_com_resultado_impedem_reabrir');

-- origem das ações
select is((select confrelid from pg_constraint where conname = 'task_origins_indicator_fkey'), 'public.group_indicators'::regclass::oid, 'a origem aponta para o indicador do grupo');

-- importação
select lives_ok(format('select public.import_batch(%L, %L::jsonb)', :'gid_a', $j$[
  {"kind":"indicadores","rows":[{"line":2,"code":"G07","area":"Finanças","text":"Indicador importado?","priority":2,"edition":null,"active":true}]},
  {"kind":"plano-de-grupo","rows":[{"line":2,"startYear":2030,"status":"encerrado","code":"G07","area":"Finanças","text":"Texto antigo?","answer":"nao","situation":null}]},
  {"kind":"plano-metas","rows":[{"line":2,"id":"00000000-0000-4000-8000-0000000fe001","startYear":2030,"statement":"Ter *3* fontes","codes":["G07"],"area":"DF","dueYear":2032,"verification":"Balanço","continues":null,"outcome":"atingida"}]},
  {"kind":"plano-resultados","rows":[{"line":2,"goal":"00000000-0000-4000-8000-0000000fe001","date":"2026-06-30","result":"2 fontes","comment":null}]}
]$j$), 'importa um plano já encerrado');
select is((select p.status || '|' || i.text || '|' || g.outcome from public.group_plan_goals g join public.task_plans p on p.id = g.plan_id
  join public.group_plan_indicators i on i.plan_id = p.id where g.id = '00000000-0000-4000-8000-0000000fe001'), 'encerrado|Texto antigo?|atingida', 'com o texto, o id e o resultado');

-- acesso
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.task_plans where group_id = :'gid_a'), 0, 'outro grupo não lê o plano');
select is((select count(*)::int from public.group_indicators where group_id = :'gid_a'), 0, 'nem os indicadores');
select throws_ok(format('select public.group_plan_diagnosis_save(%L, %L, null, null)', :'next', '002'), 'plano_de_grupo_nao_encontrado');
select throws_ok(format('select public.group_plan_goal_delete(%L)', :'single'), 'plano_de_grupo_nao_encontrado');
select throws_ok(format('select public.group_plan_snapshot(%L)', :'next'), 'plano_de_grupo_nao_encontrado');
select throws_ok(format('select public.group_plan_content(%L)', :'next'), '42501');
select throws_ok(format('select public.group_indicator_save(%L, null, %L, %L, null, null)', :'gid_a', 'Valores', 'De outro grupo?'), 'so_editores_das_acoes_podem_fazer_esta_alteracao');
select throws_ok(format('insert into public.task_plans(group_id, year, title, starts_on) values (%L, 2050, %L, %L)', :'gid_b', 'Direto', '2049-11-01'), '42501', null, 'sem escrita direta, nem no próprio grupo');

select * from finish();
rollback;
