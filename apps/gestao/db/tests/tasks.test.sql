-- pgTAP: módulo Ações (031–033). Quem não revisa cria ações e marca o acompanhamento só das
-- que ele ou uma área dele responde (pelo associado ligado ao acesso); reserva sem sobreposição;
-- Consulta só lê; outro grupo não vê nada. Rode com `npm run test:db`.
begin;
select plan(67);
\ir _fixture.psql

-- Chefe: Colaborador nas Ações, ligado a um adulto escotista da Tropa.
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0a4', 'rls.chefe.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a5', 'rls.outro.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'none', 'none', 'none', 'contributor') \gset
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'contributor') \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select ok((select count(*) from public.task_organizers where group_id = :'gid_a') >= 9, 'órgãos semeados');
select ok(exists(select 1 from public.task_areas where group_id = :'gid_a' and short = 'DME'), 'área DME semeada');
select ok((select count(*) from public.planning_indicators where merged_into is null) = 116, 'catálogo de indicadores');
select is((select merged_into from public.planning_indicators where code = '070'), '069', 'código antigo vira apelido');

select public.create_section(:'gid_a', 'escoteiro', 'Tropa Ações') as tropa \gset
select ok(exists(select 1 from public.task_areas where section_id = :'tropa'), 'seção nova vira área');
select id as area_tropa from public.task_areas where section_id = :'tropa' \gset
select id as area_dme from public.task_areas where group_id = :'gid_a' and short = 'DME' \gset
select public.associates_create(:'gid_a', 'Chefe Ações', 'adulto', null, null, null, null, null, null) as chefe \gset
select public.associates_create(:'gid_a', 'Outro Ações', 'adulto', null, null, null, null, null, null) as outro \gset
select public.associates_add_function(:'chefe', 'escotista', null, current_date - 30, :'tropa') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'chefe') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a5', :'outro') \gset

select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-15', null) as plano \gset
select is((select starts_on from public.task_plans where id = :'plano'), '2026-11-01'::date, 'plano começa no 1º do mês');
select throws_like(format($$select public.task_plan_save(%L, null, 2027, null, '2026-11-01', null)$$, :'gid_a'),
  '{"key": "ja_existe_o_plano_de"%', 'um plano por ano');
select id as org_geas from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset

select public.task_event_save(:'gid_a', null, :'plano', :'org_geas', 'Acampamento Geral de Grupo', 'AGG', '2027-05-01',
  '2027-05-02', null, null, null, null, null, null, array[:'tropa']::uuid[]) as agg \gset
select is((select ends_on from public.task_events where id = :'agg'), '2027-05-02'::date, 'evento de dois dias');

-- Ação da Tropa (área), da DME e contínua.
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Preparação do AGG', null, :'agg', '2027-02-01',
  '2027-05-01', null, null, null, 15, null, jsonb_build_array(jsonb_build_object('area_id', :'area_tropa')),
  '[{"kind": "outra", "name": "Calendário"}, {"kind": "indicador", "code": "059"}]') as prep \gset
-- códigos unidos são um indicador só
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Códigos unidos', null, null, null,
  null, null, '{4}', null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'area_dme')),
  '[{"kind": "indicador", "code": "070"}, {"kind": "indicador", "code": "069"}, {"kind": "indicador", "code": "059"}]') as unidos \gset
select is((select origins from public.task_rows where id = :'unidos'), '[{"code": "069", "name": null, "merged": ["070", "071"]},
  {"code": "059", "name": null, "merged": null}]'::jsonb, 'o código unido grava o principal, uma vez');
select public.task_delete(:'unidos');
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Avaliação da Pastelada', null, null, null,
  null, 'Até 10.5', '{4,5}', null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'area_dme')),
  '[{"kind": "outra", "name": "Doc01"}]') as pastel \gset
select is((select months from public.tasks where id = :'pastel'), '{4,5}'::smallint[], 'sem data fixa uma vez: meses marcados');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Com prazo', null, null, null,
  '2027-05-10', null, '{5}', null, null, null, %L, '[]', p_due_kind => 'ate')$$, :'gid_a', :'plano',
  jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))),
  'na_acao_sem_data_fixa_os_meses_marcados_fazem_o_papel_do_prazo', 'sem data fixa: os meses fazem o papel do prazo');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Com início', null, null,
  '2027-03-01', null, null, '{5}', null, null, null, %L, '[]')$$, :'gid_a', :'plano',
  jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))),
  'na_acao_sem_data_fixa_os_meses_marcados_fazem_o_papel_do_prazo', 'sem data fixa: nem início');
select public.task_save(:'gid_a', null, :'plano', 'continua', 'continua', 'Comprovantes digitalizados', null, null, null,
  null, null, '{3,4,5}'::smallint[], null, null, null, jsonb_build_array(jsonb_build_object('associate_id', :'chefe')), '[]') as cont \gset
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Sem responsável', null, null, null,
  null, null, null, null, null, null, '[]', '[]')$$, :'gid_a', :'plano'), 'escolha_pelo_menos_um_responsavel_ou_marque_o_responsavel', 'responsável obrigatório');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Origem ruim', null, null, null,
  null, null, null, null, null, null, %L, '[{"kind": "indicador", "code": "999"}]')$$, :'gid_a', :'plano',
  jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))), '{"key": "indicador_nao_existe_no_catalogo"%', 'indicador precisa existir');
select throws_like(format($$select public.task_save(%L, null, %L, 'evento', 'mensal', 'Sem evento', null, null, null,
  null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'plano', jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))),
  'escolha_o_evento_que_a_acao_acompanha', 'ação do evento pede evento');
select is((select jsonb_array_length(origins) from public.task_rows where id = :'prep'), 2, 'origens na visão');
select is((select responsibles->0->>'label' from public.task_rows where id = :'prep'), left('Tropa Ações', 16), 'responsável pela sigla');
-- campos a definir (043): os do evento passam para a ação dele; vazio = definido
select public.task_pending_set('evento', :'agg', '{local,data,data}') \gset
select is((select event_pending_fields from public.task_rows where id = :'prep'), '{data,local}'::text[], 'a ação herda os campos do evento');
select public.task_pending_set('acao', :'pastel', '{}') \gset
select is((select pending_fields from public.tasks where id = :'pastel'), '{}'::text[], 'vazio = definido');
select throws_like(format($$select public.task_pending_set('acao', %L, '{local}')$$, :'pastel'), 'campo_a_definir_invalido', 'ação não tem local');
-- datas alternativas (044): repetidas e iguais à do evento são ignoradas; havendo alguma, a data fica a definir
select public.task_pending_set('evento', :'agg', '{local}') \gset
select public.task_event_alternatives_set(:'agg', jsonb_build_array(
  jsonb_build_object('starts_on', '2099-04-24'), jsonb_build_object('starts_on', '2099-04-24', 'ends_on', '2099-04-24'),
  jsonb_build_object('starts_on', (select starts_on from public.task_events where id = :'agg'),
    'ends_on', (select ends_on from public.task_events where id = :'agg')))) \gset
select is((select jsonb_array_length(event_alternatives) from public.task_rows where id = :'prep'), 1, 'uma alternativa na visão da ação');
select is((select pending_fields from public.task_events where id = :'agg'), '{data,local}'::text[], 'com alternativa, a data fica a definir');
select throws_like(format($$select public.task_event_alternatives_set(%L, '[{"starts_on": "2099-04-24", "ends_on": "2099-04-20"}]')$$, :'agg'),
  'o_fim_da_data_alternativa_deve_ser_depois_do_inicio', 'fim antes do início, recusa');
select public.task_event_alternatives_set(:'agg', '[]') \gset
select is((select count(*)::int from public.task_event_alternatives where event_id = :'agg'), 0, 'lista vazia apaga as alternativas');
select ok(exists(select 1 from public.audit_events where entity_id = :'agg' and details->'after' ? 'alternatives'), 'alternativas auditadas');
-- partes EAD / Presencial (045): substituem a lista, em ordem de início; não convivem com datas alternativas
select public.task_event_parts_set(:'agg', '[{"mode": "presencial", "starts_on": "2099-04-10", "ends_on": "2099-04-11", "location": "Sede"},
  {"mode": "ead", "starts_on": "2099-02-24", "ends_on": "2099-04-03"}]') \gset
select is((select parts->0->>'mode' from public.task_event_rows where id = :'agg'), 'ead', 'partes em ordem de início na visão');
select is((select jsonb_array_length(event_parts) from public.task_rows where id = :'prep'), 2, 'a ação vê as partes do evento');
select throws_like(format($$select public.task_event_parts_set(%L, '[{"mode": "hibrido", "starts_on": "2099-01-01"}]')$$, :'agg'),
  'modalidade_da_parte_invalida', 'modalidade desconhecida, recusa');
select throws_like(format($$select public.task_event_alternatives_set(%L, '[{"starts_on": "2099-05-01"}]')$$, :'agg'),
  'evento_com_partes_nao_tem_datas_alternativas', 'alternativas com partes, recusa');
select ok(exists(select 1 from public.audit_events where entity_id = :'agg' and details->'after' ? 'parts'), 'partes auditadas');
select throws_like(format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Sem dono', null, null, null, null,
  null, null, null, null, null, '[]', '[]')$$, :'gid_a', :'plano'), 'escolha_pelo_menos_um_responsavel_ou_marque_o_responsavel', 'sem responsável, recusa');
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Sem dono ainda', null, null, null, null, null, null,
  null, null, null, '[]', '[]', p_pending_fields => '{responsavel}') as sem_dono \gset
select is((select months from public.tasks where id = :'sem_dono'), '{1,2,3,4,5,6,7,8,9,10,11,12}'::smallint[],
  'sem data fixa uma vez sem meses: todos');
select is((select pending_fields from public.tasks where id = :'sem_dono'), '{responsavel}'::text[], 'responsável a definir libera salvar sem responsável');
select public.task_save(:'gid_a', :'sem_dono', :'plano', 'sem_data', 'unica', 'Sem dono ainda', null, null, null, null, null, null,
  null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'area_dme')), '[]') \gset
select is((select pending_fields from public.tasks where id = :'sem_dono'), '{responsavel}'::text[], 'sem p_pending_fields, mantém');

-- ================================================================ chefe (Colaborador, escotista da Tropa)
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select ok(:'area_tropa'::uuid = any(public.tasks_my_areas(:'gid_a')), 'escotista está na área da seção');
select ok((select mine from public.task_rows where id = :'prep'), 'a preparação é dele');
select ok(not (select mine from public.task_rows where id = :'pastel'), 'a da DME não é');
select lives_ok(format($$select public.task_check_set(%L, '2027-02-14', null, 'ok', null, 'Local visitado')$$, :'prep'),
  'marca o mês da sua ação');
select is((select period from public.task_checks where task_id = :'prep'), '2027-02-01'::date, 'período = mês');
select lives_ok(format($$select public.task_check_set(%L, '2027-02-20', null, 'nao', null, null)$$, :'prep'),
  'remarca o mesmo mês');
select is((select count(*)::int from public.task_checks where task_id = :'prep'), 1, 'uma marca por mês');
select throws_like(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'pastel'),
  'so_quem_responde_pela_acao_ou_um_editor_das_acoes_marca_o', 'não marca ação de outra área');
select throws_like(format($$select public.task_check_set(%L, '2027-06-01', null, 'ok', null, null)$$, :'cont'),
  'a_acao_nao_e_acompanhada_nesse_mes', 'contínua só nos meses marcados');
select throws_like(format($$select public.task_save(%L, %L, %L, 'sem_data', 'unica', 'Mudada', null, null, null, null, null,
  null, null, null, null, %L, '[]')$$, :'gid_a', :'pastel', :'plano', jsonb_build_array(jsonb_build_object('area_id', :'area_dme'))),
  'so_quem_responde_pela_acao_quem_a_criou_ou_um_editor_das', 'não edita ação alheia');
select throws_like(format($$select public.task_pending_set('acao', %L, '{responsavel}')$$, :'pastel'), 'so_quem_responde_pela_acao_quem_a_criou_ou_um_editor_das',
  'não marca a definir em ação alheia');
select ok((select count(*) from public.tasks_adults(:'gid_a')) >= 2, 'lê os adultos pelas Ações');
select is((select count(*)::int from public.associates), 0, 'sem Associados, não lê associates');

select id as quadra from public.task_spaces where group_id = :'gid_a' and name = 'Quadra' \gset
select public.task_booking_save(:'gid_a', null, :'quadra', '2027-05-08', '14:30', '15:45', null, :'tropa', null, null) as reserva \gset
select id as salao from public.task_spaces where group_id = :'gid_a' and name = 'Salão' \gset
select public.task_booking_save(:'gid_a', null, :'salao', '2027-05-08', '14:30', '15:45', null, :'tropa', null, null) as pedido \gset
select is((select status from public.task_space_bookings where id = :'reserva'), 'confirmado', 'a reserva vale na hora');
select is((select status from public.task_space_bookings where id = :'pedido'), 'pedido', 'espaço "pedir" fica como pedido');
select throws_like(format($$select public.task_booking_save(%L, null, %L, '2027-05-08', '15:00', '16:00', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'tropa'), '{"key": "o_espaco_ja_esta_reservado_nesse_horario"%', 'sem sobreposição');
select lives_ok(format($$select public.task_booking_save(%L, null, %L, '2027-05-08', '15:45', '16:30', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'tropa'), 'horário encostado vale');
select throws_like(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'pedido'), 'so_editores_das_acoes_podem_fazer_esta_alteracao', 'Colaborador não confirma');

-- ================================================================ consulta (Ações: Consulta pela migration? não: inserido sem papel)
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is((select count(*)::int from public.tasks), 0, 'sem acesso não lê ações');
select is((select count(*)::int from public.tasks_adults(:'gid_a')), 0, 'nem os adultos');

-- ================================================================ outro grupo
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.task_rows where group_id = :'gid_a'), 0, 'outro grupo não vê as ações');
select throws_like(format($$select public.task_check_set(%L, '2027-03-01', null, 'ok', null, null)$$, :'cont'),
  'acao_nao_encontrada_ou_sem_permissao', 'outro grupo não marca');

-- ================================================================ admin
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select lives_ok(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'pedido'), 'Editor confirma');
select ok(exists(select 1 from public.audit_events where entity_id = :'prep' and action = 'task.checked'), 'marca auditada');
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Reservar ônibus', null, :'agg', null,
  null, null, '{3,4}', null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'area_dme')), '[]') as onibus \gset
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Publicar programação', null, :'agg', null,
  null, null, null, null, null, null, jsonb_build_array(jsonb_build_object('area_id', :'area_dme')), '[]') as divulgar \gset
select throws_like(format($$select public.task_event_delete(%L, array[%L]::uuid[])$$, :'agg', :'cont'),
  'uma_acao_selecionada_nao_esta_mais_vinculada_ao_evento', 'recusa excluir ação de fora do evento');
select lives_ok(format($$select public.task_event_delete(%L, array[%L]::uuid[])$$, :'agg', :'divulgar'),
  'apaga o evento e desvincula as ações não selecionadas');
select ok(not exists(select 1 from public.tasks where id = :'divulgar'), 'exclui somente a ação escolhida');
select ok(exists(select 1 from public.tasks where id = :'onibus' and event_id is null and months = '{3,4}'),
  'a ação vinculada fica com os meses marcados');
select ok(exists(select 1 from public.tasks where id = :'prep' and event_id is null and due_on is not null and cadence = 'mensal'),
  'a preparação fica com sua data e o acompanhamento mensal');
select ok(exists(select 1 from public.audit_events where entity_id = :'prep' and action = 'task.updated'
  and details->>'reason' = 'evento excluído'), 'desvinculação da ação auditada');
select is((select count(*)::int from public.task_checks where task_id = :'prep'), 1, 'preserva a marca da preparação');
select is((select count(*)::int from public.task_events where id = :'agg'), 0, 'só o evento foi excluído');

select tests.logout();
select lives_ok(format($$delete from public.task_plans where id = %L$$, :'plano'), 'apagar o plano leva eventos e ações em cascata');

select * from finish();
rollback;
