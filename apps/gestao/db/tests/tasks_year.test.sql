-- pgTAP: o ano das Ações (docs/acoes/plano-ano-unico.md, "Permissões revistas"): o que cada permissão vale em rascunho,
-- aprovado e encerrado; a fotografia do ano; a importação na trava. Rode com `npm run test:db`.
begin;
select plan(50);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.pessoa.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a4') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Pessoa do Ano', 'adulto', null, null, null, null, null, null) as pessoa \gset
select public.associates_create(:'gid_a', 'Outra do Ano', 'adulto', null, null, null, null, null, null) as outra \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'pessoa') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', null) as plano \gset
select id as orgao from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
\set resp_pessoa '[{"associate_id": "' :pessoa '"}]'
\set resp_outra '[{"associate_id": "' :outra '"}]'
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Da pessoa', null, null, null, null, null, null, null, null, null,
  :'resp_pessoa'::jsonb, '[{"kind":"indicador","code":"059"}]') as minha \gset
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'De outra', null, null, null, null, null, null, null, null, null,
  :'resp_outra'::jsonb, '[]') as alheia \gset
select public.task_event_save(:'gid_a', null, :'plano', :'orgao', 'Evento alheio', null, '2027-03-13', null, null, 'Sede', null,
  null, null, null, '{}') as evento \gset
select public.group_plan_indicators_replace(:'plano', array['059']) \gset
select public.group_plan_goal_save(:'plano', null, 'Ter *3* ações', array['059'], null) as meta \gset
select tests.logout() \gset

-- cada coisa que se pode fazer no ano, tentada e desfeita
create temporary table attempts(name text primary key, position int, command text);
insert into attempts values
  ('marca', 1, format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'minha')),
  ('cria ação', 2, format($$select public.task_save(%L, null, %L, 'sem_data', 'unica', 'Nova', null, null, null, null, null, null, null, null, null, %L, '[]')$$, :'gid_a', :'plano', :'resp_pessoa')),
  ('muda a sua', 3, format($$select public.task_pending_set('acao', %L, '{data}')$$, :'minha')),
  ('muda a de outra', 4, format($$select public.task_delete(%L)$$, :'alheia')),
  ('cria evento', 5, format($$select public.task_event_save(%L, null, %L, %L, 'Novo', null, '2027-05-01', null, null, null, null, null, null, null, '{}')$$, :'gid_a', :'plano', :'orgao')),
  ('muda evento', 6, format($$select public.task_event_color_set(%L, 'azul')$$, :'evento')),
  ('plano do ano', 7, format($$select public.task_plan_month_save(%L, '2027-03-01', null, 'Observação', null)$$, :'plano')),
  ('metas', 8, format($$select public.group_plan_goal_save(%L, null, 'Outra meta', array['059'], null)$$, :'plano'));
grant select on attempts to authenticated;

create function pg_temp.attempt(p_command text) returns boolean language plpgsql as $$
begin
  execute p_command;
  raise exception 'desfaz';
exception when others then
  return sqlerrm = 'desfaz';
end $$;

-- o que a pessoa consegue, só com estas permissões
create function pg_temp.does(p_group uuid, variadic p_codes text[]) returns text language plpgsql as $$
declare result text;
begin
  delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a4';
  insert into public.membership_permissions select p_group, '00000000-0000-0000-0000-00000000f0a4', code from unnest(p_codes) code;
  perform tests.login('00000000-0000-0000-0000-00000000f0a4');
  select coalesce(string_agg(a.name, ', ' order by a.position) filter (where pg_temp.attempt(a.command)), '') into result from attempts a;
  perform tests.logout();
  return result;
end $$;

select is(pg_temp.does(:'gid_a', 'acoes:ver'), '', 'rascunho, ver: nada');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:marcar-minhas'), 'marca', 'rascunho, marcar');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:criar'), 'cria ação, muda a sua, cria evento', 'rascunho, criar: cria e muda as suas');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-acoes'), 'cria ação, muda a sua, muda a de outra, cria evento', 'rascunho, editar ações');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-eventos'), 'cria ação, muda a sua, cria evento, muda evento', 'rascunho, editar eventos');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:planejar'), 'plano do ano, metas', 'rascunho, planejar');

-- aprovar: sem indicadores também pode (ano que só veio do Doc 04)
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2026, null, '2025-11-01', null) as anterior \gset
select lives_ok(format('select public.group_plan_set_status(%L, %L)', :'anterior', 'aprovado'), 'aprova um ano sem indicadores');
select throws_like(format('select public.task_plan_save(%L, %L, 2024, null, %L, null)', :'gid_a', :'anterior', '2023-11-01'), 'o_ano_do_plano_so_muda_em_rascunho', 'o ano de um plano aprovado não troca');
select public.group_plan_set_status(:'plano', 'aprovado') \gset
select is((select concat_ws('|', content->>'scope', jsonb_array_length(content->'tasks'), jsonb_array_length(content->'events'))
  from public.group_plan_versions where plan_id = :'plano'), 'ano|2|1', 'a aprovação guarda todas as ações e os eventos, com ou sem indicador');
select tests.logout() \gset

select is(pg_temp.does(:'gid_a', 'acoes:ver'), '', 'aprovado, ver: nada');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:marcar-minhas'), 'marca', 'aprovado, marcar continua');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:criar'), '', 'aprovado, criar: nada');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-acoes'), 'cria ação, muda a sua, muda a de outra', 'aprovado, editar ações: só ações');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-eventos'), 'cria evento, muda evento', 'aprovado, editar eventos: só eventos');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:planejar'), 'plano do ano', 'aprovado, planejar: só o plano do ano');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:planejar', 'acoes:corrigir-plano-de-grupo'), 'plano do ano, metas', 'aprovado, corrigir: também as metas');

-- quem só cria: a mensagem diz a quem pedir; a ação do evento segue o evento
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select tests.logout() \gset
insert into public.membership_permissions values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'acoes:criar') on conflict do nothing;
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_like(format($$select public.task_pending_set('acao', %L, '{data}')$$, :'minha'), '%o_ano_aprovado_so_muda_pela_coordenacao%', 'criar: aponta a coordenação');
select tests.logout() \gset
insert into public.membership_permissions values (:'gid_a', '00000000-0000-0000-0000-00000000f0a4', 'acoes:editar-eventos') on conflict do nothing;
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select lives_ok(format($$select public.task_save(%L, null, %L, 'evento', 'mensal', 'Evento alheio', null, %L, '2027-01-01', null, null, null, null, null, null, %L, '[]')$$,
  :'gid_a', :'plano', :'evento', :'resp_outra'), 'editar eventos: cria a ação do evento');
-- mover um evento de um ano aprovado exige a permissão nos dois anos
select lives_ok(format($$select public.task_event_save(%L, %L, %L, %L, 'Evento alheio', null, '2027-03-20', null, null, 'Sede', null, null, null, null, '{}')$$,
  :'gid_a', :'evento', :'plano', :'orgao'), 'editar eventos: muda a data');

-- a mudança aparece na fotografia de agora, não na guardada
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is(public.group_plan_snapshot(:'plano')->'events'->0->>'startsOn', '2027-03-20', 'a fotografia de agora traz a data nova');
select is((select content->'events'->0->>'startsOn' from public.group_plan_versions where plan_id = :'plano'), '2027-03-13', 'a da aprovação guarda a antiga');
select is((select count(*)::int from jsonb_array_elements(public.group_plan_snapshot(:'plano')->'tasks') t where t->>'eventId' = :'evento'), 1, 'a ação do evento diz de qual é');
select ok(public.group_plan_snapshot(:'plano')::text !~ 'Pessoa do Ano|Outra do Ano', 'sem nome de pessoa');
select ok(has_function_privilege('authenticated', 'public.group_plan_content(uuid)', 'execute') is false, 'a fotografia sem conferência não é pública');

-- encerrado: nada muda, nem marcas
select public.task_check_set(:'alheia', null, null, 'ok', null, null) \gset
select public.group_plan_set_status(:'plano', 'encerrado') \gset
select tests.logout() \gset
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:marcar-minhas', 'acoes:marcar-todas'), '', 'encerrado, marcar: nada');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-acoes', 'acoes:editar-eventos'), '', 'encerrado, coordenação: nada');
select is(pg_temp.does(:'gid_a', 'acoes:ver', 'acoes:planejar', 'acoes:corrigir-plano-de-grupo', 'acoes:revisar-acoes'), '', 'encerrado, planejar e corrigir: nada');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select public.task_event_outcome_set(%L, 'cancelado')$$, :'evento'), '%o_ano_esta_encerrado%', 'encerrado: nem a situação do evento');
select throws_like(format($$select public.task_plan_save(%L, %L, 2027, 'Outro nome', '2026-11-01', null)$$, :'gid_a', :'plano'), '%o_ano_esta_encerrado%', 'encerrado: nem o nome do plano');
select throws_like(format($$select public.group_plan_goal_result_save(%L, current_date, '1', null)$$, :'meta'), '%o_ano_esta_encerrado%', 'encerrado: nem o resultado das metas');

-- importar num ano já encerrado é recusado, mesmo para quem tem tudo
select throws_like(format('select public.import_batch(%L, %L::jsonb)', :'gid_a',
  format('[{"kind":"acoes-acompanhamento","rows":[{"line":2,"taskId":"%s","value":"nao"}]}]', :'alheia')), '%o_ano_esta_encerrado%', 'importação: marca em ano encerrado');
select throws_like(format('select public.import_batch(%L, %L::jsonb)', :'gid_a',
  '[{"kind":"acoes-plano","rows":[{"line":2,"year":2027,"status":"aprovado"}]}]'), '%o_ano_esta_encerrado%', 'importação: não desfaz o encerramento');
select is(coalesce(current_setting('geas.importing', true), ''), '', 'a importação recusada não deixa a trava aberta');
select lives_ok(format('select public.group_plan_set_status(%L, %L)', :'plano', 'aprovado'), 'desfaz o encerramento na tela');

-- importar um ano inteiro que chega encerrado: entra tudo, com as versões
select id as area from public.task_areas where group_id = :'gid_a' and short = 'DME' \gset
select lives_ok(format('select public.import_batch(%L, %L::jsonb)', :'gid_a', $j$[
  {"kind":"acoes-plano","rows":[{"line":2,"year":2024,"title":"Programa 2024","startsOn":"2023-11-01","status":"encerrado","month":"2024-03-01","notes":"Março"}]},
  {"kind":"plano-de-grupo","rows":[{"line":2,"startYear":2024,"status":null,"code":"059","area":null,"text":null,"answer":"sim","situation":null}]},
  {"kind":"plano-versoes","rows":[{"line":2,"year":2024,"number":2,"label":"Plano aprovado","createdAt":"2023-11-20T12:00:00-03:00",
    "content":{"scope":"ano","indicators":[],"goals":[{"id":"00000000-0000-4000-8000-0000000fe0a1","statement":"Meta","area":"dme"}],
    "tasks":[{"id":"00000000-0000-4000-8000-0000000fe0a2","responsibles":[{"area":"DME","associateId":null,"service":false},{"associateId":null,"service":true}]}],"events":[]}}]},
  {"kind":"acoes-eventos","rows":[{"line":2,"year":2024,"organizer":"GEAS","title":"Evento antigo","starts_on":"2024-04-06"}]}
]$j$), 'importa um ano encerrado, com tudo dentro');
select is((select status from public.task_plans where group_id = :'gid_a' and year = 2024), 'encerrado', 'e ele continua encerrado');
select is((select count(*)::int from public.task_events e join public.task_plans p on p.id = e.plan_id where p.group_id = :'gid_a' and p.year = 2024), 1, 'com os eventos');
select is((select string_agg(number || ':' || label, ',') from public.group_plan_versions v join public.task_plans p on p.id = v.plan_id
  where p.group_id = :'gid_a' and p.year = 2024), '2:Plano aprovado', 'só com as versões do arquivo');
select is((select content->'goals'->0->>'areaId' from public.group_plan_versions v join public.task_plans p on p.id = v.plan_id
  where p.group_id = :'gid_a' and p.year = 2024), :'area', 'a área da meta volta pela sigla');
select is((select content#>>'{tasks,0,responsibles,0,areaId}' from public.group_plan_versions v join public.task_plans p on p.id = v.plan_id
  where p.group_id = :'gid_a' and p.year = 2024), :'area', 'a do responsável também');
select is((select content#>>'{tasks,0,responsibles,1,service}' from public.group_plan_versions v join public.task_plans p on p.id = v.plan_id
  where p.group_id = :'gid_a' and p.year = 2024), 'true', 'na ordem de antes');

-- sem versões no arquivo, a aprovação é guardada no fim, com o que chegou no mesmo envio
select lives_ok(format('select public.import_batch(%L, %L::jsonb)', :'gid_a', $j$[
  {"kind":"acoes-plano","rows":[{"line":2,"year":2023,"status":"aprovado"}]},
  {"kind":"acoes-eventos","rows":[{"line":2,"year":2023,"organizer":"GEAS","title":"Evento de 2023","starts_on":"2023-04-01"}]}
]$j$), 'importa um ano aprovado sem versões');
select is((select label || '|' || (content#>>'{events,0,title}') from public.group_plan_versions v join public.task_plans p on p.id = v.plan_id
  where p.group_id = :'gid_a' and p.year = 2023), 'Plano aprovado|Evento de 2023', 'a base das Alterações já traz os eventos');

-- apagar o Plano de Grupo de um rascunho não apaga o ano
select public.group_plan_set_status(:'plano', 'rascunho') \gset
select lives_ok(format('select public.group_plan_delete(%L)', :'plano'), 'apaga o diagnóstico e as metas');
select is((select count(*)::int from public.tasks where plan_id = :'plano'), 3, 'as ações ficam');
select is((select count(*)::int from public.group_plan_goals where plan_id = :'plano'), 0, 'as metas saem');
select is((select count(*)::int from public.group_plan_versions where plan_id = :'plano'), 1, 'as versões ficam');

-- outro grupo
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_like(format('select public.group_plan_set_status(%L, %L)', :'plano', 'aprovado'), 'plano_de_grupo_nao_encontrado', 'outro grupo não aprova');
select throws_like(format('select public.group_plan_delete(%L)', :'plano'), 'plano_de_grupo_nao_encontrado', 'nem apaga');
select throws_like(format('select public.import_batch(%L, %L::jsonb)', :'gid_a', '[{"kind":"plano-versoes","rows":[{"line":2}]}]'), '%', 'nem importa versões');

select * from finish();
rollback;
