-- pgTAP: excluir seção transferindo os vínculos (049, `section_delete`). Destino do mesmo ramo e ativo; associados,
-- equipes (unidas pelo nome), funções, passagens, ações, eventos, marcas (em conflito fica a do destino), mês de
-- serviço e a área das Ações vão para o destino. Rode com `npm run test:db`.
begin;
select plan(30);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Velha') as velha \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Nova') as nova \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Outra') as tropa \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Vazia') as vazia \gset
select public.create_patrol(:'velha', 'Matilha Cinza') as cinza_velha \gset
select public.create_patrol(:'velha', 'Matilha Branca') as branca \gset
select public.create_patrol(:'nova', 'Matilha Cinza') as cinza_nova \gset

-- Vínculos de cadastro (como postgres: o teste é da transferência, não do cadastro).
select tests.logout() \gset
insert into public.associates(group_id, name, branch, section_id, patrol_id)
values (:'gid_a', 'Lobinho Cinza', 'lobinho', :'velha', :'cinza_velha') returning id as lobo1 \gset
insert into public.associates(group_id, name, branch, section_id, patrol_id)
values (:'gid_a', 'Lobinho Branco', 'lobinho', :'velha', :'branca') returning id as lobo2 \gset
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Chefe Velha', 'adulto') returning id as chefe \gset
insert into public.associate_functions(group_id, associate_id, kind, section_id, started_on)
values (:'gid_a', :'chefe', 'escotista', :'velha', '2026-01-01');
-- Escotista com função nas duas alcateias: a exclusão pergunta se mantém as duas ou só a anterior (a do destino).
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Chefe Dupla', 'adulto') returning id as dupla \gset
insert into public.associate_functions(group_id, associate_id, kind, section_id, started_on)
values (:'gid_a', :'dupla', 'escotista', :'velha', '2025-03-01') returning id as dupla_velha \gset
insert into public.associate_functions(group_id, associate_id, kind, section_id, started_on)
values (:'gid_a', :'dupla', 'escotista', :'nova', '2024-02-01') returning id as dupla_nova \gset
insert into public.associate_moves(group_id, associate_id, move_date, from_branch, to_branch, to_section_id, to_patrol_id)
values (:'gid_a', :'lobo1', '2026-02-01', 'lobinho', 'lobinho', :'velha', :'cinza_velha');

-- Ações: uma ação acompanhada nas duas alcateias, com marcas na mesma etapa nas duas (conflito) e numa etapa só na
-- velha; responsável = área da Alcateia Velha.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', 'em_execucao', null) as plano \gset
select id as area_velha from public.task_areas where section_id = :'velha' \gset
select id as area_nova from public.task_areas where section_id = :'nova' \gset
\set resp '''[{"area_id": "' :area_velha '"}]'''
\set etapas '[{"label": "1º semestre", "starts_on": "2027-01-01", "ends_on": "2027-07-01"}, {"label": "2º semestre", "starts_on": "2027-08-01", "ends_on": "2027-12-01"}]'
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'etapas', 'Ação das alcateias', null, null, null, null,
  null, null, array[:'velha', :'nova']::uuid[], null, null, :resp::jsonb, '[]', 'secao', false,
  '{}', 'dia', :'etapas'::jsonb) as acao \gset
select id as s1 from public.task_stages where task_id = :'acao' and position = 0 \gset
select id as s2 from public.task_stages where task_id = :'acao' and position = 1 \gset
select public.task_check_set(:'acao', null, :'velha', 'nao', null, null, null, :'s1');
select public.task_check_set(:'acao', null, :'nova', 'ok', null, null, null, :'s1');
select public.task_check_set(:'acao', null, :'velha', 'ok', null, null, null, :'s2');

-- Prévia: vínculos e marcas que seriam descartadas.
select is((public.section_delete_preview(:'gid_a') -> 'links' -> :'velha' ->> 'associates')::int, 2, 'prévia conta associados');
select is((public.section_delete_preview(:'gid_a') -> 'conflicts' ->> (:'velha' || ':' || :'nova'))::int, 1,
  'prévia conta a marca em conflito');
select is(public.section_delete_preview(:'gid_a') -> 'conflicts' -> (:'velha' || ':' || :'tropa'), null,
  'prévia só oferece destino do mesmo ramo');
select is(public.section_delete_preview(:'gid_a') -> 'function_conflicts' -> (:'velha' || ':' || :'nova'), '["Chefe Dupla"]'::jsonb,
  'prévia lista quem ficaria com duas funções');
select throws_like(format($$select public.section_delete(%L, %L, 'outra')$$, :'velha', :'nova'), 'escolha_o_que_fazer_com_as_funcoes_repetidas',
  'modo das funções inválido recusado');

-- Modo "ambas" (padrão) num savepoint: as duas funções ficam no destino.
savepoint ambas;
select public.section_delete(:'velha', :'nova');
select is((select count(*)::int from public.associate_functions where associate_id = :'dupla' and section_id = :'nova'), 2,
  'ambas: as duas funções ficam');
rollback to savepoint ambas;

-- Regras do destino.
select throws_like(format($$select public.section_delete(%L)$$, :'velha'), '{"key": "a_secao_tem_vinculos_escolha_a_secao_que_vai_recebe_los"%', 'com vínculos, destino obrigatório');
select throws_like(format($$select public.section_delete(%L, %L)$$, :'velha', :'tropa'), '{"key": "o_destino_precisa_ser_do_mesmo_ramo"%', 'destino de outro ramo recusado');
select throws_like(format($$select public.section_delete(%L, %L)$$, :'velha', :'velha'), 'escolha_outra_secao_como_destino', 'destino igual à origem recusado');
select public.update_section(:'vazia', 'Alcateia Vazia', false);
select throws_like(format($$select public.section_delete(%L, %L)$$, :'velha', :'vazia'), 'a_secao_de_destino_esta_inativa_reative_a_antes', 'destino inativo recusado');

-- Sem permissão (consulta).
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.section_delete(%L, %L)$$, :'velha', :'nova'), 'secao_nao_encontrada_ou_sem_permissao', 'consulta não exclui');

-- Transferência.
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.section_delete(:'velha', :'nova', 'anterior') as result \gset
select is((:'result'::jsonb ->> 'discarded_checks')::int, 1, 'devolve as marcas descartadas');
select is((:'result'::jsonb ->> 'dropped_functions')::int, 1, 'devolve as funções descartadas');
select tests.logout() \gset
select is((select count(*)::int from public.sections where id = :'velha'), 0, 'seção apagada');
select is((select section_id from public.associates where id = :'lobo1'), :'nova'::uuid, 'associado na seção nova');
select is((select patrol_id from public.associates where id = :'lobo1'), :'cinza_nova'::uuid, 'equipe de mesmo nome: unida');
select is((select patrol_id from public.associates where id = :'lobo2'), :'branca'::uuid, 'equipe sem par: mantida');
select is((select section_id from public.patrols where id = :'branca'), :'nova'::uuid, 'equipe sem par vai para a seção nova');
select is((select count(*)::int from public.patrols where id = :'cinza_velha'), 0, 'equipe repetida some');
select is((select to_section_id from public.associate_moves where associate_id = :'lobo1'), :'nova'::uuid, 'passagem aponta a seção nova');
select is((select to_patrol_id from public.associate_moves where associate_id = :'lobo1'), :'cinza_nova'::uuid, 'passagem aponta a equipe unida');
select is((select section_id from public.associate_functions where associate_id = :'chefe'), :'nova'::uuid, 'função de escotista na seção nova');
select is((select array_agg(id) from public.associate_functions where associate_id = :'dupla'), array[:'dupla_nova'::uuid],
  'anterior: fica só a que já estava no destino');
select is((select jsonb_array_length(details -> 'dropped_functions') from public.audit_events
  where action = 'section.deleted' and entity_id = :'velha'), 1, 'função descartada fica na auditoria');
select is((select count(*)::int from public.task_sections where task_id = :'acao'), 1, 'ação ligada às duas: fica uma');
select is((select value from public.task_checks where task_id = :'acao' and stage_id = :'s1'), 'ok', 'conflito: fica a marca do destino');
select is((select section_id from public.task_checks where task_id = :'acao' and stage_id = :'s2'), :'nova'::uuid, 'marca sem conflito transferida');
select is((select array_agg(area_id) from public.task_responsibles where task_id = :'acao'), array[:'area_nova'::uuid],
  'responsável: área da seção nova');
select is((select count(*)::int from public.task_areas where id = :'area_velha'), 0, 'área da seção velha some');
select is((select (details ->> 'discarded_checks')::int from public.audit_events where action = 'section.deleted' and entity_id = :'velha'),
  1, 'auditado');

select * from finish();
rollback;
