-- pgTAP: cor da ação do mês no Calendário (task_color_set, coluna color na task_rows). Vazia = a do primeiro
-- responsável. Rode com `npm run test:db`.
begin;
select plan(9);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2099, null, '2098-11-01', 'em_execucao', null) as plano \gset
select format('{"line":2,"id":null,"year":2099,"kind":"mes","cadence":"unica","title":"Ação colorida","due_on":"2099-03-31",
  "due_kind":"mes","months":[],"section_ids":[],"unit":"grupo","stages":[],"people":[],"responsibles":[],
  "responsible_pending":true,"origins":[]}') as linha \gset
select lives_ok(format($$select public.import_batch(%L, jsonb_build_array(jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(%L::jsonb))))$$, :'gid_a', :'linha'), 'cria a ação');
select id as acao from public.tasks where group_id = :'gid_a' and title = 'Ação colorida' \gset

select is((select color from public.task_rows where id = :'acao'), null, 'sem cor escolhida: a do responsável');
select lives_ok(format($$select public.task_color_set(%L, 'areia')$$, :'acao'), 'Editor escolhe a cor');
select public.import_batch(:'gid_a', jsonb_build_array(jsonb_build_object('kind', 'acoes', 'rows', jsonb_build_array(:'linha'::jsonb)))) \g /dev/null
select is((select color from public.task_rows where id = :'acao'), 'areia', 'salvar ou reimportar sem a coluna mantém a cor');
select public.import_batch(:'gid_a', jsonb_build_array(jsonb_build_object('kind', 'acoes', 'rows',
  jsonb_build_array(:'linha'::jsonb || '{"color":"verde"}')))) \g /dev/null
select is((select color from public.task_rows where id = :'acao'), 'verde', 'o CSV com a coluna muda a cor');
select throws_like(format($$select public.task_color_set(%L, 'azul_claro')$$, :'acao'), 'cor_de_evento_invalida', 'só cores da paleta');
select public.task_color_set(:'acao', '') \g /dev/null
select is((select color from public.task_rows where id = :'acao'), null, 'vazio volta à do responsável');
select is((select count(*)::int from public.audit_events where action = 'task.updated' and entity_id = :'acao'
  and details->'before' ? 'color' and details->'after' ? 'color' and not details->'after' ? 'title'), 3, 'cada mudança de cor é auditada');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_ok(format($$select public.task_color_set(%L, 'verde')$$, :'acao'), null, 'consulta não muda a cor');

select * from finish();
rollback;
