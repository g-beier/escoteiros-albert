-- Continuação do seed.sql: Associados, Financeiro e Inventário. Tudo inventado. As funções auditadas pedem um usuário:
-- quem grava é a editora. Datas em 2027; o banco continua no dia de hoje, então só entram funções que aceitam essas datas.
do $$
declare
  g uuid; u uuid; tropa uuid; lobos uuid; senior uuid; marina uuid; rafael uuid; beatriz uuid; otavio uuid;
  pat_aguia uuid; pat_lobo uuid; item uuid; e uuid; pix uuid; conta uuid; cat_mens uuid; r record; ids uuid[]; m int;
  loc uuid; mat uuid; fam uuid; plan uuid; org uuid; ev uuid; need uuid;
begin
  select id into g from public.groups where name = 'Grupo Escoteiro Exemplo';
  select id into u from auth.users where email = 'editora@example.org';
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  select id into tropa from public.sections where group_id = g and branch = 'escoteiro';
  select id into lobos from public.sections where group_id = g and branch = 'lobinho';
  select id into senior from public.sections where group_id = g and branch = 'senior';
  select id into marina from public.associates where group_id = g and nickname = 'Marina';
  select id into rafael from public.associates where group_id = g and nickname = 'Rafael';

  -- ================================================================ Associados
  insert into public.patrols(group_id, section_id, name) values (g, tropa, 'Águia') returning id into pat_aguia;
  insert into public.patrols(group_id, section_id, name) values (g, tropa, 'Lobo') returning id into pat_lobo;
  update public.associates set registration = 'definitivo', birth_date = '1988-05-02', promise_date = '2020-08-15' where id = marina;
  update public.associates set registration = 'definitivo', birth_date = '1991-09-20', promise_date = '2021-08-14' where id = rafael;
  insert into public.associates(group_id, name, nickname, branch, registration, joined_on, birth_date) values
    (g, 'Beatriz Lemos', 'Beatriz', 'adulto', 'definitivo', '2018-03-10', '1979-01-12') returning id into beatriz;
  insert into public.associates(group_id, name, nickname, branch, registration, joined_on, birth_date) values
    (g, 'Otávio Ramos', 'Otávio', 'adulto', 'definitivo', '2022-03-12', '1994-11-03') returning id into otavio;
  insert into public.associate_functions(group_id, associate_id, kind, title, section_id, started_on) values
    (g, beatriz, 'dirigente', 'Diretora de Métodos Educativos', null, '2018-03-10'), (g, otavio, 'escotista', null, senior, '2022-03-12');
  insert into public.associates(group_id, name, branch, section_id, patrol_id, registration, birth_date, promise_date, joined_on) values
    (g, 'Alice Moreira', 'escoteiro', tropa, pat_aguia, 'definitivo', '2014-06-11', '2022-06-18', '2022-03-05'),
    (g, 'Bento Carvalho', 'escoteiro', tropa, pat_aguia, 'definitivo', '2014-02-20', '2023-08-12', '2023-03-04'),
    (g, 'Clara Siqueira', 'escoteiro', tropa, pat_aguia, 'definitivo', '2013-10-08', '2022-08-13', '2022-03-05'),
    (g, 'Davi Lacerda', 'escoteiro', tropa, pat_lobo, 'definitivo', '2015-01-30', '2025-06-14', '2025-03-08'),
    (g, 'Elisa Fontes', 'escoteiro', tropa, pat_lobo, 'definitivo', '2014-08-25', '2024-06-15', '2024-03-02'),
    (g, 'Felipe Bastos', 'escoteiro', tropa, pat_lobo, 'definitivo', '2013-12-17', '2023-06-17', '2023-03-04'),
    (g, 'Gael Pires', 'lobinho', lobos, null, 'definitivo', '2018-03-19', '2026-06-13', '2026-03-07'),
    (g, 'Helena Duarte', 'lobinho', lobos, null, 'definitivo', '2017-07-07', '2025-08-16', '2025-03-08'),
    (g, 'Iara Mendes', 'lobinho', lobos, null, 'definitivo', '2018-11-02', '2026-08-15', '2026-03-07'),
    (g, 'Joana Teles', 'senior', senior, null, 'definitivo', '2011-04-28', '2020-08-15', '2020-03-07'),
    (g, 'Kauã Rezende', 'senior', senior, null, 'definitivo', '2011-09-15', '2021-08-14', '2021-03-06');
  insert into public.associate_movements(group_id, associate_id, movement_date, kind)
    select g, id, joined_on, 'entrada' from public.associates a where group_id = g
      and not exists (select 1 from public.associate_movements x where x.associate_id = a.id);
  delete from public.associate_life_periods where group_id = g;
  insert into public.associate_life_periods(group_id, associate_id, branch, started_on, ended_on, place)
    select g, a.id, p.branch::public.scout_branch, p.f::date, p.t::date, null
    from (values ('Alice Moreira', 'lobinho', '2022-03-05', '2025-03-01'), ('Alice Moreira', 'escoteiro', '2025-03-02', null),
      ('Bento Carvalho', 'lobinho', '2023-03-04', '2025-02-28'), ('Bento Carvalho', 'escoteiro', '2025-03-01', null),
      ('Clara Siqueira', 'lobinho', '2022-03-05', '2024-08-31'), ('Clara Siqueira', 'escoteiro', '2024-09-01', null),
      ('Davi Lacerda', 'escoteiro', '2025-03-08', null), ('Elisa Fontes', 'escoteiro', '2024-03-02', null),
      ('Felipe Bastos', 'escoteiro', '2023-03-04', null), ('Gael Pires', 'lobinho', '2026-03-07', null),
      ('Helena Duarte', 'lobinho', '2025-03-08', null), ('Iara Mendes', 'lobinho', '2026-03-07', null),
      ('Joana Teles', 'lobinho', '2020-03-07', '2021-12-31'), ('Joana Teles', 'escoteiro', '2022-01-01', '2026-02-28'),
      ('Joana Teles', 'senior', '2026-03-01', null), ('Kauã Rezende', 'escoteiro', '2021-03-06', '2026-07-31'),
      ('Kauã Rezende', 'senior', '2026-08-01', null)) p(name, branch, f, t)
    join public.associates a on a.group_id = g and a.name = p.name;

  -- Controle de dados: a maioria em dia, algumas pendências
  perform public.control_items_seed(g);
  insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, value_year, updated_at)
    select g, a.id, i.id, case when i.value_kind in ('situacao', 'data_etapa') and (length(a.name) * 7 + i.position * 5) % 23 = 0 then 'pendente' else 'ok' end::public.control_status,
      case when i.value_kind = 'ano' then null else date '2027-03-06' end,
      case when i.name = 'Ficha médica impressa' then date '2028-03-06' when i.value_kind = 'data' then date '2027-12-31' end,
      case when i.value_kind = 'ano' then 2027 end, '2027-03-06 15:00-03'
    from public.associates a join public.control_items i on i.group_id = g
    join public.control_item_audiences x on x.item_id = i.id and x.audience = 'jovem'
    where a.group_id = g and a.branch <> 'adulto' and i.value_kind <> 'data_registro'
    on conflict do nothing;
  update public.control_statuses s set status = 'ok', status_date = '2025-11-08', valid_until = '2026-11-08' from public.control_items i, public.associates a
    where i.id = s.item_id and a.id = s.associate_id and i.name = 'Ficha médica impressa' and a.name in ('Bento Carvalho', 'Helena Duarte');

  -- Frequência: sábados de março e abril
  insert into public.attendance_periods(group_id, year, starts_on, ends_on) values (g, 2027, '2027-03-06', '2027-12-11')
    on conflict (group_id, year) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on;
  insert into public.attendance_youth_marks(group_id, associate_id, section_id, day, mark)
    select g, a.id, a.section_id, d::date,
      case when a.name = 'Felipe Bastos' and d >= '2027-03-27' then 'f'
        when a.name = 'Clara Siqueira' and d = '2027-03-20' then 'fj' when a.name = 'Iara Mendes' and d = '2027-04-03' then 'averiguar'
        when a.name = 'Davi Lacerda' and d = '2027-03-06' then 'na' when (length(a.name) + extract(day from d)::int) % 8 = 0 then 'f' else 'ok' end
    from public.associates a, generate_series(timestamp '2027-03-06', timestamp '2027-04-10', interval '7 days') d
    where a.group_id = g and a.branch <> 'adulto' and not (a.section_id = senior and d = '2027-03-27');
  insert into public.attendance_section_off(group_id, section_id, day) values (g, senior, '2027-03-27');
  for r in select * from (values (date '2027-02-20', 'Indaba'), (date '2027-03-13', 'Reunião de adultos'), (date '2027-04-10', 'Mutirão')) s(day, label) loop
    insert into public.attendance_sessions(group_id, day, label) values (g, r.day, r.label) returning id into e;
    insert into public.attendance_adult_marks(group_id, session_id, associate_id, mark)
      select g, e, x, case when x = rafael and r.label = 'Indaba' then 'nao' when x = otavio and r.label = 'Reunião de adultos' then 'na' else 'sim' end
      from unnest(array[marina, rafael, beatriz, otavio]) x where not (r.label = 'Mutirão' and x in (rafael, otavio));
  end loop;

  -- Plano de formação
  select id into plan from public.task_plans where group_id = g and year = 2027;
  select id into org from public.task_organizers where group_id = g and short = 'Cursos';
  insert into public.training_profiles(associate_id, group_id, advisor_id) values (beatriz, g, null), (marina, g, beatriz), (rafael, g, marina), (otavio, g, marina)
    on conflict (associate_id) do update set advisor_id = excluded.advisor_id;
  insert into public.training_lines(associate_id, group_id, line, branch, completed, course) values
    (beatriz, g, 'dirigente', null, 3, 0), (marina, g, 'escotista', 'escoteiro', 2, 3), (rafael, g, 'escotista', 'lobinho', 1, 2), (otavio, g, 'escotista', 'senior', 0, 1);
  insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, ends_on, registration_until, location) values
    (g, plan, org, 'Curso Intermediário Escotista', '2027-06-12', '2027-06-13', '2027-05-20', 'Campo-Escola') returning id into ev;
  insert into public.training_needs(associate_id, group_id, line, branch, level) values (rafael, g, 'escotista', 'lobinho', 2), (marina, g, 'escotista', 'escoteiro', 3);
  insert into public.training_needs(associate_id, group_id, level) values (otavio, g, 1);
  insert into public.training_needs(associate_id, group_id, line, branch, level, position) values (otavio, g, 'escotista', 'senior', 2, 1) returning id into need;
  insert into public.training_need_events(need_id, event_id, associate_id, group_id, position) values (need, ev, otavio, g, 0);
  insert into public.training_participations(event_id, associate_id, group_id, status) values (ev, otavio, g, 'inscrito') on conflict do nothing;

  -- previsão de presença das próximas atividades: falta a resposta de Marina na segunda
  insert into public.attendance_sessions(group_id, day, label) values (g, '2027-04-24', 'Reunião de adultos') returning id into e;
  insert into public.attendance_adult_forecasts(session_id, associate_id, mark, note)
    select e, id, case when name = 'Rafael Nunes' then 'nao' else 'sim' end, case when name = 'Otávio Ramos' then 'Chego às 15h' end
    from public.associates where group_id = g and name in ('Beatriz Lemos', 'Rafael Nunes', 'Marina Prado', 'Otávio Ramos');
  insert into public.attendance_sessions(group_id, day, label) values (g, '2027-05-08', 'Mutirão da sede') returning id into e;
  insert into public.attendance_adult_forecasts(session_id, associate_id, mark)
    select e, id, 'sim' from public.associates where group_id = g and name in ('Beatriz Lemos', 'Rafael Nunes');

  -- quem saiu em março, com acessos a remover
  insert into public.associates(group_id, name, branch, registration, joined_on, birth_date, active) values
    (g, 'Sandro Vilar', 'adulto', 'definitivo', '2023-03-04', '1986-07-19', false) returning id into e;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason) values
    (g, e, '2023-03-04', 'entrada', null), (g, e, '2027-03-31', 'saida', 'Mudou de cidade');
  update public.control_items set removal_hint = 'Tirar da pasta compartilhada do grupo', removal_url = 'https://example.org/pasta'
    where group_id = g and name = 'Google Drive';
  update public.control_items set removal_hint = 'Um administrador do grupo de mensagens remove a pessoa' where group_id = g and name = 'WhatsApp GEAS Brothers';
  insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, updated_at)
    select g, e, id, 'a_remover', '2027-03-31', '2027-03-31 15:00-03' from public.control_items
    where group_id = g and name in ('Google Drive', 'Login no Paxtu', 'WhatsApp GEAS Brothers') on conflict do nothing;

  -- a revisar e a confirmar: um evento que passou, uma ação e um evento gravados por Colaborador
  insert into public.task_events(group_id, plan_id, organizer_id, title, starts_on, color, review_status) values
    (g, plan, (select id from public.task_organizers where group_id = g and short = 'GEAS'), 'Caminhada ecológica', '2027-03-20', 'verde', 'revisado');
  insert into public.tasks(group_id, plan_id, kind, cadence, title, due_on, due_kind, review_status, created_by)
    select g, plan, 'mes', 'unica', 'Renovar o seguro da sede', '2027-06-30', 'mes', 'para_revisar', id from auth.users where email = 'chefe@example.org' returning id into e;
  insert into public.task_responsibles(task_id, group_id, area_id) select e, g, id from public.task_areas where group_id = g and short = 'DF';

  -- ================================================================ Financeiro
  select id into pix from public.payment_methods where group_id = g and name = 'PIX';
  select id into cat_mens from public.categories where group_id = g and code = '1.1';
  conta := public.create_account(g, 'Banco Exemplo', 'corrente', null, null, null, 125000, '2027-02-28', null);
  perform public.set_fee_settings(g, 'dia_fixo', 10, cat_mens);
  perform public.set_fee_year_settings(g, 2027, 4500, null, null);
  -- março pago por quase todos; abril em parte
  for r in select a.id, a.name, row_number() over (order by a.name) n from public.associates a where a.group_id = g and a.branch <> 'adulto' loop
    for m in 3..4 loop
      continue when (m = 3 and r.n in (6)) or (m = 4 and r.n in (2, 6, 8, 10));
      e := public.create_ledger_entry(g, make_date(2027, m, 1 + r.n::int), 'Família ' || split_part(r.name, ' ', 2), pix, null, false, 4500,
        jsonb_build_array(jsonb_build_object('category_id', cat_mens, 'amount_cents', 4500,
          'description', 'Mensalidade de ' || case m when 3 then 'março' else 'abril' end, 'associate_id', r.id)), conta);
      -- o último de abril fica como pagamento a confirmar
      if not (m = 4 and r.n = 1) then
        select array_agg(id) into ids from public.entry_splits where entry_id = e;
        perform public.set_fee_record(r.id, 2027, m, 'pago', null, ids);
      end if;
    end loop;
  end loop;
  e := public.create_ledger_entry(g, '2027-04-03', 'Mercado Central', pix, null, false, -18640, jsonb_build_array(jsonb_build_object(
    'category_id', (select id from public.categories where group_id = g and code = '2.2.10'), 'amount_cents', -18640, 'description', 'Lanche da atividade')), conta);
  e := public.create_ledger_entry(g, '2027-04-12', 'Papelaria Aurora', pix, null, false, -4290, jsonb_build_array(jsonb_build_object(
    'category_id', (select id from public.categories where group_id = g and code = '2.1.10'), 'amount_cents', -4290, 'description', 'Canetas e fichas')), conta);
  -- dívidas e uma doação sem recibo
  insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, created_by)
    select g, a.id, d.day, d.cents, d.text, (select id from public.categories where group_id = g and code = d.code), u
    from (values ('Bento Carvalho', date '2027-03-20', 6000, 'Inscrição no acampamento', '1.6.1'), ('Bento Carvalho', date '2027-04-03', 3500, 'Lenço', '1.7.4'),
      ('Elisa Fontes', date '2027-03-20', 6000, 'Inscrição no acampamento', '1.6.1')) d(name, day, cents, text, code)
    join public.associates a on a.group_id = g and a.name = d.name;
  e := public.create_ledger_entry(g, '2027-03-18', 'Irene Machado', pix, null, false, 20000, jsonb_build_array(jsonb_build_object(
    'category_id', (select id from public.categories where group_id = g and code = '1.8'), 'amount_cents', 20000, 'description', 'Doação para o acampamento')));
  -- assinatura inventada (um rabisco), sem a qual não se emite recibo de doação
  insert into public.donation_signatures(group_id, president_name, president_cpf, png)
    values (g, 'Beatriz Lemos', '11144477735', decode('iVBORw0KGgoAAAANSUhEUgAAAKAAAAAoAgMAAAAEQhkLAAAADFBMVEVMaXEhITMhITIhITIc+0iiAAAABHRSTlMA9UygioZ0QAAAAAlwSFlzAAALEwAACxMBAJqcGAAAAVJJREFUOI3NVDFuhDAQHIyQ4kjuotwLKFM6tDwhDTkKFPkJlFfyiNNdkzb/4BEhScFDUkb2Gvti4LCUJlPcWetZdmYZAfwjsO9IYl51ccTPNxXFS+v0KYooFJooYt7heOX61hk4AcU6jw3P07EB8ivz9oO1qp1k6/sZOl7TiSuA92s8XgMfdBQ9kJRWEGaTFSDtEUCifNNvnH31XutsqZyFWlnjH6N3yOyrKQIeeOtvjSdLPIbEvHcUmvpF9Tok7ny/3g4wmkJqpXqMzgYy8/BXUlQGPBsr8+JoSXfLprny9dMFsQgn204ziaL4uGy6sApap99U2Mz0O/3pC1F6uUlo2nWeAEkqMv0jZqanTtnBxldovgwnY9qCODxMoezdApbAqsrmSgdy7sVDvlyoMUnZgk4SJWULI4V5GzukkZ+LXsZ9qXi1j+IBwyGSeBPJ+wt+AF+aO5G5GO2rAAAAAElFTkSuQmCC', 'base64'));
  -- extrato de abril: pares a sugerir, uma linha sem lançamento e um valor diferente
  perform public.import_statement_lines(conta, null, '{}'::jsonb, 'extrato-abril.ofx', '2027-04-01', '2027-04-13', 170000, 172780, (
    select jsonb_agg(jsonb_build_object('date', l.entry_date, 'amountCents', l.total_cents, 'description', 'PIX ' || upper(l.name), 'externalId', 'A' || l.id) order by l.entry_date)
      from public.ledger_entries l where l.group_id = g and l.entry_date between '2027-04-01' and '2027-04-11')
    || '[{"date":"2027-04-12","amountCents":-1290,"description":"TARIFA MENSAL","externalId":"T1"},{"date":"2027-04-13","amountCents":-4290,"description":"COMPRA CARTAO PAPELARIA","externalId":"T2"}]'::jsonb);

  -- ================================================================ Inventário
  loc := public.inventory_save_location(g, null, null, 'Depósito', 'Material de campo');
  perform public.inventory_save_location(g, null, loc, 'Prateleira A', null);
  perform public.inventory_save_location(g, null, loc, 'Prateleira B', null);
  perform public.inventory_save_location(g, null, null, 'Sala dos chefes', null);
  fam := public.inventory_save_family(g, null, 'Cozinha', '002');
  mat := public.inventory_save_material(g, null, fam, 'Cartucho de gás', 'lot', true, 6, 'Para fogareiro');
  perform public.inventory_add_lot(mat, (select id from public.inventory_locations where group_id = g and name = 'Prateleira A'), 12, 'novo', 1890, '2028-06-30', '2026-11-20', 'compra', null, null, null);
  mat := public.inventory_save_material(g, null, fam, 'Panela grande', 'lot', false, null, null);
  perform public.inventory_add_lot(mat, (select id from public.inventory_locations where group_id = g and name = 'Prateleira B'), 4, 'bom', 8900, null, '2024-05-10', 'compra', null, null, null);
  fam := public.inventory_save_family(g, null, 'Acampamento', '001');
  mat := public.inventory_save_material(g, null, fam, 'Barraca para 4 pessoas', 'unit', false, 4, null);
  for m in 1..4 loop
    perform public.inventory_add_unit(mat, loc, 'GEAS-001-000' || m, null, null, case m when 3 then 'manutencao' else 'bom' end::public.inventory_condition, 45000, '2025-02-10', 'compra', null, null, null);
  end loop;
  mat := public.inventory_save_material(g, null, public.inventory_save_family(g, null, 'Lojinha', '003'), 'Lenço do grupo', 'lot', false, null, null);
  perform public.inventory_add_lot(mat, (select id from public.inventory_locations where group_id = g and name = 'Sala dos chefes'), 20, 'novo', 1800, null, '2027-02-15', 'compra', null, null, null, null, true, 3500);
end $$;
