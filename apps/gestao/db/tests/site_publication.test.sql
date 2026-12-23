-- pgTAP: API pública do site: o que o papel `anon` alcança, contas até o mês publicado, contagem de associados, permissões.
-- Rode com `npm run test:db`.
begin;
select plan(22);
\ir _fixture.psql

-- `anon` (API pública) só executa as duas funções de leitura e não lê tabela nenhuma
select tests.logout() \gset
select set_eq(
  $$select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'execute')$$,
  array['public_finance', 'public_associates'], 'anon só executa as duas funções públicas');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'auth') and c.relkind in ('r', 'v', 'p', 'm') and has_table_privilege('anon', c.oid, 'select')),
  0, 'anon não lê nenhuma tabela ou visão');
select ok(not has_function_privilege('authenticated', 'public.public_finance(text)', 'execute'), 'só anon lê as contas públicas');

-- Nasce desligado
select is(public.public_finance('Grupo RLS A'), null, 'sem publicação, sem contas');
select is(public.public_associates('Grupo RLS A'), null, 'sem publicação, sem contagem');

-- Só o Administrador publica, e só mês encerrado
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select throws_ok($$select public.finance_publication_set(current_setting('test.gid_a')::uuid, '2026-03-31')$$,
  'P0001', 'so_o_administrador_do_financeiro_publica_as_contas', 'Editor não publica as contas');
select throws_ok($$select public.associates_publication_set(current_setting('test.gid_a')::uuid, true)$$,
  'P0001', 'so_o_administrador_do_associados_publica_a_contagem', 'Editor não publica a contagem');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_ok($$select public.finance_publication_set(current_setting('test.gid_a')::uuid, '2026-03-31')$$,
  'P0001', 'so_o_administrador_do_financeiro_publica_as_contas', 'administrador de outro grupo não publica');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok($$select public.finance_publication_set(current_setting('test.gid_a')::uuid, '2026-03-30')$$,
  'P0001', 'publique_ate_um_mes_encerrado', 'só fim de mês');
select throws_ok($$select public.finance_publication_set(current_setting('test.gid_a')::uuid,
  (date_trunc('month', current_date) + interval '1 month - 1 day')::date)$$,
  'P0001', 'publique_ate_um_mes_encerrado', 'o mês corrente não pode');

-- Contas: antes do lançamento de março, nada; até março, a soma
select public.finance_publication_set(:'gid_a', '2026-02-28');
select tests.logout() \gset
select is(public.public_finance('Grupo RLS A') -> 'sums', '[]'::jsonb, 'lançamento depois do mês publicado não sai');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.finance_publication_set(:'gid_a', '2026-03-31');
select tests.logout() \gset
select is(public.public_finance('Grupo RLS A') -> 'sums',
  jsonb_build_array(jsonb_build_object('year', 2026, 'category_id', :'cat_a', 'month', 3, 'amount_cents', 3000)),
  'soma por rubrica e mês');
select is(public.public_finance('Grupo RLS A') ->> 'until', '2026-03-31', 'mês publicado');
select set_eq($$select jsonb_object_keys(public.public_finance('Grupo RLS A'))$$, array['until', 'categories', 'sums'],
  'só mês, rubricas e somas');
select unalike(public.public_finance('Grupo RLS A')::text, '%RLS%', 'nenhum nome de lançamento, conta ou pessoa');
select is(public.public_finance('Grupo RLS B'), null, 'o outro grupo continua fora');

-- Contagem: ativos, sem quem está em quarentena
insert into public.associates(group_id, name, branch, active) values (:'gid_a', 'Adulto RLS', 'adulto', true),
  (:'gid_a', 'Jovem fora RLS', 'escoteiro', false);
insert into public.associates(group_id, name, branch, deletion_due_on, deletion_requested_at)
  values (:'gid_a', 'Jovem quarentena RLS', 'escoteiro', current_date + 60, now());
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_publication_set(:'gid_a', true);
select tests.logout() \gset
select is(public.public_associates('Grupo RLS A'), '{"youth": 1, "adults": 1}'::jsonb, 'só ativos, sem quarentena');

-- Leitura da configuração, auditoria e volta atrás
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.site_publication), 0, 'outro grupo não vê a configuração');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok($$update public.site_publication set finance_until = null$$, '42501', null, 'sem escrita direta');
select public.finance_publication_set(:'gid_a', null);
select public.associates_publication_set(:'gid_a', false);
select tests.logout() \gset
select is(public.public_finance('Grupo RLS A'), null, 'contas despublicadas');
select is(public.public_associates('Grupo RLS A'), null, 'contagem despublicada');
select is((select array_agg(public.audit_module(action) || ':' || action order by id) from public.audit_events
  where group_id = :'gid_a' and action like '%_publication.set'),
  array['financeiro:finance_publication.set', 'financeiro:finance_publication.set', 'associados:associates_publication.set',
    'financeiro:finance_publication.set', 'associados:associates_publication.set'], 'cada mudança na auditoria do módulo');

select * from finish();
rollback;
