begin;
select plan(7);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.associates_create(:'gid_a', 'Entrada a corrigir', 'adulto', null, null, '1990-01-01', null, null, null) as person \gset
select lives_ok(format('select public.associates_correct_entry(%L, %L)', :'person', '2020-02-03'), 'editor corrige a entrada inicial');
select is((select joined_on from public.associates where id = :'person'), '2020-02-03'::date, 'data recuperada na ficha');
select is((select movement_date from public.associate_movements where associate_id = :'person'), '2020-02-03'::date, 'mesmo movimento corrigido no histórico');

select public.associates_leave(:'person', '2021-03-04', null);
select public.associates_rejoin(:'person', '2022-04-05', null);
select public.associates_correct_entry(:'person', '2019-01-07');
select is(
  (select array_agg(movement_date order by movement_date) from public.associate_movements where associate_id = :'person'),
  array['2019-01-07'::date, '2021-03-04'::date, '2022-04-05'::date],
  'desligamento e reingresso são preservados'
);
select throws_like(format('select public.associates_correct_entry(%L, %L)', :'person', '2021-04-01'), 'A entrada inicial precisa vir antes%', 'valida ordem dos movimentos');
select throws_like(format('select public.associates_correct_entry(%L, %L)', :'person', '1989-01-01'), 'A entrada não pode ser antes do nascimento%', 'valida data de nascimento');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format('select public.associates_correct_entry(%L, %L)', :'person', '2019-01-01'), 'Associado não encontrado ou sem permissão%', 'consulta não altera a entrada');

select * from finish();
rollback;
