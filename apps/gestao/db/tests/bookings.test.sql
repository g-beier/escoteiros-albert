-- pgTAP: reserva de espaços (/espacos). Escotista reserva pela sua seção e dirigente pela Diretoria, sem papel nas Ações; só
-- sábados; quem reserva primeiro fica com o horário; "pedir" espera um Editor; "Fora da sede" não ocupa espaço.
begin;
select plan(39);
\ir _fixture.psql

insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000f0a4', 'rls.lobo.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a5', 'rls.tropa.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a6', 'rls.dirigente.a@escoteirosalbert.com.br'),
  ('00000000-0000-0000-0000-00000000f0a7', 'rls.apoio.a@escoteirosalbert.com.br');
insert into public.memberships(group_id, user_id, finance_role, inventory_role, associates_role, tasks_role)
select :'gid_a', ('00000000-0000-0000-0000-00000000f0a' || n)::uuid, 'none', 'none', 'none',
  case when n = 7 then 'contributor' else 'none' end::public.module_role from generate_series(4, 7) n;

-- o sábado da semana que vem e o da passada
select (current_date + 13 - extract(dow from current_date)::int)::text as sabado,
  (current_date - 1 - extract(dow from current_date)::int)::text as passado \gset

select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select public.create_section(:'gid_a', 'lobinho', 'Alcateia Reservas') as alcateia \gset
select public.create_section(:'gid_a', 'escoteiro', 'Tropa Reservas') as tropa \gset
select public.associates_create(:'gid_a', 'Chefe Lobo', 'adulto', null, null, null, null, null, null) as lobo \gset
select public.associates_create(:'gid_a', 'Chefe Tropa', 'adulto', null, null, null, null, null, null) as chefe \gset
select public.associates_create(:'gid_a', 'Dirigente Reservas', 'adulto', null, null, null, null, null, null) as diretor \gset
select public.associates_add_function(:'lobo', 'escotista', null, current_date - 30, :'alcateia') as funcao_lobo \gset
select public.associates_add_function(:'chefe', 'escotista', null, current_date - 30, :'tropa') \gset
select public.associates_add_function(:'diretor', 'dirigente', 'Presidente', current_date - 30, null) \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a4', :'lobo') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a5', :'chefe') \gset
select public.admin_link_member_associate(:'gid_a', '00000000-0000-0000-0000-00000000f0a6', :'diretor') \gset
select id as quadra from public.task_spaces where group_id = :'gid_a' and name = 'Quadra' \gset
select id as salao from public.task_spaces where group_id = :'gid_a' and name = 'Salão' \gset
select id as diretoria from public.task_areas where group_id = :'gid_a' and members_from = 'dirigente' \gset
select id as escotistas from public.task_areas where group_id = :'gid_a' and members_from = 'escotista' \gset
select public.task_booking_save(:'gid_a', null, :'quadra', :'passado', '14:00', '15:00', null, :'alcateia', null, null) as antiga \gset
select ok(:'antiga' is not null, 'Editor registra um sábado passado');
select is((select string_agg(a->>'name', ',') from jsonb_array_elements(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'areas') a
  where (a->>'mine')::boolean), 'Diretoria', 'das áreas, só a Diretoria, também para o Editor');

-- ================================================================ escotista da Alcateia, sem papel nas Ações
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select count(*)::int from public.task_spaces), 0, 'sem as Ações, não lê as tabelas');
select is(jsonb_array_length(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'spaces'), 10, 'mas a tela traz os espaços');
select is((select string_agg(s->>'name', ',') from jsonb_array_elements(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'sections') s
  where (s->>'mine')::boolean), 'Alcateia Reservas', 'reserva só pela própria seção');
select is((select count(*)::int from jsonb_array_elements(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'areas') a
  where (a->>'mine')::boolean), 0, 'e por nenhuma área');
select public.task_booking_save(:'gid_a', null, :'quadra', :'sabado', '14:00', '15:00', null, :'alcateia', null, 'Jogo') as jogo \gset
select public.task_booking_save(:'gid_a', null, :'salao', :'sabado', '14:00', '15:00', null, :'alcateia', null, null) as pedido \gset
select is((select string_agg(b->>'status', ',' order by b->>'status') from jsonb_array_elements(
  public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'bookings') b), 'confirmado,pedido', 'vale na hora; "pedir" fica como pedido');
select throws_ok(format($$select public.task_booking_save(%L, null, %L, %L, '16:00', '17:00', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'sabado', :'tropa'), 'reserva_so_pela_sua_secao', 'não reserva por outra seção');
select throws_ok(format($$select public.task_booking_save(%L, null, %L, %L, '16:00', '17:00', null, null, %L, null)$$,
  :'gid_a', :'quadra', :'sabado', :'escotistas'), 'reserva_so_pela_sua_secao', 'nem pela área Escotistas');
select throws_ok(format($$select public.task_booking_save(%L, null, %L, %L, '16:00', '17:00', null, %L, %L, null)$$,
  :'gid_a', :'quadra', :'sabado', :'alcateia', :'diretoria'), 'reserva_so_pela_sua_secao', 'nem misturando seção e área');
select throws_ok(format($$select public.task_booking_save(%L, null, %L, %L, '16:00', '17:00', null, null, null, null)$$,
  :'gid_a', :'quadra', :'sabado'), 'reserva_so_pela_sua_secao', 'nem pelo grupo');
select throws_ok(format($$select public.task_booking_save(%L, null, %L, %L::date + 1, '16:00', '17:00', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'sabado', :'alcateia'), 'reserva_so_aos_sabados', 'só aos sábados');
select throws_ok(format($$select public.task_booking_save(%L, null, %L, %L, '16:00', '17:00', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'passado', :'alcateia'), 'reserva_de_sabado_passado', 'sábado passado, não');
select throws_ok(format($$select public.task_booking_delete(%L)$$, :'antiga'), 'reserva_de_sabado_passado', 'nem cancela a antiga');
select throws_ok(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'pedido'),
  'so_editores_das_acoes_podem_fazer_esta_alteracao', 'não confirma o próprio pedido');
select lives_ok(format($$select public.task_booking_save(%L, null, null, %L, null, null, null, %L, null, 'Parque')$$,
  :'gid_a', :'sabado', :'alcateia'), 'sinaliza fora da sede');
select throws_like(format($$select public.task_booking_save(%L, null, null, %L, '14:00', '15:00', null, %L, null, null)$$,
  :'gid_a', :'sabado', :'alcateia'), '{"key": "ja_esta_fora_da_sede_nesse_horario"%', 'uma vez só');

-- ================================================================ escotista da Tropa
select tests.login('00000000-0000-0000-0000-00000000f0a5') \gset
select throws_like(format($$select public.task_booking_save(%L, null, %L, %L, '14:30', '15:30', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'sabado', :'tropa'), '{"key": "o_espaco_ja_esta_reservado_nesse_horario"%', 'quem reservou primeiro fica com o horário');
select throws_like(format($$select public.task_booking_save(%L, null, %L, %L, '14:30', '15:30', null, %L, null, null)$$,
  :'gid_a', :'salao', :'sabado', :'tropa'), '{"key": "o_espaco_ja_esta_reservado_nesse_horario"%', 'o pedido também segura');
select lives_ok(format($$select public.task_booking_save(%L, null, %L, %L, '15:00', '16:00', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'sabado', :'tropa'), 'horário encostado vale');
select throws_ok(format($$select public.task_booking_delete(%L)$$, :'jogo'), 'reserva_so_pela_sua_secao', 'não cancela a de outra seção');
select throws_ok(format($$select public.task_booking_save(%L, %L, %L, %L, '17:00', '18:00', null, %L, null, null)$$,
  :'gid_a', :'jogo', :'quadra', :'sabado', :'tropa'), 'reserva_so_pela_sua_secao', 'nem a toma para si');
select lives_ok(format($$select public.task_booking_save(%L, null, null, %L, null, null, null, %L, null, null)$$,
  :'gid_a', :'sabado', :'tropa'), 'duas seções fora da sede no mesmo dia');

-- ================================================================ dirigente
select tests.login('00000000-0000-0000-0000-00000000f0a6') \gset
select lives_ok(format($$select public.task_booking_save(%L, null, %L, %L, '16:00', '17:00', null, null, %L, null)$$,
  :'gid_a', :'quadra', :'sabado', :'diretoria'), 'dirigente reserva pela Diretoria');

-- ================================================================ Colaborador das Ações sem função
select tests.login('00000000-0000-0000-0000-00000000f0a7') \gset
select throws_ok(format($$select public.task_booking_save(%L, null, %L, %L, '17:00', '18:00', null, %L, null, null)$$,
  :'gid_a', :'quadra', :'sabado', :'tropa'), 'reserva_so_pela_sua_secao', 'o papel nas Ações, abaixo de Editor, não basta');

-- ================================================================ outro grupo
select tests.login('00000000-0000-0000-0000-00000000f0b1') \gset
select is(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'bookings', '[]'::jsonb, 'outro grupo não vê as reservas');
select throws_ok(format($$select public.task_booking_delete(%L)$$, :'jogo'), 'reserva_nao_encontrada_ou_sem_permissao', 'nem cancela');

-- ================================================================ Editor
select tests.login('00000000-0000-0000-0000-00000000f0a1') \gset
select lives_ok(format($$select public.task_booking_set_status(%L, 'confirmado')$$, :'pedido'), 'Editor confirma o pedido');
select public.task_booking_save(:'gid_a', null, :'salao', :'sabado', '17:00', '18:00', null, null, :'diretoria', null) as do_editor \gset
select is((select status from public.task_space_bookings where id = :'do_editor'), 'pedido', 'espaço da Comunidade: a do Editor também começa como pedido');
select public.task_booking_set_status(:'do_editor', 'confirmado') \gset
select public.task_booking_save(:'gid_a', :'do_editor', :'salao', :'sabado', '17:30', '18:30', null, null, :'diretoria', null) \gset
select is((select status from public.task_space_bookings where id = :'do_editor'), 'pedido', 'e volta a esperar se o Editor muda o horário');
select public.task_space_save(:'gid_a', :'salao', 'Salão', true, 'https://forms.gle/exemplo') \gset
select public.task_space_save(:'gid_a', :'salao', 'Salão', true) \gset
select is((select request_url from public.task_spaces where id = :'salao'), 'https://forms.gle/exemplo', 'sem o link no envio, ele fica como está');
select throws_ok(format($$select public.task_space_save(%L, %L, 'Salão', true, 'javascript:alert(1)')$$, :'gid_a', :'salao'),
  'link_do_pedido_invalido', 'só link https');
select throws_ok(format($$select public.task_space_save(%L, %L, 'Salão', true, 'https://a b')$$, :'gid_a', :'salao'),
  'link_do_pedido_invalido', 'sem espaço no meio');

-- ================================================================ de volta à Alcateia
select tests.login('00000000-0000-0000-0000-00000000f0a4') \gset
select is((select s->>'requestUrl' from jsonb_array_elements(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'spaces') s
  where s->>'id' = :'salao'), 'https://forms.gle/exemplo', 'quem reserva recebe o link do pedido');
select throws_ok(format($$select public.task_space_save(%L, %L, 'Salão', true, 'https://forms.gle/outro')$$, :'gid_a', :'salao'),
  'so_editores_das_acoes_podem_fazer_esta_alteracao', 'mas não o muda');
select public.task_booking_save(:'gid_a', :'pedido', :'salao', :'sabado', '14:00', '15:00', null, :'alcateia', null, 'Chuva') \gset
select is((select b->>'status' from jsonb_array_elements(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'bookings') b
  where b->>'id' = :'pedido'), 'confirmado', 'mudar só a observação mantém a confirmação');
select public.task_booking_save(:'gid_a', :'pedido', :'salao', :'sabado', '14:00', '16:00', null, :'alcateia', null, 'Chuva') \gset
select is((select b->>'status' from jsonb_array_elements(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'bookings') b
  where b->>'id' = :'pedido'), 'pedido', 'mudar o horário volta para pedido');
select lives_ok(format($$select public.task_booking_delete(%L)$$, :'jogo'), 'cancela a da sua seção');
select is((select count(*)::int from jsonb_array_elements(public.task_bookings_data(:'gid_a', :'sabado', :'sabado')->'bookings') b
  where b->>'id' = :'jogo'), 0, 'e ela sai da tela');

select * from finish();
rollback;
