-- pgTAP: excluir associado com quarentena (schema inicial). Rode com `npm run test:db`.
begin;
select plan(28);
\ir _fixture.psql

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_create(:'gid_a', 'Dupla Lobinha', 'lobinho', null, null, null, null, null, null) as dupla \gset
select public.relatives_create(:'dupla', 'Mãe da Dupla', 'mae', null, true, false, null) as mae \gset
select public.associates_create(:'gid_a', 'Irmã da Dupla', 'lobinho', null, null, null, null, null, null) as irma \gset
select public.relatives_link(:'irma', :'mae', 'mae', null, true, false) is null as linked \gset
select public.associates_create(:'gid_a', 'Só Mãe Própria', 'lobinho', null, null, null, null, null, null) as outro \gset
select public.relatives_create(:'outro', 'Pai Só Dele', 'pai', null, true, false, null) as pai \gset
select count(*)::int as mov_before from public.associate_movements where associate_id = :'dupla' \gset

-- Pedido: permissão, motivo, bloqueios.
select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select throws_like(format($$select public.associates_request_deletion(%L, 'erro')$$, :'dupla'), 'associado_nao_encontrado_ou_sem_permissao', 'consulta não exclui');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_like(format($$select public.associates_request_deletion(%L, '  ')$$, :'dupla'), 'informe_o_motivo_da_exclusao', 'motivo obrigatório');
select throws_like(format($$select public.associates_request_deletion(%L, 'erro')$$, :'assoc_a'), 'tem_lancamentos_ou_dividas_no_financeiro_mova_os_para_o', 'com lançamento no Financeiro não exclui');

select is(public.associates_request_deletion(:'dupla', 'Cadastro em duplicidade'), current_date + 60, 'pedido: exclusão em 60 dias');
select throws_like(format($$select public.associates_request_deletion(%L, 'de novo')$$, :'dupla'), 'a_exclusao_deste_associado_ja_foi_pedida', 'não pede duas vezes');
select is((select count(*)::int from public.audit_events where action = 'associate.deletion_requested' and entity_id = :'dupla'), 1, 'pedido auditado');

-- Some das telas (RLS) para quem lê, mesmo o Editor; o que é dele também.
select is((select count(*)::int from public.associates where id = :'dupla'), 0, 'associado some para o administrador');
select is((select count(*)::int from public.associate_profile_rows where id = :'dupla'), 0, 'some das visões');
select is((select count(*)::int from public.associate_movements where associate_id = :'dupla'), 0, 'movimentos somem');
select is((select count(*)::int from public.control_statuses where associate_id = :'dupla'), 0, 'situações do controle somem');
select is((select count(*)::int from public.relative_links where associate_id = :'dupla'), 0, 'vínculos com responsáveis somem');
select is((select count(*)::int from public.relative_links where associate_id = :'irma'), 1, 'o vínculo da irmã fica');
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is((select count(*)::int from public.associates where id = :'dupla'), 0, 'some para o editor do Financeiro (política de edição)');
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset

-- Lista da quarentena e restaurar.
select is((select name || '|' || deletion_reason || '|' || deletion_due_on from public.associates_quarantine(:'gid_a')),
  'Dupla Lobinha|Cadastro em duplicidade|' || (current_date + 60), 'lista da quarentena');
select is((select array_agg(n) from public.associates_quarantined_names(:'gid_a') n), array['Dupla Lobinha'], 'nomes em quarentena (aviso da importação)');
select lives_ok(format($$select public.associates_cancel_deletion(%L)$$, :'dupla'), 'restaura');
select is((select count(*)::int from public.associates where id = :'dupla'), 1, 'volta a aparecer');
select is((select count(*)::int from public.associate_movements where associate_id = :'dupla'), :mov_before, 'com os movimentos');
select throws_like(format($$select public.associates_cancel_deletion(%L)$$, :'dupla'), 'este_associado_nao_esta_na_lista_de_exclusao', 'só restaura quem está em quarentena');

-- Exclusão definitiva: só depois do prazo; responsável sem outro jovem vai junto.
select public.associates_request_deletion(:'dupla', 'Cadastro em duplicidade') is not null as again \gset
select public.associates_request_deletion(:'outro', 'Teste') is not null as other \gset
select tests.logout() \gset
select is(public.associates_purge_due(), 0, 'antes do prazo não apaga');
update public.associates set deletion_due_on = current_date where id in (:'dupla', :'outro');
select is(public.associates_purge_due(), 2, 'no prazo apaga');
select is((select count(*)::int from public.associates where id in (:'dupla', :'outro')), 0, 'associados apagados');
select is((select count(*)::int from public.relatives where id = :'mae'), 1, 'responsável de outro jovem fica');
select is((select count(*)::int from public.relatives where id = :'pai'), 0, 'responsável só dele vai junto');
select is((select count(*)::int from public.audit_events where action = 'associate.deleted' and entity_id in (:'dupla', :'outro')), 2, 'exclusão auditada');
select is((select count(*)::int from public.associate_movements where associate_id = :'dupla'), 0, 'movimentos apagados');

-- Falha no meio (pg_cron, sem ninguém olhando): sai com a chave que o alerta procura e não apaga nada.
create function pg_temp.falha_teste() returns trigger language plpgsql as $$ begin raise exception 'falha_teste'; end; $$;
create trigger falha_teste before delete on public.associates for each row execute function pg_temp.falha_teste();
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.associates_request_deletion(:'irma', 'Teste') is not null as irma_req \gset
select tests.logout() \gset
update public.associates set deletion_due_on = current_date where id = :'irma';
select throws_like('select public.associates_purge_due()', '{"key": "exclusao_diaria_falhou", "args": ["falha_teste"]}', 'erro sai com a chave exclusao_diaria_falhou');
select is((select count(*)::int from public.associates where id = :'irma'), 1, 'erro não apaga ninguém');
drop trigger falha_teste on public.associates;

select * from finish();
rollback;
