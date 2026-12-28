-- pgTAP: cada permissão do Associados, do Controle, da frequência e da formação com ela e sem ela, e o que não sai para quem
-- não a tem (docs/permissoes.md, etapa 5). `pg_temp.only` deixa a pessoa só com a lista dada. Rode com `npm run test:db`.
begin;
select plan(67);
\ir _fixture.psql

insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000f0a5', 'rls.pessoa.b@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
values (:'gid_a', '00000000-0000-0000-0000-00000000f0a5', 'none', 'none', 'none', 'none');
create function pg_temp.only(variadic p_codes text[]) returns void language plpgsql as $$
begin
  perform tests.logout();
  delete from public.membership_permissions where user_id = '00000000-0000-0000-0000-00000000f0a5';
  insert into public.membership_permissions
  select current_setting('test.gid_a')::uuid, '00000000-0000-0000-0000-00000000f0a5', code from unnest(p_codes) code;
  perform tests.login('00000000-0000-0000-0000-00000000f0a5');
end $$;

-- tropa com um jovem (familiar, controle, frequência), alcateia com outro, um chefe e um adulto (administração, com tudo)
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Perm') as tropa \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Perm') as alcateia \gset
select public.associates_create(:'gid_a', 'Jovem Tropa', 'escoteiro', :'tropa', null, '2014-05-10', '2024-03-02', '2023-03-04', null) as jovem \gset
select public.associates_create(:'gid_a', 'Jovem Alcateia', 'lobinho', :'alcateia', null, '2018-05-10', null, '2025-03-01', null) as lobo \gset
select public.associates_create(:'gid_a', 'Chefe Perm', 'adulto', null, null, '1980-01-02', null, null, null) as chefe \gset
select public.associates_add_function(:'chefe', 'escotista', null, current_date - 30, :'tropa') \gset
select public.relatives_create(:'jovem', 'Mãe Perm', 'mae', null, true, true, null) \gset
select public.relatives_create(:'lobo', 'Pai Perm', 'pai', null, true, true, null) \gset
select public.control_item_create(:'gid_a', 'Ficha Perm', 'documento', 'administrativa', '[{"audience":"jovem","initial_status":"pendente"}]'::jsonb, null, false) as item \gset
select tests.logout() \gset
insert into public.control_statuses(group_id, associate_id, item_id, status) values (:'gid_a', :'jovem', :'item', 'ok')
  on conflict (associate_id, item_id) do nothing;
insert into public.attendance_youth_marks(group_id, associate_id, section_id, day, mark) values (:'gid_a', :'jovem', :'tropa', '2026-03-07', 'ok');
insert into public.training_profiles(associate_id, group_id, notes) values (:'chefe', :'gid_a', 'Anotação');
select set_config('test.jovem', :'jovem', true), set_config('test.lobo', :'lobo', true), set_config('test.chefe', :'chefe', true),
  set_config('test.tropa', :'tropa', true), set_config('test.item', :'item', true) \gset

-- ================================================================ ler
select pg_temp.only(variadic '{}') \gset
select ok(not exists(select 1 from public.associates) and not exists(select 1 from public.associate_profile_rows)
  and not exists(select 1 from public.associate_rows) and not exists(select 1 from public.associate_function_rows), 'sem nada: ninguém');

select pg_temp.only('associados:ver-lista') \gset
select is((select section from public.associate_profile_rows where id = :'jovem'), 'Tropa Perm', 'lista: nome e seção');
select ok((select birth_date is null and promise_date is null and notes is null and joined_on is null and left_on is null
  and review_status is null from public.associate_profile_rows where id = :'jovem'), 'lista: sem nascimento, promessa, entrada nem revisão');
select ok(not exists(select 1 from public.associates), 'lista: a tabela não abre');
select is((select kind::text from public.associate_function_rows where associate_id = :'chefe'), 'escotista', 'lista: função do adulto');
select ok(not exists(select 1 from public.relatives) and not exists(select 1 from public.relative_links)
  and not exists(select 1 from public.associate_movements) and not exists(select 1 from public.associate_life_periods), 'lista: sem familiares nem histórico');
select ok(not exists(select 1 from public.control_statuses) and not exists(select 1 from public.control_items)
  and not exists(select 1 from public.attendance_youth_marks) and not exists(select 1 from public.training_profiles), 'lista: sem controle, frequência nem formação');

select pg_temp.only('associados:ver-lista', 'associados:ver-fichas') \gset
select is((select birth_date from public.associate_profile_rows where id = :'jovem'), '2014-05-10'::date, 'fichas: nascimento');
select ok(exists(select 1 from public.relatives where name = 'Mãe Perm') and exists(select 1 from public.associate_movements where associate_id = :'jovem'), 'fichas: familiares e histórico');
select ok(not exists(select 1 from public.control_statuses) and not exists(select 1 from public.attendance_youth_marks), 'fichas: sem controle nem frequência');
select isnt(public.associate_provisional_due_on(:'jovem'), null, 'fichas: prazo do provisório sem ler o controle');

select pg_temp.only('associados:ver-lista', 'controle:ver') \gset
select ok(exists(select 1 from public.control_statuses where associate_id = :'jovem') and exists(select 1 from public.relatives where name = 'Mãe Perm'), 'controle: situações e responsáveis');
select ok(not exists(select 1 from public.associates) and not exists(select 1 from public.associate_movements), 'controle: sem a ficha');

select pg_temp.only('associados:ver-lista', 'frequencia:ver') \gset
select ok(exists(select 1 from public.attendance_youth_marks where associate_id = :'jovem') and exists(select 1 from public.associate_movements where associate_id = :'jovem'), 'frequência: marcas e datas de entrada');
select ok((select joined_on = '2023-03-04' and birth_date is null from public.associate_profile_rows where id = :'jovem'), 'frequência: entrada sim, nascimento não');

select pg_temp.only('formacao:ver') \gset
select results_eq('select distinct branch::text from public.associate_profile_rows', array['adulto'], 'formação: só os adultos');
select ok(exists(select 1 from public.training_profiles) and exists(select 1 from public.associate_function_rows where associate_id = :'chefe'), 'formação: plano e funções');

-- ================================================================ a própria seção
select tests.logout() \gset
update public.memberships set associate_id = :'chefe' where user_id = '00000000-0000-0000-0000-00000000f0a5';
select pg_temp.only('associados:ver-minha-secao') \gset
select is((select array_agg(name::text) from public.associate_profile_rows), array['Jovem Tropa'], 'minha seção: só os jovens dela');
select is((select birth_date from public.associate_profile_rows), '2014-05-10'::date, 'minha seção: ficha completa');
select is((select array_agg(name::text) from public.relatives), array['Mãe Perm'], 'minha seção: só os familiares deles');
select ok(not exists(select 1 from public.control_statuses) and not exists(select 1 from public.attendance_youth_marks), 'minha seção: sem controle nem grade de frequência');
select throws_like(format('select public.associates_update(%L, ''Outro'', null, null, null, null, ''definitivo'', null)', :'jovem'), '%', 'minha seção: não muda a ficha');

-- ================================================================ fazer
create function pg_temp.act(p_name text) returns text language sql as $$
  select case p_name
    when 'cadastrar' then format('select public.associates_create(%L, ''Novo Perm'', ''escoteiro'', %L, null, null, null, null, null)', current_setting('test.gid_a'), current_setting('test.tropa'))
    when 'funcao' then format('select public.associates_add_function(%L, ''colaborador'', ''Apoio'', current_date)', current_setting('test.chefe'))
    when 'familiar' then format('select public.relatives_create(%L, ''Avó Perm'', ''outro'', ''avó'', false, false, null)', current_setting('test.jovem'))
    when 'transicao' then format('select public.associates_set_transition(%L, null)', current_setting('test.jovem'))
    when 'desligar' then format('select public.associates_leave(%L, current_date, ''Teste'')', current_setting('test.lobo'))
    when 'reingressar' then format('select public.associates_rejoin(%L, current_date, ''Teste'')', current_setting('test.lobo'))
    when 'inscrever' then format('select public.enrollment_start(%L, ''inscricao'', ''definitivo'', ''novo'', ''{}'', ''{}'')', current_setting('test.jovem'))
    when 'revisar' then format('select public.associates_review(%L, array[%L]::uuid[])', current_setting('test.gid_a'), current_setting('test.jovem'))
    when 'lote' then format('select public.associates_bulk_edit(%L, array[%L]::uuid[], ''placement'', %L)', current_setting('test.gid_a'), current_setting('test.jovem'), current_setting('test.tropa'))
    when 'vida' then format('select public.life_notes_set(%L, ''Nota'')', current_setting('test.jovem'))
    when 'excluir' then format('select public.associates_request_deletion(%L, ''Cadastro de teste'')', current_setting('test.lobo'))
    when 'secao' then format('select public.create_section(%L, ''senior'', ''Tropa Sênior '' || gen_random_uuid())', current_setting('test.gid_a'))
    when 'marcar' then format('select public.control_status_set(%L, %L, ''pendente'', null, null, null)', current_setting('test.jovem'), current_setting('test.item'))
    when 'item' then format('select public.control_item_place(%L, 1)', current_setting('test.item'))
    when 'frequencia' then format('select public.attendance_youth_set(%L, jsonb_build_array(jsonb_build_object(''associate_id'', %L, ''section_id'', %L, ''day'', ''2026-03-14'')), ''ok'')', current_setting('test.gid_a'), current_setting('test.jovem'), current_setting('test.tropa'))
    when 'periodo' then format('select public.attendance_period_set(%L, 2026, ''2026-03-01'', ''2026-12-05'')', current_setting('test.gid_a'))
    when 'formacao' then format('select public.training_adult_remove(%L)', current_setting('test.chefe'))
    when 'contagem' then format('select public.associates_publication_set(%L, true)', current_setting('test.gid_a'))
  end;
$$;
-- com tudo do módulo menos a permissão: recusa; só com ela (e as que exige): faz
create function pg_temp.without(p_code text) returns void language plpgsql as $$
begin
  perform pg_temp.only(variadic array(select code from unnest(array['associados:ver-lista', 'associados:ver-fichas', 'associados:editar-cadastro',
    'associados:movimentar', 'associados:inscrever', 'associados:revisar-cadastro', 'associados:editar-vida-escoteira', 'associados:excluir',
    'associados:configurar', 'controle:ver', 'controle:editar', 'controle:configurar', 'frequencia:ver', 'frequencia:lancar',
    'frequencia:configurar', 'formacao:ver', 'formacao:editar', 'site:publicar-contagem', 'historico:ver']) code where code <> all (string_to_array(p_code, ','))));
end $$;

select pg_temp.without('associados:editar-cadastro') \gset
select throws_like(pg_temp.act('cadastrar'), '%sem_permissao%', 'sem editar-cadastro: não cadastra');
select throws_like(pg_temp.act('funcao'), '%sem_permissao%', 'sem editar-cadastro: não inclui função');
select throws_like(pg_temp.act('familiar'), '%sem_permissao%', 'sem editar-cadastro: não inclui familiar');
select pg_temp.without('associados:movimentar') \gset
select throws_like(pg_temp.act('transicao'), '%sem_permissao%', 'sem movimentar: não marca transição');
select throws_like(pg_temp.act('desligar'), '%sem_permissao%', 'sem movimentar: não desliga');
select pg_temp.without('associados:inscrever') \gset
select throws_like(pg_temp.act('inscrever'), '%sem_permissao%', 'sem inscrever: não abre inscrição');
select pg_temp.without('associados:revisar-cadastro') \gset
select throws_like(pg_temp.act('revisar'), '%sem_permissao%', 'sem revisar: não revisa');
select throws_like(pg_temp.act('lote'), '%lote%', 'sem revisar: não edita em lote');
select ok(not public.can_import_associates(:'gid_a'), 'sem revisar: não importa');
select pg_temp.without('associados:editar-vida-escoteira') \gset
select throws_like(pg_temp.act('vida'), '%sem_permissao%', 'sem vida escoteira: não anota');
select pg_temp.without('associados:excluir') \gset
select throws_like(pg_temp.act('excluir'), '%sem_permissao%', 'sem excluir: não exclui');
select pg_temp.without('associados:configurar') \gset
select throws_like(pg_temp.act('secao'), '%sem_permissao%', 'sem configurar: não cria seção');
select pg_temp.without('controle:editar') \gset
select throws_like(pg_temp.act('marcar'), '%sem_permissao%', 'sem controle:editar: não marca');
select pg_temp.without('controle:configurar') \gset
select throws_like(pg_temp.act('item'), '%sem_permissao%', 'sem controle:configurar: não muda item');
select pg_temp.without('frequencia:lancar') \gset
select throws_like(pg_temp.act('frequencia'), 'sem_permissao_frequencia', 'sem frequencia:lancar: não lança');
select pg_temp.without('frequencia:configurar') \gset
select throws_like(pg_temp.act('periodo'), 'sem_permissao_frequencia', 'sem frequencia:configurar: não muda período');
select pg_temp.without('formacao:editar') \gset
select throws_like(pg_temp.act('formacao'), 'sem_permissao_formacao', 'sem formacao:editar: não muda o plano');
select pg_temp.without('site:publicar-contagem') \gset
select throws_like(pg_temp.act('contagem'), '%publica%', 'sem publicar: contagem fica fora do site');

select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:revisar-cadastro', 'associados:editar-cadastro') \gset
select lives_ok(pg_temp.act('revisar'), 'revisar-cadastro: revisa');
select lives_ok(pg_temp.act('lote'), 'revisar-cadastro: muda em lote');
select is((select review_status from public.associates where id = :'jovem'), 'revisado', 'quem revisa não deixa para revisar');
select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:editar-cadastro') \gset
select lives_ok(pg_temp.act('cadastrar'), 'editar-cadastro: cadastra');
select is((select review_status from public.associates where name = 'Novo Perm'), 'para_revisar', 'sem revisar: fica para revisar');
select lives_ok(pg_temp.act('funcao'), 'editar-cadastro: inclui função');
select lives_ok(pg_temp.act('familiar'), 'editar-cadastro: inclui familiar');
select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:editar-cadastro', 'associados:inscrever') \gset
select lives_ok(pg_temp.act('inscrever'), 'inscrever: abre a inscrição');
select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:movimentar') \gset
select lives_ok(pg_temp.act('transicao'), 'movimentar: marca transição');
select lives_ok(pg_temp.act('desligar'), 'movimentar: desliga');
select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:editar-cadastro', 'associados:inscrever') \gset
select lives_ok(pg_temp.act('reingressar'), 'inscrever: também traz de volta quem já foi do grupo');
select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:editar-vida-escoteira') \gset
select lives_ok(pg_temp.act('vida'), 'editar-vida-escoteira: anota');
select pg_temp.only('associados:ver-lista', 'associados:configurar') \gset
select lives_ok(pg_temp.act('secao'), 'configurar: cria seção');
select pg_temp.only('associados:ver-lista', 'controle:ver', 'controle:editar') \gset
select lives_ok(pg_temp.act('marcar'), 'controle:editar: marca');
select pg_temp.only('associados:ver-lista', 'controle:ver', 'controle:configurar') \gset
select lives_ok(pg_temp.act('item'), 'controle:configurar: muda item');
select pg_temp.only('associados:ver-lista', 'frequencia:ver', 'frequencia:lancar') \gset
select lives_ok(pg_temp.act('frequencia'), 'frequencia:lancar: lança');
select pg_temp.only('associados:ver-lista', 'frequencia:ver', 'frequencia:configurar') \gset
select lives_ok(pg_temp.act('periodo'), 'frequencia:configurar: muda período');
select pg_temp.only('formacao:ver', 'formacao:editar') \gset
select lives_ok(pg_temp.act('formacao'), 'formacao:editar: muda o plano');
select pg_temp.only('site:publicar-contagem') \gset
select lives_ok(pg_temp.act('contagem'), 'publicar-contagem: publica');
select ok((select youth >= 2 and adults >= 1 from public.associates_publication_counts(:'gid_a')), 'publicar-contagem: vê os dois números');
select ok(not exists(select 1 from public.associate_rows), 'publicar-contagem: sem ver ninguém');
select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:editar-cadastro', 'associados:revisar-cadastro', 'associados:excluir') \gset
select lives_ok(pg_temp.act('excluir'), 'excluir: põe em quarentena');
select ok(not exists(select 1 from public.associate_rows where id = :'lobo') and not exists(select 1 from public.associate_profile_rows where id = :'lobo'), 'excluído some das visões');

-- ================================================================ histórico e previsão de presença
select pg_temp.only('associados:ver-lista', 'associados:ver-fichas', 'associados:editar-cadastro', 'associados:revisar-cadastro') \gset
select ok(not public.can_read_audit(:'gid_a', 'associados'), 'histórico: revisar sem historico:ver, não abre');
select pg_temp.without('historico:ver') \gset
select ok(not public.can_read_audit(:'gid_a', 'associados'), 'histórico: sem historico:ver, não abre');
select pg_temp.without('associados:excluir') \gset
select ok(public.can_read_audit(:'gid_a', 'associados'), 'histórico: quem revisa e vê tudo');
select pg_temp.only(variadic '{}') \gset
select ok(jsonb_path_exists(public.attendance_forecast_data(:'gid_a', 2026)->'people', '$[*] ? (@.name == "Chefe Perm")'), 'previsão de presença continua com todos os adultos');

select * from finish();
rollback;
