-- pgTAP: pessoas do grupo e modelos de permissões (/usuarios): cadastrar com uma lista, ligar ao associado, remover e criar,
-- mudar e excluir modelos. Tudo pede `usuarios:gerenciar`. Rode com `npm run test:db`.
begin;
select plan(42);
\ir _fixture.psql

create function pg_temp.preset(p_name text) returns uuid language sql as $$
  select id from public.permission_presets where name = p_name and group_id = current_setting('test.gid_a')::uuid
$$;

-- ================================================================ modelos iniciais
select is((select count(*)::int from public.permission_presets where group_id = :'gid_a'), 9, 'o grupo começa com nove modelos');
select is((select count(*)::int from public.permission_presets preset, unnest(preset.permissions) held
  join public.permissions p on p.code = held where not p.requires <@ preset.permissions), 0, 'nenhum modelo inicial fica incompleto');
select is((select count(*)::int from public.permission_presets preset, unnest(preset.permissions) held
  where not exists (select 1 from public.permissions p where p.code = held)), 0, 'nem com permissão desconhecida');
select ok(not (select permissions && '{dividas:ver-nomes,financeiro:lancar}'::text[] from public.permission_presets where id = pg_temp.preset('Comissão Fiscal')),
  'Comissão Fiscal só consulta, sem os nomes');
select is((select cardinality(permissions) from public.permission_presets where id = pg_temp.preset('Tudo')),
  (select count(*)::int - 1 from public.permissions), 'Tudo: todas, menos a da própria seção');

select pg_temp.preset('Tudo') as tudo \gset

-- ================================================================ só quem ajusta permissões
select tests.login('00000000-0000-0000-0000-00000000f0a2') \gset
select is((select count(*)::int from public.permission_presets), 0, 'tesouraria não lê os modelos');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, 'X', '', '{acoes:ver}')$$, :'gid_a'), 'sem_permissao_para_ajustar_permissoes', 'nem cria');
select throws_ok(format($$select public.admin_delete_permission_preset(%L, gen_random_uuid())$$, :'gid_a'), 'sem_permissao_para_ajustar_permissoes', 'nem exclui');
select throws_ok(format($$select * from public.group_users(%L)$$, :'gid_a'), 'sem_permissao_para_ajustar_permissoes', 'nem lista as pessoas');
select throws_ok(format($$select * from public.linkable_associates(%L)$$, :'gid_a'), 'sem_permissao_para_ajustar_permissoes', 'nem os associados que podem ser ligados');
select throws_ok(format($$select public.admin_link_member_associate(%L, auth.uid(), null)$$, :'gid_a'), 'sem_permissao_para_ajustar_permissoes', 'nem liga o próprio acesso');
select throws_ok($$select public.seed_permission_presets(gen_random_uuid())$$, '42501', null, 'os modelos iniciais não são chamáveis');
select throws_ok($$select public.checked_permissions('{acoes:ver}')$$, '42501', null, 'nem a conferência');
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is((select count(*)::int from public.permission_presets where group_id = :'gid_a'), 0, 'outro grupo não lê os modelos');
select throws_ok(format($$select public.admin_save_permission_preset(%L, %L, 'X', '', '{acoes:ver}')$$, :'gid_b', :'tudo'),
  'modelo_de_permissoes_nao_encontrado', 'nem muda um modelo alheio pelo próprio grupo');
select throws_ok(format($$select public.admin_delete_permission_preset(%L, %L)$$, :'gid_b', :'tudo'),
  'modelo_de_permissoes_nao_encontrado', 'nem exclui');

-- ================================================================ criar, mudar e excluir
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select throws_ok(format($$insert into public.permission_presets(group_id, name, permissions) values (%L, 'Direto', '{acoes:ver}')$$, :'gid_a'), '42501', null, 'nem quem gerencia grava direto');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, '  ', '', '{acoes:ver}')$$, :'gid_a'), 'informe_o_nome_do_modelo', 'sem nome');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, %L, '', '{acoes:ver}')$$, :'gid_a', repeat('a', 61)), 'nome_ou_descricao_do_modelo_longos_demais', 'nome longo');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, ' tesouraria ', '', '{acoes:ver}')$$, :'gid_a'), 'ja_existe_um_modelo_com_este_nome', 'nome repetido, sem diferença de maiúsculas');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, 'Vazio', '', '{}')$$, :'gid_a'), 'escolha_ao_menos_uma_permissao', 'sem permissões');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, 'Errado', '', '{nao:existe}')$$, :'gid_a'), 'permissao_desconhecida', 'permissão desconhecida');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, 'Errado', '', array[null]::text[])$$, :'gid_a'), 'permissao_desconhecida', 'permissão nula');
select throws_ok(format($$select public.admin_save_permission_preset(%L, null, 'Incompleto', '', '{acoes:criar}')$$, :'gid_a'), 'falta_a_permissao_que_esta_exige', 'sem a exigida');
select public.admin_save_permission_preset(:'gid_a', null, ' Recepção ', ' Recebe as famílias. ', '{acoes:ver,acoes:criar,acoes:ver}') as recepcao \gset
select is((select name || '|' || description || '|' || permissions::text from public.permission_presets where id = :'recepcao'),
  'Recepção|Recebe as famílias.|{acoes:criar,acoes:ver}', 'cria sem espaços nem repetidas');

-- ================================================================ pessoas
select throws_ok(format($$select public.admin_add_member(%L, 'sem-arroba', '{}')$$, :'gid_a'), 'e_mail_invalido', 'e-mail inválido');
select throws_ok(format($$select public.admin_add_member(%L, 'rls.nova.a@exemplo.org', '{acoes:criar}')$$, :'gid_a'), 'falta_a_permissao_que_esta_exige', 'lista incompleta');
select public.admin_add_member(:'gid_a', ' RLS.Nova.A@exemplo.org ', (select permissions from public.permission_presets where id = :'recepcao')) as nova \gset
select throws_ok(format($$select public.admin_add_member(%L, 'rls.nova.a@exemplo.org', '{}')$$, :'gid_a'), 'este_e_mail_ja_tem_acesso_ao_grupo', 'e-mail repetido');
select is((select email || '|' || permissions::text from public.group_users(:'gid_a') where user_id = :'nova'),
  'rls.nova.a@exemplo.org|{acoes:ver,acoes:criar}', 'cadastra com a lista do modelo, na ordem do catálogo');
select public.admin_add_member(:'gid_a', 'rls.vazia.a@exemplo.org', '{}') as vazia \gset
select is((select permissions from public.group_users(:'gid_a') where user_id = :'vazia'), '{}'::text[], 'sem modelo, entra sem nenhuma permissão');

select is(public.admin_save_permission_preset(:'gid_a', :'recepcao', 'Recepção', '', '{acoes:ver,inventario:ver}'), :'recepcao'::uuid, 'muda o modelo');
select is((select permissions from public.group_users(:'gid_a') where user_id = :'nova'), '{acoes:ver,acoes:criar}'::text[], 'mudar o modelo não muda quem já foi preenchido');
select lives_ok(format($$select public.admin_delete_permission_preset(%L, %L)$$, :'gid_a', :'recepcao'), 'exclui o modelo');
select is((select permissions from public.group_users(:'gid_a') where user_id = :'nova'), '{acoes:ver,acoes:criar}'::text[], 'nem excluí-lo');
select throws_ok(format($$select public.admin_delete_permission_preset(%L, %L)$$, :'gid_a', :'recepcao'), 'modelo_de_permissoes_nao_encontrado', 'excluir de novo');

select public.associates_create(:'gid_a', 'Adulto Ligável', 'adulto', null, null, null, null, null, null) as adulto \gset
select ok(exists(select 1 from public.linkable_associates(:'gid_a') where id = :'adulto')
  and not exists(select 1 from public.linkable_associates(:'gid_a') where id = :'assoc_a'), 'liga só adultos');
select lives_ok(format($$select public.admin_link_member_associate(%L, %L, %L)$$, :'gid_a', :'nova', :'adulto'), 'liga o acesso ao cadastro');

-- ================================================================ remover
select throws_ok(format($$select public.admin_remove_member(%L, auth.uid())$$, :'gid_a'), 'voce_nao_pode_remover_seu_proprio_acesso', 'ninguém se remove: o grupo sempre tem quem ajuste');
select public.admin_remove_member(:'gid_a', :'nova') \gset
select throws_ok(format($$select public.admin_remove_member(%L, %L)$$, :'gid_a', :'nova'), 'usuario_nao_encontrado_no_grupo', 'já removida');
select tests.logout() \gset
select ok((select banned_until = 'infinity' from auth.users where id = :'nova')
  and not exists(select 1 from public.membership_permissions where user_id = :'nova'), 'removida: conta bloqueada e lista apagada');
select is((select array_agg(action || ' ' || (details->>'granted') || ' ' || (details->>'revoked') order by id) from public.audit_events
  where action like 'permission_preset.%' and entity_id = :'recepcao' and action <> 'permission_preset.deleted'),
  array['permission_preset.saved ["acoes:criar", "acoes:ver"] []', 'permission_preset.saved ["inventario:ver"] ["acoes:criar"]'], 'auditoria do modelo: o que entrou e saiu');
select is((select details->'revoked' from public.audit_events where action = 'user.removed' and entity_id = :'nova'),
  '["acoes:criar", "acoes:ver"]'::jsonb, 'auditoria da remoção: o que a pessoa tinha');

select * from finish();
rollback;
