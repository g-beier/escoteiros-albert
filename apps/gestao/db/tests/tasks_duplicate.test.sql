-- pgTAP: duplicar evento (docs/acoes/plano-ano-unico.md, etapa 3). Rode com `npm run test:db`.
begin;
select no_plan();
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a5', 'rls.duplicar.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a5') \gset
create function pg_temp.only(p_group uuid, variadic p_codes text[]) returns void language sql as $$
  delete from public.membership_permissions where group_id = p_group and user_id = '00000000-0000-0000-0000-00000000f0a5';
  insert into public.membership_permissions select p_group, '00000000-0000-0000-0000-00000000f0a5', unnest(p_codes);
$$;

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', null) as plano \gset
select id as orgao from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select id as area from public.task_areas where group_id = :'gid_a' order by position, name limit 1 \gset
select public.task_event_save(:'gid_a', null, :'plano', :'orgao', 'Reunião de Diretoria', 'RD', '2027-02-09', '2027-02-10', '20h', 'Sede', 'Orçamento', '2027-02-01', 'https://x.org', 'Só desta', '{}') as evento \gset
select public.task_pending_set('evento', :'evento', '{local,tema}') \gset
select public.task_event_color_set(:'evento', 'verde') \gset
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Preparar a reunião', null, :'evento', '2026-12-05', null, null, null, null, 10, 'Só desta',
  jsonb_build_array(jsonb_build_object('area_id', :'area')), '[{"kind":"outra","name":"Calendário"},{"kind":"indicador","code":"059"}]') as acao \gset
select public.task_check_set(:'acao', '2027-01-01', null, 'ok', null, null) \gset

-- cópias --------------------------------------------------------------------------------------------------------------
select lives_ok(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-03-09"},{"starts_on":"2027-04-13","date_pending":true}]')$q$, :'evento'), 'duas cópias de uma vez');
select results_eq(format($q$select starts_on, ends_on, pending_fields from public.task_events where plan_id = %L and id <> %L order by starts_on$q$, :'plano', :'evento'),
  $q$values ('2027-03-09'::date, '2027-03-10'::date, '{local}'::text[]), ('2027-04-13', '2027-04-14', '{data,local}')$q$, 'mesma duração; o dia incerto fica a definir');
select id as copia from public.task_events where plan_id = :'plano' and starts_on = '2027-03-09' \gset
select is((select concat_ws('|', title, short, time_text, location, color, organizer_id = :'orgao') from public.task_events where id = :'copia'),
  'Reunião de Diretoria|RD|20h|Sede|verde|t', 'leva nome, horário, local, cor e órgão');
select is((select concat_ws('|', theme, registration_until, link, notes, outcome) from public.task_events where id = :'copia'), '', 'não leva tema, inscrições, link nem observação');
select is((select concat_ws('|', title, kind, starts_on, remind_days, notes) from public.tasks where event_id = :'copia'),
  'Preparar a reunião|evento|2027-01-01|10', 'acompanhamento com a mesma antecedência, sem a observação');
select is((select count(*)::int from public.task_responsibles r join public.tasks t on t.id = r.task_id where t.event_id = :'copia' and r.area_id = :'area'), 1, 'leva os responsáveis');
select is((select string_agg(coalesce(o.label, o.indicator_code), '|' order by o.position) from public.task_origins o join public.tasks t on t.id = o.task_id where t.event_id = :'copia'), 'Calendário|059', 'leva as origens');
select is((select count(*)::int from public.task_checks c join public.tasks t on t.id = c.task_id where t.event_id = :'copia'), 0, 'não leva as marcas');

-- partes e evento sem acompanhamento
select public.task_event_save(:'gid_a', null, :'plano', :'orgao', 'Curso', null, '2027-05-01', '2027-05-20', null, null, null, null, null, null, '{}') as curso \gset
select public.task_event_parts_set(:'curso', '[{"mode":"ead","starts_on":"2027-05-01","ends_on":"2027-05-10"},{"mode":"presencial","starts_on":"2027-05-19","ends_on":"2027-05-20","location":"Sede"}]') \gset
select public.task_event_duplicate(:'curso', '[{"starts_on":"2027-06-01"}]') \gset
select results_eq(format($q$select p.mode, p.starts_on, p.ends_on from public.task_event_parts p join public.task_events e on e.id = p.event_id where e.plan_id = %L and e.starts_on = '2027-06-01' order by 2$q$, :'plano'),
  $q$values ('ead', '2027-06-01'::date, '2027-06-10'::date), ('presencial', '2027-06-19', '2027-06-20')$q$, 'as partes andam junto');
select is((select count(*)::int from public.tasks t join public.task_events e on e.id = t.event_id where e.title = 'Curso' and e.plan_id = :'plano'), 0, 'sem acompanhamento, a cópia também não tem');

-- recusas: nada fica pela metade
select throws_like(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-08-10"},{"starts_on":"2027-03-09"}]')$q$, :'evento'), '%ja_existe_este_evento_na_data%', 'mesma data de outra igual');
select is((select count(*)::int from public.task_events where plan_id = :'plano' and starts_on = '2027-08-10'), 0, 'uma recusada, nenhuma gravada');
select throws_like(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-08-10"},{"starts_on":"2027-08-10"}]')$q$, :'evento'), '%ja_existe_este_evento_na_data%', 'data repetida no pedido');
select throws_like(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2028-01-11"}]')$q$, :'evento'), '%a_copia_fica_fora_do_ano%', 'outro ano');
select throws_ok(format($q$select public.task_event_duplicate(%L, '[]')$q$, :'evento'), 'informe_a_data_de_cada_copia', 'sem data');

-- permissões por situação do ano --------------------------------------------------------------------------------------
select tests.logout() \gset
select pg_temp.only(:'gid_a', 'acoes:ver') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select throws_ok(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-08-10"}]')$q$, :'evento'), 'evento_nao_encontrado_ou_sem_permissao', 'só ver não duplica');
select tests.logout() \gset
select pg_temp.only(:'gid_a', 'acoes:ver', 'acoes:criar') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select lives_ok(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-08-10"}]')$q$, :'evento'), 'rascunho: quem cria duplica, mesmo o de outra pessoa');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.group_plan_set_status(:'plano', 'aprovado') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select throws_like(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-09-14"}]')$q$, :'evento'), '%o_ano_aprovado_so_muda_pela_coordenacao%', 'aprovado: só criar não basta');
select tests.logout() \gset
select pg_temp.only(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-eventos') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select lives_ok(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-09-14"}]')$q$, :'evento'), 'aprovado: a coordenação duplica');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_ok(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-10-12"}]')$q$, :'evento'), 'evento_nao_encontrado_ou_sem_permissao', 'outro grupo');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.group_plan_set_status(:'plano', 'encerrado') \gset
select throws_like(format($q$select public.task_event_duplicate(%L, '[{"starts_on":"2027-10-12"}]')$q$, :'evento'), '%o_ano_esta_encerrado%', 'encerrado: ninguém');

select tests.logout() \gset
select * from finish();
rollback;
