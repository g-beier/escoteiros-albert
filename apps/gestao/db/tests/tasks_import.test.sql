-- pgTAP: importação das Ações por CSV (034): eventos e ações entram pelas funções auditadas; reenviar sem `id` não
-- duplica (casa pela chave natural); só o Editor das Ações importa. Rode com `npm run test:db`.
begin;
select plan(10);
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
    'line', 3, 'year', 2031, 'organizer', 'GEAS', 'title', 'X', 'starts_on', '2031-01-01', 'section_ids', '[]'::jsonb))))),
  'acoes-eventos.csv, linha 3: não há Programa de Grupo de 2031%', 'erro aponta arquivo e linha');

select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes-eventos', 'rows', jsonb_build_array(jsonb_build_object(
    'line', 4, 'year', 2027, 'organizer', 'Fórum Importado', 'title', 'Fórum', 'starts_on', '2027-06-05',
    'section_ids', '[]'::jsonb))))), 'importa evento de órgão novo');
select ok((select external and not commemorative from public.task_organizers where group_id = :'gid_a' and name = 'Fórum Importado'),
  'órgão novo criado, de fora');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', jsonb_build_array(
  jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(jsonb_build_object('line', 2, 'year', 2027))))),
  'Só Editores das Ações importam%', 'sem papel nas Ações, não importa');

select * from finish();
rollback;
