-- pgTAP: balanço, encerramento e montagem do ano seguinte (docs/acoes/plano-ano-unico.md, etapa 5). Rode com `npm run test:db`.
begin;
select no_plan();
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0d1', 'rls.fim.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0d1') \gset
create function pg_temp.only(p_group uuid, variadic p_codes text[]) returns void language sql security definer as $$
  delete from public.membership_permissions where group_id = p_group and user_id = '00000000-0000-0000-0000-00000000f0d1';
  insert into public.membership_permissions select p_group, '00000000-0000-0000-0000-00000000f0d1', unnest(p_codes);
$$;
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Fica Fictício', 'adulto') returning id as fica \gset
insert into public.associates(group_id, name, branch, active) values (:'gid_a', 'Saiu Fictício', 'adulto', false) returning id as saiu \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', null) as antes \gset
select public.task_plan_save(:'gid_a', null, 2028, null, '2027-11-01', null) as depois \gset
select id as orgao from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_event_save(:'gid_a', null, :'antes', :'orgao', 'Festa', 'FES', '2027-06-12', '2027-06-13', '15h', 'Sede', 'Circo', null, null, 'Só desta', '{}') as evento \gset
select public.task_save(:'gid_a', null, :'antes', 'evento', 'mensal', 'Preparar a festa', null, :'evento', '2027-04-01', null, null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'fica'), jsonb_build_object('associate_id', :'saiu')), '[{"kind":"outra","name":"Calendário"}]') as preparo \gset
select public.task_save(:'gid_a', null, :'antes', 'mes', 'unica', 'Conferir a caixa', null, null, null, '2027-03-31', '30.03', null, null, null, 'Com a lista',
  jsonb_build_array(jsonb_build_object('associate_id', :'saiu')), '[{"kind":"indicador","code":"059"}]', p_due_kind => 'mes') as mes \gset
select public.task_save(:'gid_a', null, :'antes', 'continua', 'continua', 'Limpar a sede', null, null, null, null, 'todo mês', '{3,4,5}', null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'fica')), '[]') as rotina \gset
select public.task_save(:'gid_a', null, :'antes', 'sem_data', 'etapas', 'Revisar o estatuto', null, null, null, null, null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'fica')), '[]', p_stages => '[{"label":"1º","starts_on":"2027-02-01","ends_on":"2027-06-01"}]') as etapas \gset
select public.group_plan_set_status(:'antes', 'aprovado') \gset

-- trazer ---------------------------------------------------------------------------------------------------------------
select is(public.task_year_carry(:'depois', array[:'mes', :'rotina', :'etapas']::uuid[],
  jsonb_build_array(jsonb_build_object('event_id', :'evento', 'starts_on', '2028-06-10', 'date_pending', true, 'to_review', true))), 4, 'três ações e um evento');
select is((select concat_ws('|', title, short, starts_on, ends_on, time_text, location, theme, notes, pending_fields::text) from public.task_events where continues_id = :'evento'),
  'Festa|FES|2028-06-10|2028-06-11|15h|Sede|{data}', 'o evento vem com a data escolhida, a definir, sem tema nem observação');
select is((select concat_ws('|', t.title, t.kind, t.starts_on, e.continues_id = :'evento', (select string_agg(associate_id::text, ',') from public.task_responsibles where task_id = t.id) = :'fica')
  from public.tasks t join public.task_events e on e.id = t.event_id where t.continues_id = :'preparo'),
  'Preparar a festa|evento|2028-04-01|t|t', 'a preparação vem com ele, sem quem saiu do grupo');
select is((select concat_ws('|', due_on, date_text, notes, pending_fields::text, plan_id = :'depois') from public.tasks where continues_id = :'mes'),
  '2028-03-31|Com a lista|{responsavel}|t', 'ação do mês um ano depois; sem ninguém, o responsável fica a definir');
select is((select concat_ws('|', months::text, date_text) from public.tasks where continues_id = :'rotina'), '{3,4,5}|todo mês', 'rotina nos mesmos meses');
select is((select concat_ws('|', s.label, s.starts_on, s.ends_on) from public.task_stages s join public.tasks t on t.id = s.task_id where t.continues_id = :'etapas'),
  '1º|2028-02-01|2028-06-01', 'etapas um ano depois');
select is((select string_agg(coalesce(o.label, o.indicator_code), '|' order by o.indicator_code) from public.task_origins o join public.tasks t on t.id = o.task_id where t.continues_id in (:'mes', :'preparo')),
  '059|Calendário', 'com as origens');
select is(public.task_year_carry(:'depois', array[:'mes', :'rotina']::uuid[],
  jsonb_build_array(jsonb_build_object('event_id', :'evento', 'starts_on', '2028-07-01'))), 0, 'o que já veio não vem de novo');

select is((select review_status from public.task_events where continues_id = :'evento'), 'para_revisar', 'e fica para revisar, mesmo trazido por quem revisa');

-- o que já existe com o mesmo nome só é ligado
select public.task_save(:'gid_a', null, :'antes', 'mes', 'unica', 'Pintar o portão', null, null, null, '2027-08-31', null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'fica')), '[]', p_due_kind => 'mes') as portao \gset
select public.task_save(:'gid_a', null, :'depois', 'mes', 'unica', 'pintar o portão', null, null, null, '2028-09-30', null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'fica')), '[]', p_due_kind => 'mes') as portao2 \gset
select is(public.task_year_carry(:'depois', array[:'portao']::uuid[], '[]'), 0, 'mesmo nome: não duplica');
select is((select continues_id from public.tasks where id = :'portao2'), :'portao'::uuid, 'e fica ligada');

select throws_ok(format($q$select public.task_year_carry(%L, array[%L]::uuid[], '[]')$q$, :'antes', :'portao2'), 'so_se_traz_de_um_ano_anterior', 'só de um ano anterior');
select throws_ok(format($q$select public.task_year_carry(%L, array[%L]::uuid[], '[]')$q$, :'depois', :'preparo'), 'a_acao_do_evento_segue_o_evento', 'a do evento vem com ele');
select throws_like(format($q$select public.task_year_carry(%L, '{}', jsonb_build_array(jsonb_build_object('event_id', %L::uuid, 'starts_on', '2029-01-01')))$q$, :'depois',
  public.task_event_save(:'gid_a', null, :'antes', :'orgao', 'Outra', null, '2027-10-02', null, null, null, null, null, null, null, '{}')), '%a_data_do_evento_fica_fora_do_ano%', 'data fora do ano');

-- dar por não feita -----------------------------------------------------------------------------------------------------
select public.task_check_set(:'rotina', '2027-03-01', null, 'ok', null, null) \gset
select public.task_check_set(:'rotina', '2027-04-01', null, null, null, 'chovia') \gset
select is(public.task_checks_settle(:'antes', jsonb_build_array(
  jsonb_build_object('task_id', :'rotina', 'period', '2027-03-01'), jsonb_build_object('task_id', :'rotina', 'period', '2027-04-01'),
  jsonb_build_object('task_id', :'rotina', 'period', '2027-05-01'), jsonb_build_object('task_id', :'mes'))), 3, 'NÃO só no que faltava');
select is((select string_agg(value || coalesce(':' || note, ''), '|' order by period) from public.task_checks where task_id = :'rotina'), 'ok|nao:chovia|nao', 'a marcada continua e a observação fica');
select throws_ok(format($q$select public.task_checks_settle(%L, jsonb_build_array(jsonb_build_object('task_id', %L::uuid)))$q$, :'depois', :'mes'), 'acao_nao_encontrada', 'só as do ano');

-- permissões ------------------------------------------------------------------------------------------------------------
select public.task_save(:'gid_a', null, :'antes', 'mes', 'unica', 'Trocar a lona', null, null, null, '2027-08-31', null, null, null, null, null,
  jsonb_build_array(jsonb_build_object('associate_id', :'fica')), '[]', p_due_kind => 'mes') as lona \gset
select pg_temp.only(:'gid_a', 'acoes:ver') \gset
select tests.login('00000000-0000-0000-0000-00000000f0d1') \gset
select throws_ok(format($q$select public.task_year_carry(%L, array[%L]::uuid[], '[]')$q$, :'depois', :'lona'), 'plano_nao_encontrado', 'quem só vê não traz');
select throws_like(format($q$select public.task_checks_settle(%L, jsonb_build_array(jsonb_build_object('task_id', %L::uuid)))$q$, :'antes', :'lona'), 'so_quem_responde%', 'nem marca');
select throws_ok(format($q$select public.task_event_flag_review(%L)$q$, :'evento'), 'evento_nao_encontrado_ou_sem_permissao', 'nem sinaliza');
select throws_like(format($q$select public.task_event_copy(%L, %L, '2028-01-01', false, true)$q$, :'evento', :'depois'), 'permission denied%', 'a cópia é interna');
select pg_temp.only(:'gid_a', 'acoes:ver', 'acoes:criar') \gset
select is(public.task_year_carry(:'depois', array[:'lona']::uuid[], '[]'), 1, 'em rascunho, quem cria traz');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.group_plan_set_status(:'depois', 'aprovado') \gset
select tests.login('00000000-0000-0000-0000-00000000f0d1') \gset
select throws_like(format($q$select public.task_year_carry(%L, array[%L]::uuid[], '[]')$q$, :'depois', :'portao'), '%o_ano_aprovado_so_muda_pela_coordenacao%', 'aprovado, só a coordenação');

select id as copia from public.task_events where continues_id = :'evento' \gset
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.tasks_review(:'gid_a', null, array[:'copia']::uuid[], null) \gset
select is((select review_status from public.task_events where id = :'copia'), 'revisado', 'quem revisa aceita');
select tests.login('00000000-0000-0000-0000-00000000f0d1') \gset
select lives_ok(format($q$select public.task_event_flag_review(%L)$q$, :'copia'), 'quem cria sinaliza, também com o ano aprovado');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select is((select review_status from public.task_events where id = :'copia'), 'para_revisar', 'e o evento volta para revisar');
select is((select count(*)::int from public.audit_events where action = 'task_event.flagged' and entity_id = :'copia'), 1, 'com registro no histórico');
-- as gravações anteriores são de antes: aqui tudo roda numa transação só, com o mesmo now()
reset role;
update public.audit_events set created_at = created_at - interval '1 hour' where entity_id = :'copia' and action <> 'task_event.flagged';
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(format($q$select public.task_edit_undo_review(%L, true, 'engano')$q$, :'copia'), 'sem_versao_anterior_confirmada_corrija_o_registro_pelo', 'desfazer não volta o que já tinha sido aceito');

select * from finish();
rollback;
