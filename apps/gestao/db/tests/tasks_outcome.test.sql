-- pgTAP: origens e cancelar (docs/acoes/plano-ano-unico.md, etapa 2). Rode com `npm run test:db`.
begin;
select no_plan();
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a4', 'rls.origens.a@escoteirosalbert.com.br');
select tests.join(:'gid_a', '00000000-0000-0000-0000-00000000f0a4') \gset
create function pg_temp.only(p_group uuid, variadic p_codes text[]) returns void language sql as $$
  delete from public.membership_permissions where group_id = p_group and user_id = '00000000-0000-0000-0000-00000000f0a4';
  insert into public.membership_permissions select p_group, '00000000-0000-0000-0000-00000000f0a4', unnest(p_codes);
$$;

-- origens -------------------------------------------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_plan_save(:'gid_a', null, 2027, null, '2026-11-01', null) as plano \gset
select id as orgao from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select format($f$'%s', null, '%s', 'mes', 'unica', 'Do mês', null, null, null, '2027-03-31', null, null, null, null, null, '[]'$f$, :'gid_a', :'plano') as inicio \gset
select public.task_save(:inicio, '[{"kind":"outra","name":" Assembleia "},{"kind":"outra","name":"Nova origem"},{"kind":"indicador","code":"059"}]',
  p_due_kind => 'mes', p_pending_fields => '{responsavel}') as mes \gset
select results_eq(format($$select o->>'name' from public.task_rows t, jsonb_array_elements(t.origins) o where t.id = %L and o->>'name' is not null order by 1$$, :'mes'),
  array['Assembleia', 'Nova origem'], 'um nome novo é só escrever');
select tests.logout() \gset
select pg_temp.only(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-acoes') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select public.task_save(:inicio, '[{"kind":"outra","name":"ASSEMBLEIA"}]', p_due_kind => 'mes', p_pending_fields => '{responsavel}') as outra \gset
select is((select origins->0->>'name' from public.task_rows where id = :'outra'), 'Assembleia', 'sem Configurar também se usa; vale a grafia que o grupo já tem');
select throws_ok(format($q$select public.task_save(%s, '[{"kind":"outra","name":"  "}]', p_due_kind => 'mes', p_pending_fields => '{responsavel}')$q$, :'inicio'), 'informe_o_nome_da_origem', 'nome vazio não');

-- em rascunho não se cancela
select throws_ok(format($$select public.task_outcome_set(%L, 'cancelada')$$, :'mes'), 'em_rascunho_mude_ou_exclua_a_acao', 'rascunho: cancelar');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_save(:'gid_a', null, :'plano', 'sem_data', 'unica', 'Sem data', null, null, null, null, null, '{2,3}', null, null, null, '[]', '[]', p_pending_fields => '{responsavel}') as semdata \gset
select public.task_save(:'gid_a', null, :'plano', 'continua', 'continua', 'Contínua', null, null, null, null, null, '{1,2}', null, null, null, '[]', '[]', p_pending_fields => '{responsavel}') as continua \gset
select public.task_event_save(:'gid_a', null, :'plano', :'orgao', 'Evento', null, '2027-03-13', null, null, null, null, null, null, null, '{}') as evento \gset
select public.task_save(:'gid_a', null, :'plano', 'evento', 'mensal', 'Evento', null, :'evento', '2027-01-01', null, null, null, null, null, null, '[]', '[]', p_pending_fields => '{responsavel}') as doevento \gset
select public.group_plan_set_status(:'plano', 'aprovado') \gset

-- cancelar ------------------------------------------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select lives_ok(format($$select public.task_outcome_set(%L, 'cancelada', 'Sem quórum')$$, :'mes'), 'editar ações: cancela com o ano aprovado');
select is((select concat_ws('|', outcome, outcome_note, outcome_on = public.tasks_today()) from public.task_rows where id = :'mes'), 'cancelada|Sem quórum|t', 'guarda a observação e o dia');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(format($$select public.task_check_set(%L, null, null, 'ok', null, null)$$, :'mes'), 'a_acao_esta_cancelada', 'nem recebe marca');
select is((select t->>'outcome' from jsonb_array_elements(public.group_plan_snapshot(:'plano')->'tasks') t where t->>'id' = :'mes'), 'cancelada', 'a fotografia do ano mostra');
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select lives_ok(format('select public.task_outcome_set(%L, null)', :'mes'), 'desfaz');
select is((select concat_ws('|', outcome, outcome_note, outcome_on) from public.task_rows where id = :'mes'), '', 'desfazer limpa tudo');
select throws_ok(format($$select public.task_outcome_set(%L, 'adiada')$$, :'continua'), 'situacao_invalida', 'só existe cancelada');
select lives_ok(format($$select public.task_outcome_set(%L, 'cancelada')$$, :'continua'), 'contínua: cancela');

-- evento --------------------------------------------------------------------------------------------------------------
select throws_ok(format($$select public.task_event_outcome_set(%L, 'cancelado')$$, :'evento'), 'so_quem_responde_pelo_evento_ou_um_editor_das_acoes_confirma', 'editar ações não cancela evento');
select tests.logout() \gset
select pg_temp.only(:'gid_a', 'acoes:ver', 'acoes:criar', 'acoes:editar-eventos') \gset
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select throws_ok(format($$select public.task_outcome_set(%L, 'cancelada')$$, :'doevento'), 'a_acao_do_evento_segue_o_evento', 'a ação do evento segue o evento');
select lives_ok(format($$select public.task_event_outcome_set(%L, 'cancelado')$$, :'evento'), 'editar eventos: cancela');
select is((select event_outcome from public.task_rows where id = :'doevento'), 'cancelado', 'a ação do evento sabe');
select lives_ok(format('select public.task_event_outcome_set(%L, null)', :'evento'), 'e desfaz');
select throws_ok(format($$select public.task_event_outcome_set(%L, 'realizado')$$, :'evento'), 'so_quem_responde_pelo_evento_ou_um_editor_das_acoes_confirma', 'dizer que aconteceu é de quem marca');

-- outro grupo ---------------------------------------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select throws_ok(format($$select public.task_outcome_set(%L, 'cancelada')$$, :'mes'), null, null, 'nem cancela');

-- encerrado -----------------------------------------------------------------------------------------------------------
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.group_plan_set_status(:'plano', 'encerrado') \gset
select throws_like(format($$select public.task_outcome_set(%L, 'cancelada')$$, :'mes'), '%o_ano_esta_encerrado%', 'encerrado: cancelar');
select throws_like(format('select public.task_outcome_set(%L, null)', :'continua'), '%o_ano_esta_encerrado%', 'encerrado: desfazer');

select tests.logout() \gset
select * from finish();
rollback;
