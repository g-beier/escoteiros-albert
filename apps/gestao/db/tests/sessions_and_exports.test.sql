-- pgTAP: encerrar as sessões de uma pessoa e registrar exportações de dados. Rode com `npm run test:db`.
begin;
select plan(15);
\ir _fixture.psql

insert into auth.sessions(id, user_id, expires_at) values
  (repeat('a', 64), '00000000-0000-0000-0000-00000000f0a2', now() + interval '1 day'),
  (repeat('b', 64), '00000000-0000-0000-0000-00000000f0a2', now() - interval '1 hour'),
  (repeat('c', 64), '00000000-0000-0000-0000-00000000f0b1', now() + interval '1 day');

-- ================================================================ só quem tem a permissão
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_ok(format($$select public.admin_end_sessions(%L, auth.uid())$$, :'gid_a'), 'sem_permissao_para_ajustar_permissoes',
  'tesouraria não encerra sessões');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_ok(format($$select public.admin_end_sessions(%L, '00000000-0000-0000-0000-00000000f0a2')$$, :'gid_a'),
  'sem_permissao_para_ajustar_permissoes', 'nem quem administra outro grupo');
select throws_ok(format($$select public.admin_end_sessions(%L, '00000000-0000-0000-0000-00000000f0a2')$$, :'gid_b'),
  'usuario_nao_encontrado_no_grupo', 'nem pelo próprio grupo');
select throws_ok(format($$select public.data_export_record(%L, '{x.csv}')$$, :'gid_a'), 'sem_permissao_para_exportar_dados',
  'exportação de outro grupo não é registrada');

-- ================================================================ encerrar e registrar
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.admin_end_sessions(:'gid_a', '00000000-0000-0000-0000-00000000f0a2'), 1, 'conta só a sessão que valia');
select is(public.admin_end_sessions(:'gid_a', '00000000-0000-0000-0000-00000000f0a2'), 0, 'de novo: nada aberto');
select lives_ok(format($$select public.data_export_record(%L, '{associados.csv,secoes.csv}')$$, :'gid_a'), 'exportar tudo');
select lives_ok(format($$select public.data_export_record(%L, '{fluxo.xlsx}', '2026-01-01 a 2026-12-31')$$, :'gid_a'), 'exportar um período');

reset role;
select is((select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000f0a2'), 0, 'as sessões saíram');
select is((select count(*)::int from auth.sessions where id = repeat('c', 64)), 1, 'as de outra pessoa ficam');
select is((select count(*)::int from public.audit_events where group_id = :'gid_a' and action = 'user.sessions_ended'), 1,
  'uma linha no histórico, só quando algo caiu');
select is((select array_agg(details order by id) from public.audit_events where group_id = :'gid_a' and action = 'data.exported'),
  array['{"files": ["associados.csv", "secoes.csv"]}', '{"files": ["fluxo.xlsx"], "period": "2026-01-01 a 2026-12-31"}']::jsonb[],
  'o histórico guarda os arquivos e o período');
select is((select distinct actor_id from public.audit_events where group_id = :'gid_a' and action = 'data.exported'),
  '00000000-0000-0000-0000-00000000f0a1'::uuid, 'e quem baixou');
select ok(not has_function_privilege('anon', 'public.data_export_record(uuid, text[], text)', 'execute'), 'anônimo não registra');
select ok(not has_function_privilege('anon', 'public.admin_end_sessions(uuid, uuid)', 'execute'), 'nem encerra sessões');

select * from finish();
rollback;
