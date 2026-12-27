-- pgTAP: marca "Feriado" do evento (task_event_holiday_set) e local de cada sábado do plano
-- (task_plan_saturday_place_set), só para o Editor; salvar o evento de novo não apaga a marca; importação dos dois.
begin;
select plan(17);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2099, null, '2098-11-01', 'em_execucao', null) as plano \gset
select public.task_organizer_save(:'gid_a', null, 'Datas de teste', null, true, true) as datas \gset
select public.task_event_save(:'gid_a', null, :'plano', :'datas', 'Tiradentes', null, '2099-04-21',
  null, null, null, null, null, null, null, '{}') as ev \gset

select is((select holiday from public.task_event_rows where id = :'ev'), false, 'evento novo não é feriado');
select lives_ok(format($$select public.task_event_holiday_set(%L, true)$$, :'ev'), 'Editor marca');
select is((select holiday from public.task_event_rows where id = :'ev'), true, 'fica marcado');
select public.task_event_save(:'gid_a', :'ev', :'plano', :'datas', 'Tiradentes', null, '2099-04-21',
  null, null, null, null, null, null, 'nota', '{}') \gset
select is((select holiday from public.task_event_rows where id = :'ev'), true, 'salvar o evento mantém a marca');

select lives_ok(format($$select public.task_plan_saturday_place_set(%L, '2099-03-07', 'extrassede')$$, :'plano'),
  'Editor define o local');
select lives_ok(format($$select public.task_plan_saturday_place_set(%L, '2099-03-07', 'sede')$$, :'plano'), 'e troca');
select is((select place from public.task_plan_saturdays where plan_id = :'plano' and saturday = '2099-03-07'), 'sede',
  'um local por sábado');
select throws_like(format($$select public.task_plan_saturday_place_set(%L, '2099-03-08', 'sede')$$, :'plano'),
  'o_dia_deve_ser_um_sabado_do_plano', 'só sábado');
select throws_like(format($$select public.task_plan_saturday_place_set(%L, '2100-01-02', 'sede')$$, :'plano'),
  'o_dia_deve_ser_um_sabado_do_plano', 'só no período do plano');
select throws_like(format($$select public.task_plan_saturday_place_set(%L, '2099-03-07', 'praia')$$, :'plano'),
  'local_do_sabado_invalido', 'só os três locais');

select lives_ok(format($$select public.import_batch(%L, '[{"kind": "acoes-plano", "rows":
  [{"line": 2, "year": 2099, "month": "2099-03-01", "places": {"2099-03-14": "adultos"}}]}]')$$, :'gid_a'),
  'importa os locais do mês');
select results_eq(format($$select saturday, place from public.task_plan_saturdays where plan_id = %L$$, :'plano'),
  $$values ('2099-03-14'::date, 'adultos'::text)$$, 'a lista do CSV substitui a do mês');
select lives_ok(format($$select public.import_batch(%L, '[{"kind": "acoes-eventos", "rows": [{"line": 2, "year": 2099, "organizer": "Datas de teste",
  "title": "Tiradentes", "starts_on": "2099-04-21", "section_ids": [], "holiday": false}]}]')$$, :'gid_a'),
  'importa a marca de feriado');
select is((select holiday from public.task_event_rows where id = :'ev'), false, 'desmarcado pelo CSV');

select lives_ok(format($$select public.task_plan_saturday_place_set(%L, '2099-03-14', '')$$, :'plano'), 'vazio tira');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_ok(format($$select public.task_plan_saturday_place_set(%L, '2099-03-07', 'sede')$$, :'plano'), null,
  'consulta não muda o local');
select throws_ok(format($$select public.task_event_holiday_set(%L, true)$$, :'ev'), null, 'consulta não marca feriado');

select * from finish();
rollback;
