-- pgTAP: importação das Ações por CSV (034): eventos e ações entram pelas funções auditadas; reenviar sem `id` não
-- duplica (casa pelo código da planilha, senão pela chave natural); vínculos de responsáveis guardados no mesmo lote;
-- responsável seção de serviço e a definir (053); área nova criada na conciliação (054); só o Editor das Ações importa. Rode com `npm run test:db`.
begin;
select plan(25);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', 'em_execucao', null) as plano \gset
select id as dme from public.task_areas where group_id = :'gid_a' and short = 'DME' \gset

select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-eventos', 'rows', jsonb_build_array(jsonb_build_object(
    'line', 2, 'year', 2027, 'organizer', 'Distrito', 'title', 'Encontro Distrital', 'short', 'ED',
    'starts_on', '2027-04-10', 'section_ids', '[]'::jsonb, 'attendance', true))),
  jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(jsonb_build_object(
    'line', 2, 'year', 2027, 'kind', 'evento', 'cadence', 'mensal', 'title', 'Inscrições no Encontro',
    'event_title', 'Encontro Distrital', 'event_starts_on', '2027-04-10', 'starts_on', '2027-01-01',
    'months', '[]'::jsonb, 'section_ids', '[]'::jsonb, 'responsibles', jsonb_build_array(jsonb_build_object('area_id', :'dme')),
    'origins', '[{"kind":"calendario"}]'::jsonb))))), 'importa evento e ação no mesmo envio');
select is((select count(*)::int from public.task_organizers where group_id = :'gid_a' and name = 'Distrito'), 1, 'órgão já existia (seed)');
select is((select count(*)::int from public.task_events where group_id = :'gid_a' and title = 'Encontro Distrital'), 1, 'evento criado');
select is((select e.title from public.tasks t join public.task_events e on e.id = t.event_id where t.title = 'Inscrições no Encontro'),
  'Encontro Distrital', 'ação ligada ao evento do mesmo envio');

-- reenviar a ação (sem id) com outra data em texto: atualiza a mesma
select public.import_batch(:'gid_a', jsonb_build_array(jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(jsonb_build_object(
  'line', 2, 'year', 2027, 'kind', 'evento', 'cadence', 'mensal', 'title', 'Inscrições no Encontro',
  'event_id', (select id from public.task_events where title = 'Encontro Distrital'), 'starts_on', '2027-01-01',
  'date_text', 'Até 20.3', 'months', '[]'::jsonb, 'section_ids', '[]'::jsonb,
  'responsibles', jsonb_build_array(jsonb_build_object('area_id', :'dme')), 'origins', '[]'::jsonb))))) \gset
select is((select count(*)::int from public.tasks where title = 'Inscrições no Encontro'), 1, 'reenviar não duplica');
select is((select date_text from public.tasks where title = 'Inscrições no Encontro'), 'Até 20.3', 'atualiza a ação');

select throws_like(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-eventos', 'rows', jsonb_build_array(jsonb_build_object(
    'line', 3, 'year', 2027, 'organizer', 'GEAS', 'title', 'X', 'section_ids', '[]'::jsonb))))),
  '{"key": "acoes_eventos_csv_linha"%informe_a_data_do_evento%', 'erro aponta arquivo e linha');

-- 055: ano sem plano cria o plano (rascunho, desde novembro do ano anterior) e o evento entra nele
select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-eventos', 'rows', jsonb_build_array(jsonb_build_object(
    'line', 3, 'year', 2031, 'organizer', 'GEAS', 'title', 'Acampamento de Grupo', 'starts_on', '2031-01-01', 'section_ids', '[]'::jsonb))))),
  'importa em ano sem plano');
select is((select status || ' ' || starts_on from public.task_plans where group_id = :'gid_a' and year = 2031),
  'rascunho 2030-11-01', 'plano criado em rascunho');
select is((select count(*)::int from public.task_events e join public.task_plans p on p.id = e.plan_id
  where p.group_id = :'gid_a' and p.year = 2031), 1, 'evento no plano novo');

select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-eventos', 'rows', jsonb_build_array(jsonb_build_object(
    'line', 4, 'year', 2027, 'organizer', 'Fórum Importado', 'title', 'Fórum', 'starts_on', '2027-06-05',
    'section_ids', '[]'::jsonb))))), 'importa evento de órgão novo');
select ok((select external and not commemorative from public.task_organizers where group_id = :'gid_a' and name = 'Fórum Importado'),
  'órgão novo criado, de fora');

-- 053: código da planilha, seção de serviço, a definir e vínculos guardados no mesmo lote
select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-responsaveis', 'rows', jsonb_build_array(jsonb_build_object(
    'source_key', 'dme e chefia de servico', 'source', 'DME e chefia de serviço',
    'refs', jsonb_build_array(jsonb_build_object('area_id', :'dme'), jsonb_build_object('service', true)),
    'pending', false))),
  jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(
    jsonb_build_object('line', 5, 'year', 2027, 'kind', 'continua', 'cadence', 'continua', 'title', 'Quebra-gelo',
      'months', '[2,3]'::jsonb, 'section_ids', '[]'::jsonb, 'import_code', 'quebra', 'responsible_pending', false,
      'date_text', repeat('x', 100),
      'responsibles', jsonb_build_array(jsonb_build_object('area_id', :'dme'), jsonb_build_object('service', true)),
      'origins', '[]'::jsonb),
    jsonb_build_object('line', 6, 'year', 2027, 'kind', 'continua', 'cadence', 'continua', 'title', 'Almoço de adultos',
      'months', '[1]'::jsonb, 'section_ids', '[]'::jsonb, 'import_code', 'almad', 'responsible_pending', true,
      'responsibles', '[]'::jsonb, 'origins', '[]'::jsonb))))), 'importa código, seção de serviço, a definir e vínculo');
select is((select responsibles->1->>'label' from public.task_rows where title = 'Quebra-gelo'), 'Seção de serviço',
  'responsável seção de serviço');
select is((select pending_fields from public.tasks where import_code = 'almad'), array['responsavel'],
  'responsável a definir, sem responsáveis');
select is((select jsonb_array_length(refs) from public.task_responsible_aliases where group_id = :'gid_a'
  and source_key = 'dme e chefia de servico'), 2, 'vínculo guardado');

-- reenviar pelo código com o título mudado: a mesma ação
select public.import_batch(:'gid_a', jsonb_build_array(jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(
  jsonb_build_object('line', 5, 'year', 2027, 'kind', 'continua', 'cadence', 'continua', 'title', 'Quebra-gelo de Grupo',
    'months', '[2,3]'::jsonb, 'section_ids', '[]'::jsonb, 'import_code', 'QUEBRA', 'responsible_pending', false,
    'responsibles', jsonb_build_array(jsonb_build_object('service', true)), 'origins', '[]'::jsonb))))) \gset
select is((select count(*)::int from public.tasks where import_code ilike 'quebra'), 1, 'código acha a mesma ação');
select is((select title from public.tasks where import_code ilike 'quebra'), 'Quebra-gelo de Grupo', 'título atualizado');

reset role;
select throws_ok(format($$insert into public.task_responsibles(task_id, group_id, area_id, service)
  select id, group_id, %L, true from public.tasks where import_code ilike 'quebra'$$, :'dme'),
  '23514', null, 'responsável é área, adulto ou seção de serviço, um só');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-responsaveis', 'rows', jsonb_build_array(jsonb_build_object(
    'source_key', 'x', 'source', 'X', 'refs', '[{"area_id":"00000000-0000-0000-0000-000000000000"}]'::jsonb,
    'pending', false))))), '{"key": "acoes_responsaveis_area_nao_encontrada_em"%', 'vínculo com área de fora é recusado');
select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-eventos', 'rows', jsonb_build_array(jsonb_build_object(
    'line', 7, 'year', 2027, 'organizer', 'GEAS', 'title', 'Almoço', 'starts_on', '2027-12-11', 'import_code', 'd12CP',
    'section_ids', '[]'::jsonb))))), 'evento com código');

-- 054: sigla sem área vira área nova (uma só, mesmo citada no vínculo e em duas ações)
select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-responsaveis', 'rows', jsonb_build_array(jsonb_build_object(
    'source_key', 'dri', 'source', 'DRI', 'refs', '[{"new_area":"DRI"}]'::jsonb, 'pending', false))),
  jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(
    jsonb_build_object('line', 8, 'year', 2027, 'kind', 'continua', 'cadence', 'continua', 'title', 'Parcerias',
      'months', '[4]'::jsonb, 'section_ids', '[]'::jsonb, 'import_code', 'dri1',
      'responsibles', jsonb_build_array(jsonb_build_object('area_id', :'dme'), jsonb_build_object('new_area', 'DRI')),
      'origins', '[]'::jsonb),
    jsonb_build_object('line', 9, 'year', 2027, 'kind', 'continua', 'cadence', 'continua', 'title', 'Relações',
      'months', '[5]'::jsonb, 'section_ids', '[]'::jsonb, 'import_code', 'dri2',
      'responsibles', '[{"new_area":"dri"}]'::jsonb, 'origins', '[]'::jsonb))))), 'importa com área nova');
select is((select count(*)::int from public.task_areas where group_id = :'gid_a' and lower(short) = 'dri'), 1,
  'área nova criada uma vez, sem membros');
select is((select count(distinct r.area_id)::int from public.task_responsibles r join public.tasks t on t.id = r.task_id
  join public.task_areas a on a.id = r.area_id where t.import_code in ('dri1', 'dri2') and a.short = 'DRI'), 1,
  'ações e vínculo apontam para a área nova');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(jsonb_build_object('line', 2, 'year', 2027))))),
  'so_editores_das_acoes_importam_acoes', 'sem papel nas Ações, não importa');

select * from finish();
rollback;
