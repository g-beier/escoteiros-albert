-- pgTAP: comentários e avisos do sininho (docs/acoes/plano-ano-unico.md, etapa 4). Rode com `npm run test:db`.
begin;
select no_plan();
\ir _fixture.psql

-- três pessoas do grupo A, ligadas a adultos: ana responde pela ação, beto é mencionado, caio não vê as Ações
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0c1', 'rls.com.ana@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0c2', 'rls.com.beto@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0c3', 'rls.com.caio@escoteirosalbert.com.br');
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Ana Fictícia', 'adulto') returning id as ana \gset
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Beto Fictício', 'adulto') returning id as beto \gset
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Caio Fictício', 'adulto') returning id as caio \gset
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0c1') \gset
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0c2') \gset
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0c3') \gset
delete from public.membership_permissions where user_id::text like '%f0c_';
insert into public.membership_permissions(group_id, user_id, permission) values
  (:'gid_a', '00000000-0000-0000-0000-00000000f0c1', 'acoes:ver'), (:'gid_a', '00000000-0000-0000-0000-00000000f0c2', 'acoes:ver');
update public.memberships set associate_id = case user_id when '00000000-0000-0000-0000-00000000f0c1' then :'ana'::uuid
  when '00000000-0000-0000-0000-00000000f0c2' then :'beto'::uuid else :'caio'::uuid end where user_id::text like '%f0c_';
create function pg_temp.kinds(p_comment uuid) returns text language sql security definer as $$
  select coalesce(string_agg(right(user_id::text, 2) || ':' || kind, ' ' order by user_id), '') from public.task_comment_notices where comment_id = p_comment;
$$;

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', null) as plano \gset
select id as orgao from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_event_save(:'gid_a', null, :'plano', :'orgao', 'Festa', null, '2027-06-12', null, null, null, null, null, null, null, '{}') as evento \gset
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Preparar a festa', null, :'evento', '2027-04-01', null, null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'ana')), '[]') as acao \gset
select public.task_save(:'gid_a', null, :'plano', 'mes', 'unica', 'Conferir a caixa', null, null, '2027-03-01', '2027-03-31', null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'ana')), '[]', p_due_kind => 'mes') as mes \gset

-- conversa e avisos ----------------------------------------------------------------------------------------------------
select public.task_comment_add(:'acao', null, null, format('Vejam, @[%s] e @[%s]', :'beto', :'caio')) as c1 \gset
select is((select event_id from public.task_comments where id = :'c1'), :'evento'::uuid, 'na ação do evento, a conversa é a do evento');
select is(pg_temp.kinds(:'c1'), 'c1:minha c2:mencao', 'avisa quem responde e quem foi mencionado; não quem não vê as Ações, nem o autor');
select is((select comments from public.task_rows where id = :'acao'), 1, 'contagem na ação que acompanha');
select is((select comments from public.task_event_rows where id = :'evento'), 1, 'contagem no evento');
select is((select comments from public.task_rows where id = :'mes'), 0, 'as outras seguem sem comentário');
select results_eq(format('select id from public.task_comment_people(%L) where id in (%L, %L, %L) order by name', :'gid_a', :'ana', :'beto', :'caio'),
  format('values (%L::uuid), (%L::uuid)', :'ana', :'beto'), 'só se menciona quem vê as Ações');

select tests.login('00000000-0000-0000-0000-00000000f0c2') \gset
select public.task_comment_add(null, null, :'c1', '  Pode deixar  ') as r1 \gset
select is((select concat_ws('|', body, parent_id = :'c1', event_id = :'evento', author_associate_id = :'beto') from public.task_comments where id = :'r1'),
  'Pode deixar|t|t|t', 'resposta na mesma conversa, com o autor');
select is(pg_temp.kinds(:'r1'), 'a1:resposta c1:minha', 'a resposta avisa quem começou');
select tests.login('00000000-0000-0000-0000-00000000f0c1') \gset
select public.task_comment_add(null, null, :'r1', 'Obrigada') as r2 \gset
select is((select parent_id from public.task_comments where id = :'r2'), :'c1'::uuid, 'responder a uma resposta fica no mesmo nível');
select is(pg_temp.kinds(:'r2'), 'a1:resposta c2:resposta', 'e avisa todos os que estão nela');
select throws_ok(format($q$select public.task_comment_add(%L, null, null, E' \n ')$q$, :'mes'), 'escreva_o_comentario', 'vazio não');
select throws_ok(format($q$select public.task_comment_add(%L, null, null, repeat('a', 4001))$q$, :'mes'), 'comentario_longo_demais', 'longo demais não');

-- lidos: cada um os seus
select is((select count(*)::int from public.task_comment_notices), 2, 'só vejo os meus avisos');
select is(public.task_comment_notices_read(:'gid_a', array[:'c1']::uuid[]), 1, 'marca os da conversa');
select is(public.task_comment_notices_read(:'gid_a'), 1, 'e depois todos');
select throws_ok('update public.task_comments set body = ''x''', '42501', null, 'sem escrita direta');
select throws_ok('update public.task_comment_notices set read_at = now()', '42501', null, 'nem nos avisos');

-- editar e apagar --------------------------------------------------------------------------------------------------------
select throws_ok(format($q$select public.task_comment_edit(%L, 'x')$q$, :'c1'), 'so_quem_escreveu_muda_o_comentario', 'não edito o dos outros');
select throws_ok(format('select public.task_comment_delete(%L)', :'c1'), 'so_quem_escreveu_muda_o_comentario', 'nem apago, sem ser da coordenação');
select public.task_comment_edit(:'r2', 'Obrigada') \gset
select is((select edited_at from public.task_comments where id = :'r2'), null, 'salvar igual não vira "editado"');
select public.task_comment_edit(:'r2', format('Obrigada, @[%s]', :'beto')) \gset
select isnt((select edited_at from public.task_comments where id = :'r2'), null, 'editado');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(format($q$select public.task_comment_edit(%L, 'x')$q$, :'r2'), 'so_quem_escreveu_muda_o_comentario', 'a coordenação não muda o texto de ninguém');
select public.task_comment_delete(:'c1') \gset
select is((select concat_ws('|', body, author_id, author_associate_id) from public.task_comments where id = :'c1'), '', 'com respostas, fica o lugar, sem texto nem autor');
select is(pg_temp.kinds(:'c1'), '', 'sem avisos do que foi apagado');
select is((select comments from public.task_event_rows where id = :'evento'), 2, 'o apagado não conta');
select public.task_comment_delete(:'r1') \gset
select public.task_comment_delete(:'r2') \gset
select is((select count(*)::int from public.task_comments where event_id = :'evento'), 0, 'sem a última resposta, o lugar também some');
select is((select count(*)::int from public.audit_events where action like 'task_comment.%' and details::text ~ 'Obrigada|Vejam|deixar'), 0, 'o histórico não guarda o texto');

-- outro grupo, sem acesso, ano encerrado -----------------------------------------------------------------------------------
select public.task_comment_add(:'mes', null, null, 'Fica') as c2 \gset
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.task_comments where group_id = :'gid_a'), 0, 'outro grupo não lê');
select throws_ok(format($q$select public.task_comment_add(%L, null, null, 'x')$q$, :'mes'), 'acao_nao_encontrada', 'nem comenta');
select throws_ok(format($q$select public.task_comment_add(null, null, %L, 'x')$q$, :'c2'), 'acao_nao_encontrada', 'nem responde');
select throws_ok(format('select public.task_comment_delete(%L)', :'c2'), 'comentario_nao_encontrado', 'nem apaga');
select is((select count(*)::int from public.task_comment_people(:'gid_a')), 0, 'nem vê as pessoas');
select tests.login('00000000-0000-0000-0000-00000000f0c3') \gset
select is((select count(*)::int from public.task_comments), 0, 'sem acoes:ver não lê');
select throws_ok(format($q$select public.task_comment_add(%L, null, null, 'x')$q$, :'mes'), 'acao_nao_encontrada', 'nem comenta');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.group_plan_set_status(:'plano', 'aprovado') \gset
select tests.login('00000000-0000-0000-0000-00000000f0c1') \gset
select lives_ok(format($q$select public.task_comment_add(%L, null, null, 'No ano aprovado')$q$, :'mes'), 'aprovado: quem só vê comenta');
select tests.logout() \gset
update public.task_plans set status = 'encerrado' where id = :'plano';
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($q$select public.task_comment_add(%L, null, null, 'x')$q$, :'mes'), '%o_ano_esta_encerrado%', 'encerrado: não comenta');
select throws_like(format($q$select public.task_comment_edit(%L, 'x')$q$, :'c2'), '%o_ano_esta_encerrado%', 'não edita');
select throws_like(format('select public.task_comment_delete(%L)', :'c2'), '%o_ano_esta_encerrado%', 'não apaga');
select throws_like(format($q$select public.import_batch(%L, jsonb_build_array(jsonb_build_object('kind', 'acoes-comentarios', 'rows', jsonb_build_array(
  jsonb_build_object('line', 2, 'id', gen_random_uuid(), 'taskId', %L, 'body', 'x', 'createdAt', '2027-01-01T10:00:00')))))$q$, :'gid_a', :'mes'),
  '%acoes_comentarios_csv_linha%o_ano_esta_encerrado%', 'nem importa');
select tests.logout() \gset
update public.task_plans set status = 'aprovado' where id = :'plano';

-- quem sai do cadastro -----------------------------------------------------------------------------------------------------
delete from public.task_responsibles where associate_id = :'ana';
delete from public.associates where id = :'ana';
select is((select count(*)::int from public.task_comments where body = 'No ano aprovado' and author_associate_id is null), 1, 'o comentário fica, sem nome');

-- importação ---------------------------------------------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select lives_ok(format($q$select public.import_batch(%1$L, jsonb_build_array(jsonb_build_object('kind', 'acoes-comentarios', 'rows', jsonb_build_array(
  jsonb_build_object('line', 2, 'id', '00000000-0000-4000-8000-0000000000c1', 'taskId', %2$L, 'deleted', true, 'createdAt', '2027-01-01T22:30:00'),
  jsonb_build_object('line', 3, 'id', '00000000-0000-4000-8000-0000000000c2', 'taskId', %2$L, 'parentId', '00000000-0000-4000-8000-0000000000c1',
    'personId', %3$L, 'body', format('Oi @[%%s]', %3$L::text), 'createdAt', '2027-01-02T09:00:00', 'editedAt', '2027-01-02T09:05:00')))))$q$, :'gid_a', :'mes', :'beto'), 'importa a conversa');
select is((select concat_ws('|', body is null, created_at at time zone 'America/Sao_Paulo') from public.task_comments where id = '00000000-0000-4000-8000-0000000000c1'),
  't|2027-01-01 22:30:00', 'o apagado volta apagado, na hora de Brasília');
select is((select concat_ws('|', author_associate_id = :'beto', author_id, edited_at is not null) from public.task_comments where id = '00000000-0000-4000-8000-0000000000c2'),
  't|t', 'o autor volta pelo associado');
select is(pg_temp.kinds('00000000-0000-4000-8000-0000000000c2'), '', 'importar não avisa ninguém');
select tests.login('00000000-0000-0000-0000-00000000f0c2') \gset
select lives_ok($q$select public.task_comment_edit('00000000-0000-4000-8000-0000000000c2', 'Mudei')$q$, 'o importado continua do autor dele');

select * from finish();
rollback;
