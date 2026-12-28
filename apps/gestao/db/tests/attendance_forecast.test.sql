-- pgTAP: vínculo com evento, remarcação, respostas e permissões da previsão.
begin;
select plan(33);
\ir _fixture.psql

insert into public.associates(group_id, name, branch) values (:'gid_a', 'Voluntário Previsão', 'adulto')
  returning id as adult \gset
insert into public.associates(group_id, name, branch) values (:'gid_a', 'Outro Voluntário Previsão', 'adulto')
  returning id as other \gset
insert into public.sections(group_id, name, branch) values (:'gid_a', 'Alcateia Previsão', 'lobinho');
update public.memberships set associate_id = :'adult' where group_id = :'gid_a' and user_id = '00000000-0000-0000-0000-00000000f0a3';
select tests.level('00000000-0000-0000-0000-00000000f0a3', 'associates', 'none') \gset
select tests.level('00000000-0000-0000-0000-00000000f0a3', 'finance', 'none') \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select extract(year from current_date)::integer as year \gset
select public.task_plan_save(:'gid_a', null, :year, null, make_date(:year, 1, 1), 'em_execucao', null) as plan_id \gset
select id as organizer from public.task_organizers where group_id = :'gid_a' and name = 'GEAS' \gset
select public.task_event_save(:'gid_a', null, :'plan_id', :'organizer', 'CDE para previsão', 'CDE',
  current_date + 2, null, null, null, null, null, null, null, '{}') as event \gset
select public.task_pending_set('evento', :'event', array['data']) \gset

select public.attendance_session_save(:'gid_a', null, current_date + 2, 'CDE') as linked \gset
select public.attendance_session_save(:'gid_a', null, current_date + 2, 'Reunião avulsa') as manual \gset
select is((select day from public.attendance_session_events(:'gid_a', :year) where id = :'event'), null::date,
  'o seletor distingue evento com data a definir');
select is(public.attendance_session_link(:'gid_a', :'event', :'linked'), :'linked'::uuid,
  'vincula o lançamento existente pelo ID');
select is((select day from public.attendance_sessions where id = :'linked'), null::date,
  'evento com data a definir não assume a data provisória');
select is(public.attendance_session_save(:'gid_a', :'linked', null, 'CDE da diretoria'), :'linked'::uuid,
  'edita o rótulo enquanto a data está a definir');
select is((select label from public.attendance_sessions where id = :'linked'), 'CDE DA DIRETORIA',
  'salva o novo rótulo sem definir a data');
select extract(year from current_date + 2)::integer as initial_year \gset
select is((select provisional_day from public.attendance_provisional_sessions(:'gid_a', :initial_year) where id = :'linked'),
  current_date + 2, 'sem alternativas, usa o primeiro dia do evento');
select public.task_event_alternatives_set(:'event',
  jsonb_build_array(jsonb_build_object('starts_on', current_date + 9), jsonb_build_object('starts_on', current_date + 7))) \gset
select is((select provisional_day from public.attendance_provisional_sessions(:'gid_a', :initial_year) where id = :'linked'),
  current_date + 2, 'a data principal também conta como opção quando for a primeira');
select public.task_event_alternatives_set(:'event',
  jsonb_build_array(jsonb_build_object('starts_on', current_date + 9), jsonb_build_object('starts_on', current_date + 1))) \gset
select extract(year from current_date + 1)::integer as alternative_year \gset
select is((select provisional_day from public.attendance_provisional_sessions(:'gid_a', :alternative_year) where id = :'linked'),
  current_date + 1, 'exibe a primeira alternativa em ordem cronológica');
select is((select x->>'provisional_day' from jsonb_array_elements(
  public.attendance_forecast_data(:'gid_a', :alternative_year)->'sessions') x where x->>'id' = :'linked'),
  (current_date + 1)::text, 'a previsão usa a mesma data provisória');
select public.task_event_alternatives_set(:'event', '[]') \gset
select is((select day from public.attendance_sessions where id = :'manual'), current_date + 2,
  'lançamento avulso continua na data escolhida');
select public.task_pending_set('evento', :'event', array[]::text[]) \gset
select is((select day from public.attendance_sessions where id = :'linked'), current_date + 2, 'acompanha definição da data');
select is(public.attendance_adult_set(:'gid_a',
  jsonb_build_array(jsonb_build_object('session_id', :'linked', 'associate_id', :'adult')), 'sim'), 1,
  'registra frequência de evento com data definida, mesmo quando futura');
select date_revision as before_revision from public.attendance_sessions where id = :'linked' \gset
select lives_ok(format('select public.attendance_forecast_set(%L, %L, %L, %s, %L, %L)',
  :'gid_a', :'linked', :'other', :before_revision, 'nao', null), 'administrador responde por outro adulto');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select is(public.attendance_forecast_pending(:'gid_a'), 2, 'os dois lançamentos futuros estão pendentes para o voluntário');
select lives_ok(format('select public.attendance_forecast_set(%L, %L, %L, %s, %L, %L)',
  :'gid_a', :'linked', :'adult', :before_revision, 'sim', 'Chego mais cedo'), 'voluntário responde a própria coluna sem papel');
select throws_like(format('select public.attendance_forecast_set(%L, %L, %L, %s, %L, %L)',
  :'gid_a', :'linked', :'other', :before_revision, 'sim', null), 'sem_permissao_previsao',
  'voluntário não responde pelos demais');
select is(public.attendance_forecast_pending(:'gid_a'), 1, 'a resposta retira apenas a pendência correspondente');

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.task_event_save(:'gid_a', :'event', :'plan_id', :'organizer', 'CDE para previsão', 'CDE',
  current_date + 4, null, null, null, null, null, null, null, '{}') \gset
select is((select day from public.attendance_sessions where id = :'linked'), current_date + 4, 'o vínculo acompanha a remarcação');
select date_revision as after_revision from public.attendance_sessions where id = :'linked' \gset
select is((select review_status from public.attendance_adult_marks where session_id = :'linked' and associate_id = :'adult'),
  'revisado', 'frequência não entra em revisão na remarcação');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select extract(year from current_date + 4)::integer as event_year \gset
select is((select count(*)::int from jsonb_array_elements(public.attendance_forecast_data(:'gid_a', :event_year)->'responses') f
  where f->>'session_id' = :'linked' and f->>'review_status' = 'para_revisar'), 2, 'todas as respostas dadas precisam de revisão');
select is((select f->>'note' from jsonb_array_elements(public.attendance_forecast_data(:'gid_a', :event_year)->'responses') f
  where f->>'session_id' = :'linked' and f->>'associate_id' = :'adult'), 'Chego mais cedo', 'observação é preservada');
select throws_like(format('select public.attendance_forecast_set(%L, %L, %L, %s, %L, %L)',
  :'gid_a', :'linked', :'adult', :before_revision, 'sim', 'Chego mais cedo'), 'data_da_previsao_mudou',
  'tela antiga não confirma uma data que o voluntário ainda não viu');
select lives_ok(format('select public.attendance_forecast_set(%L, %L, %L, %s, %L, %L)',
  :'gid_a', :'linked', :'adult', :after_revision, 'sim', 'Chego mais cedo'), 'confirma a resposta anterior na data nova');
select is((select f->>'review_status' from jsonb_array_elements(public.attendance_forecast_data(:'gid_a', :event_year)->'responses') f
  where f->>'session_id' = :'linked' and f->>'associate_id' = :'adult'), 'revisado', 'confirmar limpa o status daquela resposta');

select lives_ok(format('select public.attendance_forecast_set(%L, %L, %L, %s, null, null)',
  :'gid_a', :'linked', :'adult', :after_revision), 'voluntário limpa a própria resposta');
select is((select count(*)::int from jsonb_array_elements(public.attendance_forecast_data(:'gid_a', :event_year)->'responses') f
  where f->>'session_id' = :'linked' and f->>'associate_id' = :'adult'), 0, 'resposta limpa volta a ficar em branco');
select is(public.attendance_forecast_pending(:'gid_a'), 2, 'atividade sem resposta volta a ser pendência');
select throws_like(format('select public.attendance_forecast_set(%L, %L, %L, %s, null, null)',
  :'gid_a', :'linked', :'other', :after_revision), 'sem_permissao_previsao', 'voluntário não limpa a resposta dos demais');

select lives_ok(format('select public.attendance_forecast_set(%L, %L, %L, %s, %L, null)',
  :'gid_a', :'linked', :'adult', :after_revision, 'na'), 'voluntário marca – na própria coluna');
select is(public.attendance_forecast_pending(:'gid_a'), 1, '– é resposta: retira a pendência');
select throws_like(format('select public.attendance_forecast_set(%L, %L, %L, %s, %L, null)',
  :'gid_a', :'linked', :'adult', :after_revision, 'fj'), 'resposta_de_previsao_invalida', 'marca fora da lista é recusada');

select tests.login('00000000-0000-0000-0000-00000000f0a3') \gset
select ok(jsonb_array_length(jsonb_path_query_array(public.attendance_forecast_data(:'gid_a', :event_year)->'areas',
  '$[*] ? (@.section_id != null && exists (@.member_order))')) > 0, 'áreas das seções trazem a posição e a ordem dos membros');

select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is(public.attendance_forecast_data(:'gid_a', :event_year)->'responses', '[]'::jsonb,
  'usuário de outro grupo não lê respostas');

select * from finish();
rollback;
