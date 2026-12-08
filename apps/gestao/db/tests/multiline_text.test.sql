-- pgTAP: textos multilinha mantêm as quebras; CRLF e CR viram LF e os campos de linha única seguem normalizados.
begin;
select plan(12);
\ir _fixture.psql

select is(app_private.clean_multiline_text(E'  primeira\r\nsegunda\rterceira  '),
  E'primeira\nsegunda\nterceira', 'normaliza quebras sem achatar as linhas');
select is(app_private.clean_multiline_text(E' \t\r\n '), null::text, 'texto só com espaços e quebras vira vazio');
select is(public.import_text(jsonb_build_object('notes', E'linha 1\r\nlinha 2'), 'notes'),
  E'linha 1\nlinha 2', 'importação também preserva notas multilinha');
select is(public.import_text(jsonb_build_object('title', E'linha 1\nlinha 2'), 'title'),
  'linha 1 linha 2', 'importação continua achatando campos de linha única');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2098, null, '2097-11-01', 'em_execucao', E'plano 1\nplano 2') as plan_id \gset
select is((select notes from public.task_plans where id = :'plan_id'),
  E'plano 1\nplano 2', 'observação do plano preserva linhas');
select id as organizer_id from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_event_save(:'gid_a', null, :'plan_id', :'organizer_id', 'Evento multilinha', null, '2098-01-10',
  null, null, null, null, false, null, null, false, E'evento 1\nevento 2', '{}') as event_id \gset
select is((select notes from public.task_events where id = :'event_id'),
  E'evento 1\nevento 2', 'observação do evento preserva linhas');
select public.task_save(:'gid_a', null, :'plan_id', 'sem_data', 'unica', 'Ação multilinha', null, null, null,
  null, null, null, null, null, E'ação 1\nação 2', '[]', '[]', p_pending_fields => array['responsavel']) as task_id \gset
select is((select notes from public.tasks where id = :'task_id'),
  E'ação 1\nação 2', 'observação da ação preserva linhas');

select public.inventory_save_location(:'gid_a', null, null, 'Depósito multilinha', E'local 1\nlocal 2') as location_id \gset
select is((select description from public.inventory_locations where id = :'location_id'),
  E'local 1\nlocal 2', 'descrição da divisão preserva linhas');
select public.inventory_save_material(:'gid_a', null, null, 'Material multilinha', 'lot', false, null,
  E'material 1\nmaterial 2') as material_id \gset
select is((select description from public.inventory_materials where id = :'material_id'),
  E'material 1\nmaterial 2', 'descrição do material preserva linhas');
select public.inventory_add_lot(:'material_id', :'location_id', 1, 'bom', null, null, null, null, null, null,
  E'lote 1\nlote 2') as lot_id \gset
select is((select notes from public.inventory_lots where id = :'lot_id'),
  E'lote 1\nlote 2', 'observação do lote preserva linhas');
select is((select notes from public.inventory_movements where lot_id = :'lot_id' and kind = 'entrada'),
  E'lote 1\nlote 2', 'histórico do lote preserva linhas');
select public.inventory_record_count(:'material_id', :'location_id', 2098, 1, E'contagem 1\ncontagem 2') \gset
select is((select notes from public.inventory_counts where material_id = :'material_id' and year = 2098),
  E'contagem 1\ncontagem 2', 'observação da contagem preserva linhas');

select * from finish();
rollback;
