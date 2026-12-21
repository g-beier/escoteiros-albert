-- pgTAP: exportar tudo → importar nas Ações (plano, seção de serviço e supersábado, órgãos, áreas, espaços, eventos com partes, datas
-- alternativas, "a definir" e resultado, ids preservados, marcas do acompanhamento, presença e reservas).
-- `npm run test:db`.
begin;
select plan(24);
\ir _fixture.psql

insert into public.associates(group_id, name, branch) values (:'gid_a', 'Adulto Exportado', 'adulto') returning id as adult \gset
insert into public.sections(group_id, branch, name) values (:'gid_a', 'lobinho', 'Alcateia Exportada') returning id as section_a \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset

select lives_ok(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a', format($j$[
  {"kind":"acoes-plano","rows":[
    {"line":2,"year":2025,"title":"Programa 2025","startsOn":"2024-11-01","status":"em_execucao","month":"2024-11-01","serviceId":"%1$s","notes":"Começo"},
    {"line":3,"year":2025,"month":"2025-03-01","superSaturday":"2025-03-08","notes":"Março"}
  ]},
  {"kind":"acoes-orgaos","rows":[{"line":2,"id":null,"name":"Órgão Exportado","short":"OE","external":true,"commemorative":false}]},
  {"kind":"acoes-areas","rows":[
    {"line":5,"id":null,"short":"AEX","name":"Área Exportada","color":"azul","members":["%2$s"],"directorates":[],"alerts":["acoes"]}
  ]},
  {"kind":"acoes-espacos","rows":[{"line":2,"id":null,"name":"Sede Exportada","needsRequest":true}]},
  {"kind":"acoes-eventos","rows":[
    {"line":2,"id":null,"presetId":"00000000-0000-4000-8000-00000000e001","year":2025,"organizer":"Órgão Exportado","title":"Curso Exportado",
     "short":null,"starts_on":"2025-03-01","ends_on":"2025-04-12","section_ids":[],"attendance":true,"import_code":"x01",
     "parts":[{"mode":"ead","starts_on":"2025-03-01","ends_on":"2025-03-31","location":null},
              {"mode":"presencial","starts_on":"2025-04-11","ends_on":"2025-04-12","location":"Sede"}],
     "pending_fields":["local"],"outcome":"realizado"},
    {"line":3,"id":null,"presetId":"00000000-0000-4000-8000-00000000e002","year":2025,"organizer":"GEAS","title":"Acampamento Exportado",
     "starts_on":"2025-05-10","ends_on":null,"section_ids":["n:%3$s"],"import_code":"x02",
     "alternatives":[{"starts_on":"2025-05-17","ends_on":null}]}
  ]},
  {"kind":"acoes","rows":[
    {"line":2,"id":null,"presetId":"00000000-0000-4000-8000-00000000a001","year":2025,"kind":"mes","cadence":"unica","title":"Ação Exportada",
     "starts_on":"2025-03-01","due_on":"2025-03-31","due_kind":"mes","months":[],"section_ids":[],"unit":"grupo","stages":[],"people":[],
     "responsibles":[{"new_area":"AEX"}],"responsible_pending":false,"date_pending":true,"import_code":"x03","origins":[]}
  ]},
  {"kind":"acoes-acompanhamento","rows":[
    {"line":2,"taskId":"00000000-0000-4000-8000-00000000a001","value":"ok","doneOn":"2025-03-20","note":"Feita"}
  ]},
  {"kind":"acoes-presenca","rows":[
    {"line":2,"year":2025,"code":"x01","personId":"%2$s","person":"Adulto Exportado","answer":"sim","answerCode":"ABC"}
  ]},
  {"kind":"acoes-reservas","rows":[
    {"line":2,"id":null,"space":"Sede Exportada","date":"2025-05-10","startsAt":"08:00","endsAt":"12:00",
     "eventId":"00000000-0000-4000-8000-00000000e002","sectionId":null,"area":"AEX","status":"confirmado","notes":"Chave"}
  ]}
]$j$, :'section_a', :'adult', (select name from public.sections where id = :'section_a'))), 'importa as Ações inteiras num envio');

select id as plan from public.task_plans where group_id = :'gid_a' and year = 2025 \gset
-- plano
select is((select title || '|' || starts_on || '|' || status from public.task_plans where id = :'plan'),
  'Programa 2025|2024-11-01|em_execucao', 'plano criado com título, início e situação');
select is((select service_section_id from public.task_plan_months where plan_id = :'plan' and month = '2024-11-01'),
  :'section_a'::uuid, 'seção de serviço do mês');
select is((select notes from public.task_plan_months where plan_id = :'plan' and month = '2025-03-01'), 'Março', 'observação do mês');
select is((select super_saturday from public.task_plan_months where plan_id = :'plan' and month = '2025-03-01'),
  '2025-03-08'::date, 'supersábado do mês');
select throws_like(format($$select public.task_plan_months_save(%L, '[{"month":"2025-03-01","super_saturday":"2025-03-09"}]')$$, :'plan'),
  'o_supersabado_deve_ser_um_sabado_do_mes', 'supersábado só num sábado do próprio mês');
-- órgão, área, espaço
select is((select concat_ws('|', short, external, commemorative) from public.task_organizers where group_id = :'gid_a' and name = 'Órgão Exportado'),
  'OE|t|f', 'órgão criado');
select is((select concat_ws('|', name, color, position) from public.task_areas where group_id = :'gid_a' and short = 'AEX'),
  'Área Exportada|azul|3', 'área criada na posição da linha');
select is((select count(*)::int from public.task_area_members m join public.task_areas a on a.id = m.area_id
  where a.short = 'AEX' and a.group_id = :'gid_a' and m.associate_id = :'adult'), 1, 'membro da área');
select is((select needs_request from public.task_spaces where group_id = :'gid_a' and name = 'Sede Exportada'), true, 'espaço criado');
-- eventos
select is((select title from public.task_events where id = '00000000-0000-4000-8000-00000000e001'), 'Curso Exportado', 'evento com o id do arquivo');
select is((select count(*)::int from public.task_event_parts where event_id = '00000000-0000-4000-8000-00000000e001'), 2, 'partes do evento');
select is((select ends_on from public.task_events where id = '00000000-0000-4000-8000-00000000e001'), '2025-04-12'::date, 'datas do evento = das partes');
select is((select pending_fields from public.task_events where id = '00000000-0000-4000-8000-00000000e001'), array['local'], 'a definir do evento');
select is((select outcome from public.task_events where id = '00000000-0000-4000-8000-00000000e001'), 'realizado', 'resultado do evento');
select is((select count(*)::int from public.task_event_alternatives where event_id = '00000000-0000-4000-8000-00000000e002'), 1, 'data alternativa');
select is((select array_agg(section_id) from public.task_event_sections where event_id = '00000000-0000-4000-8000-00000000e002'),
  array[:'section_a'::uuid], 'seção pelo nome (n:)');
-- ação
select is((select title from public.tasks where id = '00000000-0000-4000-8000-00000000a001'), 'Ação Exportada', 'ação com o id do arquivo');
select is((select pending_fields from public.tasks where id = '00000000-0000-4000-8000-00000000a001'), array['data'], 'data a definir');
select is((select a.short from public.task_responsibles r join public.task_areas a on a.id = r.area_id
  where r.task_id = '00000000-0000-4000-8000-00000000a001'), 'AEX', 'responsável = área criada no envio');
-- marca, presença, reserva
select is((select concat_ws('|', value, done_on, note) from public.task_checks where task_id = '00000000-0000-4000-8000-00000000a001'),
  'ok|2025-03-20|Feita', 'marca do acompanhamento');
select is((select concat_ws('|', answer, code) from public.task_attendance where event_id = '00000000-0000-4000-8000-00000000e001' and associate_id = :'adult'),
  'sim|ABC', 'presença');
select is((select concat_ws('|', b.status, b.starts_at, b.notes) from public.task_space_bookings b join public.task_spaces s on s.id = b.space_id
  where s.name = 'Sede Exportada'), 'confirmado|08:00:00|Chave', 'reserva confirmada');

select throws_like(format($$select public.import_batch(%L, %L::jsonb)$$, :'gid_a',
  '[{"kind":"acoes-acompanhamento","rows":[{"line":7,"year":2025,"code":"nada","value":"ok"}]}]'),
  '{"key": "acoes_acompanhamento_csv_linha", "args": ["7", "acao_nao_encontrada"]}', 'erro aponta arquivo e linha');

select * from finish();
rollback;
