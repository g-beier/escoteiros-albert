-- pgTAP: supersábado = um sábado por mês do plano (task_plan_months.super_saturday). O evento do grupo que começa nele
-- (ou uma parte dele) é "do supersábado" (task_event_rows.super_saturday, calculado); task_plan_super_saturday_set liga
-- e desliga pelo evento. Rode com `npm run test:db`.
begin;
select plan(11);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2099, null, '2098-11-01', 'em_execucao', null) as plano \gset
select id as org_geas from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_organizer_save(:'gid_a', null, 'Região de teste', null, true, false) as org_fora \gset
select public.task_event_save(:'gid_a', null, :'plano', :'org_geas', 'Acampamento', null, '2099-03-07',
  '2099-03-08', null, null, null, null, null, false, null, '{}') as acamp \gset
select public.task_event_save(:'gid_a', null, :'plano', :'org_fora', 'Evento regional', null, '2099-03-07',
  null, null, null, null, null, null, false, null, '{}') as fora \gset

select is((select super_saturday from public.task_event_rows where id = :'acamp'), false, 'sem supersábado no mês');
select lives_ok(format($$select public.task_plan_super_saturday_set(%L, '2099-03-07', true)$$, :'plano'),
  'Editor liga pelo evento');
select is((select super_saturday from public.task_plan_months where plan_id = :'plano' and month = '2099-03-01'),
  '2099-03-07'::date, 'vira o supersábado do mês');
select is((select super_saturday from public.task_event_rows where id = :'acamp'), true, 'evento do grupo no dia é do supersábado');
select is((select super_saturday from public.task_event_rows where id = :'fora'), false, 'evento de outro órgão não');
select lives_ok(format($$select public.task_plan_super_saturday_set(%L, '2099-03-14', false)$$, :'plano'),
  'desligar outro dia não mexe');
select is((select super_saturday from public.task_plan_months where plan_id = :'plano' and month = '2099-03-01'),
  '2099-03-07'::date, 'continua o mesmo');
select lives_ok(format($$select public.task_plan_super_saturday_set(%L, '2099-03-14', true)$$, :'plano'), 'ligar troca');
select is((select super_saturday from public.task_event_rows where id = :'acamp'), false, 'o evento deixa de ser do supersábado');
select throws_like(format($$select public.task_plan_super_saturday_set(%L, '2099-03-10', true)$$, :'plano'),
  'o_supersabado_deve_ser_um_sabado_do_mes', 'só sábado');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_ok(format($$select public.task_plan_super_saturday_set(%L, '2099-03-07', true)$$, :'plano'), null,
  'consulta não muda');

select * from finish();
rollback;
