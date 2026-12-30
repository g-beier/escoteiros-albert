-- pgTAP: exportar tudo → importar da formação, da previsão de presença e dos itens vendidos da Lojinha.
-- `npm run test:db`.
begin;
select plan(27);
\ir _fixture.psql

insert into public.associates(group_id, name, branch) values (:'gid_a', 'Adulta Formação', 'adulto') returning id as adult \gset
insert into public.associates(group_id, name, branch) values (:'gid_a', 'APF Formação', 'adulto') returning id as advisor \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2027-01-01', 'em_execucao', null) as plan_id \gset
select id as courses from public.task_organizers where group_id = :'gid_a' and name = 'Cursos' \gset
select id as geas from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_event_save(:'gid_a', null, :'plan_id', :'courses', 'Curso de Teste', null, '2027-05-08', null, null, null, null, null, null, null, '{}') as course \gset
select public.task_event_save(:'gid_a', null, :'plan_id', :'geas', 'Indaba', null, '2027-06-05', null, null, null, null, null, null, null, '{}') as event \gset
select public.task_event_save(:'gid_a', null, :'plan_id', :'geas', 'Sem data', null, '2027-07-03', null, null, null, null, null, null, null, '{}') as undated \gset
select public.task_pending_set('evento', :'undated', array['data']) \gset

-- formação
select format($j$[
  {"kind":"formacao","rows":[{"line":2,"personId":"%1$s","advisor":{"personId":"%2$s"},"notes":"Prefere EAD","lines":[
    {"line":"escotista","branch":"lobinho","completed":1,"course":2},{"line":"dirigente","branch":null,"completed":0,"course":0}]}]},
  {"kind":"formacao-necessidades","rows":[{"line":2,"personId":"%1$s","needs":[
    {"id":"00000000-0000-4000-8000-0000000fd001","line":"escotista","branch":"lobinho","level":2,"title":null,"month":"2027-05-01","done":false,"done_on":null,"events":["%3$s"],"reviewed":["%3$s"]},
    {"id":null,"line":null,"branch":null,"level":null,"title":"Socorros","month":null,"done":true,"done_on":"2026-08-14","events":[],"reviewed":[]},
    {"id":"00000000-0000-4000-8000-0000000fd003","line":null,"branch":null,"level":1,"title":null,"month":null,"done":false,"done_on":null,"events":[],"reviewed":[]}]}]},
  {"kind":"formacao-cursos","rows":[
    {"line":2,"eventId":"%3$s","price":18000,"personId":"%2$s","status":"previsto","reason":null,"funded":false},
    {"line":3,"eventId":"%3$s","personId":"%1$s","status":"nao_realizado","reason":"Doente","funded":true}]}
]$j$, :'adult', :'advisor', :'course') as payload \gset
select lives_ok(format('select public.import_batch(%L, %L::jsonb)', :'gid_a', :'payload'), 'importa a formação inteira');
select is((select advisor_id::text || '|' || notes from public.training_profiles where associate_id = :'adult'), :'advisor' || '|Prefere EAD', 'APF e observação');
select is((select string_agg(concat_ws(' ', line, branch, completed, course), ', ' order by position) from public.training_lines where associate_id = :'adult'),
  'escotista lobinho 1 2, dirigente 0 0', 'linhas na ordem do arquivo');
select is((select string_agg(right(id::text, 5) || ' ' || coalesce(title, level::text), ', ' order by position) from public.training_needs
  where associate_id = :'adult' and title is null), 'fd001 2, fd003 1', 'necessidades com os ids do arquivo');
select is((select position::text || '|' || done_on from public.training_needs where associate_id = :'adult' and title = 'Socorros'), '1|2026-08-14', 'a sem id entra no lugar dela');
select is((select reviewed from public.training_need_events where event_id = :'course'), true, 'curso conferido');
select is((select price_cents from public.training_courses where event_id = :'course'), 18000, 'valor do curso');
select is((select count(*)::int from public.training_participations where event_id = :'course' and associate_id = :'advisor' and status = 'previsto'), 1,
  'volta o previsto de quem não está mais na lista do evento');
select is((select status || '|' || reason || '|' || funded from public.training_participations where event_id = :'course' and associate_id = :'adult'),
  'nao_realizado|Doente|true', 'situação, motivo e custeio');
select throws_ok(format('select public.training_participation_set(%L, %L, %L, null, false)', :'course', :'assoc_a', 'inscrito'),
  'pessoa_fora_do_curso', 'fora da importação, a pessoa ainda precisa estar no curso');

select public.import_batch(:'gid_a', format($j$[{"kind":"formacao","rows":[{"line":2,"personId":"%s","notes":"Outra"}]}]$j$, :'adult')::jsonb) \gset
select is((select count(*)::int from public.training_lines where associate_id = :'adult'), 2, 'o que não vem no arquivo fica como está');
select is((select count(*)::int from public.training_needs where associate_id = :'adult'), 3, 'as necessidades também');
select throws_like(format($q$select public.import_batch(%L, '[{"kind":"formacao-necessidades","rows":[{"line":5,"personId":"%s","needs":[
  {"id":"00000000-0000-4000-8000-0000000fd001","level":1}]}]}]')$q$, :'gid_a', :'advisor'), '%necessidade_de_outra_pessoa%', 'id de outra pessoa é recusado');
select throws_like(format($q$select public.import_batch(%L, '[{"kind":"formacao-cursos","rows":[{"line":4,"eventId":"%s","price":100}]}]')$q$, :'gid_a', :'event'),
  '%curso_de_formacao_nao_encontrado%', 'evento comum não é curso');

-- previsão
select public.attendance_session_save(:'gid_a', null, '2027-06-05', 'INDABA') as session \gset
select lives_ok(format('select public.import_batch(%L, %L::jsonb)', :'gid_a', format($j$[{"kind":"frequencia-previsao","rows":[
  {"line":2,"date":"2027-06-05","label":"Indaba","eventId":"%1$s","personId":"%2$s","mark":"sim","note":"Chego às 15h","stale":false},
  {"line":3,"date":"2027-06-05","label":"Indaba","eventId":"%1$s","personId":"%3$s","mark":"nao","stale":true},
  {"line":4,"label":"A combinar","eventId":"%4$s"},
  {"line":5,"date":"2027-03-20","label":"","personId":"%2$s","mark":"na"}
]}]$j$, :'event', :'adult', :'advisor', :'undated')), 'importa a previsão');
select is((select event_id from public.attendance_sessions where id = :'session'), :'event'::uuid, 'liga o lançamento que já existia ao evento');
select is((select string_agg((x->>'mark') || ' ' || (x->>'stale'), ', ' order by x->>'mark')
  from jsonb_array_elements(public.attendance_forecast_export(:'gid_a')->'responses') x where x->>'sessionId' = :'session'),
  'nao true, sim false', 'respostas, com a que espera confirmação');
select is((select coalesce(day::text, 'sem data') || '|' || label from public.attendance_sessions where event_id = :'undated'), 'sem data|A COMBINAR',
  'lançamento de evento sem data, com o rótulo do arquivo');
select is((select count(*)::int from public.attendance_sessions where group_id = :'gid_a' and day = '2027-03-20'), 1, 'cria o lançamento que falta');
select is(jsonb_array_length(public.attendance_forecast_export(:'gid_a')->'responses'), 3, 'exporta as respostas');
select is(public.attendance_forecast_export(:'gid_b'), null, 'e só do próprio grupo');

-- itens vendidos
select code as sale_code from public.categories where group_id = :'gid_a' and sells_items and kind = 'receita' order by code limit 1 \gset
select lives_ok(format('select public.import_batch(%L, %L::jsonb)', :'gid_a', format($j$[
  {"kind":"inventario-lotes","rows":[{"line":2,"material":"Boné","location":"Sede › Lojinha","quantity":7,"condition":"novo","forSale":true,"salePrice":3000,"consumable":false},
    {"line":3,"material":"Camiseta","location":"Sede › Lojinha","quantity":2,"condition":"novo","variant":"G","forSale":true,"salePrice":5000,"consumable":false}]},
  {"kind":"lancamentos","rows":[{"line":2,"presetId":"00000000-0000-4000-8000-0000000ee101","date":"2026-04-15","name":"Venda","account":"Conta RLS A","payment_method":"PIX",
    "total_cents":9000,"splits":[{"category_code":"%1$s","amount_cents":8000,"description":"Venda"},{"category_id":"%2$s","amount_cents":1000,"description":"Outra"}]}]},
  {"kind":"lojinha-vendas","rows":[
    {"line":2,"entryId":"00000000-0000-4000-8000-0000000ee101","split":%3$s,"material":"Boné","location":"Sede › Lojinha","condition":"novo","quantity":1,"price":3000},
    {"line":3,"entryId":"00000000-0000-4000-8000-0000000ee101","split":%3$s,"material":"Camiseta","location":"Sede › Lojinha","variant":"P","condition":"novo","quantity":1,"price":5000}]}
]$j$, :'sale_code', :'cat_a', case when public.category_code_key(:'sale_code') < public.category_code_key('1.1') then 1 else 2 end)), 'importa a venda com os itens');
select is((select quantity from public.inventory_lots l join public.inventory_materials m on m.id = l.material_id where m.group_id = :'gid_a' and m.name = 'Boné'), 7,
  'não dá baixa: o saldo do arquivo já está sem os itens');
select is((select l.quantity::text || '|' || l.for_sale from public.inventory_lots l join public.inventory_materials m on m.id = l.material_id
  where m.group_id = :'gid_a' and m.name = 'Camiseta' and l.variant = 'P'), '0|true', 'o lote esgotado volta com saldo 0');
select is((select count(*)::int from public.entry_sale_draws where entry_id = '00000000-0000-4000-8000-0000000ee101'), 2, 'baixas ligadas à venda');
select throws_like(format($q$select public.import_batch(%L, '[{"kind":"lojinha-vendas","rows":[
  {"line":2,"entryId":"00000000-0000-4000-8000-0000000ee101","split":1,"material":"Boné","location":"Sede › Lojinha","quantity":1,"price":1}]}]')$q$, :'gid_a'),
  '%lojinha_vendas_csv_linha%', 'venda que já tem itens não muda');
select throws_like(format($q$select public.import_batch(%L, '[{"kind":"inventario-lotes","rows":[]},{"kind":"inventario-familias","rows":[{"line":2,"name":"X"}]}]')$q$, :'gid_a'),
  '%o_inventario_ja_tem_registros%', 'com itens vendidos, a carga do inventário não substitui os lotes');

select * from finish();
rollback;
