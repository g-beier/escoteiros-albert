-- pgTAP: cor do evento no Calendário (task_event_color_set, coluna color na task_event_rows). Vazia = a do responsável
-- pela ação do evento. Rode com `npm run test:db`.
begin;
select plan(7);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, extract(year from current_date)::int + 1, null,
  (date_trunc('year', current_date) - interval '2 months')::date, 'em_execucao', null) as plano \gset
select id as org_geas from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_event_save(:'gid_a', null, :'plano', :'org_geas', 'Acampamento colorido', null, current_date + 30,
  null, null, null, null, false, null, null, false, null, '{}') as evento \gset

select is((select color from public.task_event_rows where id = :'evento'), null, 'sem cor escolhida: a do responsável');
select lives_ok(format($$select public.task_event_color_set(%L, 'lilas')$$, :'evento'), 'Editor escolhe a cor');
select is((select color from public.task_event_rows where id = :'evento'), 'lilas', 'a cor aparece na task_event_rows');
select throws_like(format($$select public.task_event_color_set(%L, 'rosa')$$, :'evento'), 'cor_de_evento_invalida',
  'só cores da paleta');
select lives_ok(format($$select public.task_event_color_set(%L, '')$$, :'evento'), 'vazio volta à do responsável');
select is((select count(*)::int from public.audit_events where action = 'task_event.updated' and entity_id = :'evento'
  and details->'after' ? 'color'), 2, 'auditado (escolha e limpeza)');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_ok(format($$select public.task_event_color_set(%L, 'verde')$$, :'evento'), null, 'consulta não muda a cor');

select * from finish();
rollback;
