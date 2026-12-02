begin;
select plan(10);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Origem') as origin \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Destino') as target \gset
select public.create_patrol(:'target', 'Patrulha Destino') as team \gset
select public.associates_create(:'gid_a', 'Pessoa Um', 'escoteiro', :'origin', null, null, null, null, 'Observação') as first_person \gset
select public.associates_create(:'gid_a', 'Pessoa Dois', 'escoteiro', :'origin', null, null, null, null, null) as second_person \gset
select public.associates_create(:'gid_a', 'Pessoa Outro Ramo', 'lobinho', null, null, null, null, null, null) as other_branch \gset

select is(public.associates_bulk_edit(:'gid_a', array[:'first_person', :'second_person']::uuid[], 'placement', :'target', :'team'),
  2, 'move dois associados para a seção e equipe');
select is((select count(*)::integer from public.associates where id in (:'first_person', :'second_person') and section_id = :'target' and patrol_id = :'team'),
  2, 'destino gravado nos dois cadastros');
select is((select notes from public.associates where id = :'first_person'), 'Observação', 'mantém os outros dados do cadastro');
select is(public.associates_bulk_edit(:'gid_a', array[:'first_person', :'second_person']::uuid[], 'placement', :'target', :'team'),
  0, 'repetir a alteração não grava novamente');
select throws_like(format($$select public.associates_bulk_edit(%L, array[%L,%L]::uuid[], 'placement')$$,
  :'gid_a', :'first_person', :'other_branch'), '%jovens do mesmo ramo%', 'rejeita seleção de ramos diferentes');
select is((select section_id from public.associates where id = :'first_person'), :'target'::uuid, 'lote inválido reverte qualquer alteração');
select throws_like(format($$select public.associates_bulk_edit(%L, array[%L, gen_random_uuid()]::uuid[], 'leave', p_date => current_date)$$,
  :'gid_a', :'first_person'), 'A seleção mudou%', 'cadastro ausente cancela o desligamento inteiro');
select is(public.associates_bulk_edit(:'gid_a', array[:'first_person', :'second_person']::uuid[], 'leave', p_date => current_date, p_reason => 'Motivo em lote'),
  2, 'desliga dois associados de uma vez');
select is((select count(*)::integer from public.associate_movements where associate_id in (:'first_person', :'second_person') and kind = 'saida' and reason = 'Motivo em lote'),
  2, 'preserva o histórico individual de desligamento');
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.associates_bulk_edit(%L, array[%L]::uuid[], 'leave', p_date => current_date)$$,
  :'gid_a', :'other_branch'), 'Só editores%', 'consulta não pode usar a operação em lote');

select * from finish();
rollback;
