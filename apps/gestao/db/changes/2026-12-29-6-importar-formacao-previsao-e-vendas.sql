-- Importar e exportar: plano de formação (formacao.csv, formacao-necessidades.csv, formacao-cursos.csv), previsão de
-- presença com o vínculo dos lançamentos com eventos (frequencia-previsao.csv) e itens vendidos da Lojinha
-- (lojinha-vendas.csv). O app anterior continua funcionando.
begin;

DROP TRIGGER IF EXISTS training_needs_00_import_id ON public.training_needs;
CREATE TRIGGER training_needs_00_import_id BEFORE INSERT ON public.training_needs FOR EACH ROW EXECUTE FUNCTION public.import_preset_id();

CREATE OR REPLACE FUNCTION public.training_participation_set(p_event_id uuid, p_associate_id uuid, p_status text, p_reason text, p_funded boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.task_events%rowtype; old public.training_participations%rowtype; why text := nullif(trim(coalesce(p_reason, '')), '');
  -- Importação: o registro volta como estava, mesmo de quem já saiu da lista do evento ou que é só "previsto".
  restoring boolean := coalesce(current_setting('geas.importing', true), '') = 'on';
begin
  e := public.training_course_event(p_event_id);
  if e.id is null or not public.has_permission(e.group_id, 'formacao:editar') then raise exception 'sem_permissao_formacao'; end if;
  if p_status is null or p_status <> all (array['previsto', 'inscrito', 'realizado', 'nao_realizado']) then
    raise exception 'situacao_de_curso_invalida';
  end if;
  if p_status <> 'nao_realizado' then why := null;
  elsif why is null or char_length(why) > 300 then raise exception 'informe_por_que_nao_realizou';
  end if;
  select * into old from public.training_participations where event_id = e.id and associate_id = p_associate_id for update;
  if old.event_id is null and not restoring and not exists (
    select 1 from public.task_people p join public.tasks t on t.id = p.task_id
    join public.associates a on a.id = p.associate_id and a.deletion_due_on is null
    where t.event_id = e.id and t.kind = 'evento' and p.associate_id = p_associate_id
  ) and not exists (
    select 1 from public.training_need_events x join public.associates a on a.id = x.associate_id and a.deletion_due_on is null
    where x.event_id = e.id and x.associate_id = p_associate_id
  ) then
    raise exception 'pessoa_fora_do_curso';
  end if;
  if (old.event_id is not null or not restoring)
    and coalesce(old.status, 'previsto') = p_status and old.reason is not distinct from why and coalesce(old.funded, false) = coalesce(p_funded, false) then
    return;
  end if;
  insert into public.training_participations(event_id, associate_id, group_id, status, reason, funded, updated_by)
  values (e.id, p_associate_id, e.group_id, p_status, why, coalesce(p_funded, false), auth.uid())
  on conflict (event_id, associate_id) do update
    set status = excluded.status, reason = excluded.reason, funded = excluded.funded, updated_by = excluded.updated_by, updated_at = now();
  perform public.training_audit(e.group_id, 'training.participation_set', 'associate', p_associate_id, jsonb_build_object(
    'course', e.title,
    'before', jsonb_build_object('training_status', coalesce(old.status, 'previsto'), 'reason', old.reason, 'funded', coalesce(old.funded, false)),
    'after', jsonb_build_object('training_status', p_status, 'reason', why, 'funded', coalesce(p_funded, false))));
end;
$$;

-- Previsão de presença para exportar e comparar: todo lançamento (com o evento ligado) e as respostas.
CREATE OR REPLACE FUNCTION public.attendance_forecast_export(p_group_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case when public.is_group_member(p_group_id) then jsonb_build_object(
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'label', s.label, 'eventId', s.event_id,
        'event', e.title) order by s.day nulls last, s.position, e.title, s.id)
      from public.attendance_sessions s left join public.task_events e on e.id = s.event_id where s.group_id = p_group_id), '[]'::jsonb),
    'responses', coalesce((select jsonb_agg(jsonb_build_object('sessionId', f.session_id, 'associateId', f.associate_id, 'mark', f.mark,
        'note', f.note, 'stale', f.review_status = 'para_revisar'))
      from public.attendance_adult_forecasts f join public.attendance_sessions s on s.id = f.session_id
      join public.associates a on a.id = f.associate_id and a.deletion_due_on is null where s.group_id = p_group_id), '[]'::jsonb)
  ) end;
$$;
REVOKE ALL ON FUNCTION public.attendance_forecast_export(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.attendance_forecast_export(p_group_id uuid) TO authenticated;

-- frequencia-previsao.csv: acha o lançamento pelo evento ou por data + rótulo (cria e liga ao evento o que falta) e
-- grava as respostas; nunca apaga. Vem depois dos eventos.
CREATE OR REPLACE FUNCTION public.import_attendance_forecast(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb; v_event uuid; v_day date; v_label text; v_session uuid; v_person uuid; v_note text;
  linked int := 0; answers int := 0;
begin
  if not public.can_import_associates(p_group_id) or not public.has_permission(p_group_id, 'presenca:responder-por-outros') then
    raise exception 'sem_permissao_previsao';
  end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_event := nullif(r->>'eventId', '')::uuid;
      v_day := nullif(r->>'date', '')::date;
      v_label := nullif(upper(trim(coalesce(r->>'label', ''))), '');
      v_session := null;
      if v_event is not null then
        select id into v_session from public.attendance_sessions where group_id = p_group_id and event_id = v_event;
      elsif v_day is null then
        raise exception 'informe_a_data';
      end if;
      if v_session is null and v_day is not null then
        select s.id into v_session from public.attendance_sessions s
          where s.group_id = p_group_id and s.day = v_day and (v_event is null or s.event_id is null)
            and lower(coalesce(s.label, '')) = lower(coalesce(v_label, ''))
          order by s.position limit 1;
        if v_session is null then v_session := public.attendance_session_save(p_group_id, null, v_day, v_label); end if;
      end if;
      if v_event is not null and not exists (select 1 from public.attendance_sessions where id = v_session and event_id = v_event) then
        v_session := public.attendance_session_link(p_group_id, v_event, v_session);
        -- sem rótulo, a ligação põe o nome do evento: vale o do arquivo
        perform public.attendance_session_save(p_group_id, v_session, null, v_label);
        linked := linked + 1;
      end if;
      if nullif(r->>'mark', '') is not null then
        if r->>'mark' not in ('sim', 'nao', 'na') then raise exception 'resposta_de_previsao_invalida'; end if;
        v_note := nullif(trim(coalesce(r->>'note', '')), '');
        if char_length(v_note) > 500 then raise exception 'resposta_de_previsao_invalida'; end if;
        v_person := public.import_cited_associate(p_group_id, r);
        if not exists (select 1 from public.associates where id = v_person and branch = 'adulto') then raise exception 'previsao_so_de_adultos'; end if;
        insert into public.attendance_adult_forecasts as f (session_id, associate_id, mark, note, review_status)
        values (v_session, v_person, r->>'mark', v_note, case when (r->>'stale')::boolean then 'para_revisar' else 'revisado' end)
        on conflict (session_id, associate_id) do update
          set mark = excluded.mark, note = coalesce(excluded.note, f.note),
            review_status = case when r ? 'stale' then excluded.review_status else f.review_status end;
        answers := answers + 1;
      end if;
    exception when others then
      raise exception '%', public.err('frequencia_previsao_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('eventos', linked, 'respostas', answers);
end;
$$;
REVOKE ALL ON FUNCTION public.import_attendance_forecast(p_group_id uuid, p_rows jsonb) FROM PUBLIC;

-- Situação ou necessidades atuais do adulto no formato de `training_adult_save` (uso interno da importação).
CREATE OR REPLACE FUNCTION public.import_training_current(p_associate_id uuid, p_part text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_part
    when 'lines' then coalesce((select jsonb_agg(jsonb_build_object('line', l.line, 'branch', l.branch, 'completed', l.completed,
        'course', l.course) order by l.position) from public.training_lines l where l.associate_id = p_associate_id), '[]'::jsonb)
    else coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'line', n.line, 'branch', n.branch, 'level', n.level, 'title', n.title,
        'done', n.done, 'done_on', n.done_on, 'month', n.month) order by n.position)
      from public.training_needs n where n.associate_id = p_associate_id), '[]'::jsonb)
  end;
$$;
REVOKE ALL ON FUNCTION public.import_training_current(p_associate_id uuid, p_part text) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.import_training_guard(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.can_import_associates(p_group_id) or not public.has_permission(p_group_id, 'formacao:editar') then
    raise exception 'sem_permissao_formacao';
  end if;
end;
$$;
REVOKE ALL ON FUNCTION public.import_training_guard(p_group_id uuid) FROM PUBLIC;

-- formacao.csv: um adulto por item; o que não vem (APF, observação, linhas) fica como está.
CREATE OR REPLACE FUNCTION public.import_training(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; v_person uuid; v_advisor uuid; v_notes text; done int := 0;
begin
  perform public.import_training_guard(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_person := public.import_cited_associate(p_group_id, r);
      select p.advisor_id, p.notes into v_advisor, v_notes from public.training_profiles p where p.associate_id = v_person;
      if r ? 'advisor' then v_advisor := public.import_cited_associate(p_group_id, r->'advisor'); end if;
      perform public.training_adult_save(v_person, v_advisor, coalesce(nullif(r->>'notes', ''), v_notes),
        coalesce(r->'lines', public.import_training_current(v_person, 'lines')), public.import_training_current(v_person, 'needs'));
      done := done + 1;
    exception when others then
      raise exception '%', public.err('formacao_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('adultos', done);
end;
$$;
REVOKE ALL ON FUNCTION public.import_training(p_group_id uuid, p_rows jsonb) FROM PUBLIC;

-- formacao-necessidades.csv: a lista de cada adulto substitui a que ele tem, na ordem do arquivo e com os ids dele.
CREATE OR REPLACE FUNCTION public.import_training_needs(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; v_person uuid; profile public.training_profiles%rowtype; done int := 0;
begin
  perform public.import_training_guard(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_person := public.import_cited_associate(p_group_id, r);
      if exists (select 1 from jsonb_array_elements(r->'needs') x join public.training_needs n on n.id::text = x->>'id'
          where n.associate_id <> v_person) then
        raise exception 'necessidade_de_outra_pessoa';
      end if;
      profile := null;
      select * into profile from public.training_profiles p where p.associate_id = v_person;
      -- ids das que ainda não existem, na ordem em que training_adult_save as cria
      perform set_config('geas.import_id.training_needs', coalesce((
        select string_agg(coalesce(nullif(x.v->>'id', ''), '-'), ',' order by x.o)
        from jsonb_array_elements(r->'needs') with ordinality x(v, o)
        where not exists (select 1 from public.training_needs n where n.id::text = x.v->>'id')), ''), true);
      perform public.training_adult_save(v_person, profile.advisor_id, profile.notes,
        public.import_training_current(v_person, 'lines'), r->'needs');
      perform set_config('geas.import_id.training_needs', '', true);
      update public.training_need_events e set reviewed = x.reviewed
      from (select (n.o - 1)::int as position, (ev.value)::uuid as event_id,
          coalesce(n.v->'reviewed', '[]'::jsonb) ? ev.value as reviewed
        from jsonb_array_elements(r->'needs') with ordinality n(v, o)
        cross join lateral jsonb_array_elements_text(coalesce(n.v->'events', '[]'::jsonb)) ev) x
      join public.training_needs t on t.associate_id = v_person and t.position = x.position
      where e.need_id = t.id and e.event_id = x.event_id and e.reviewed <> x.reviewed;
      done := done + jsonb_array_length(r->'needs');
    exception when others then
      raise exception '%', public.err('formacao_necessidades_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('necessidades', done);
end;
$$;
REVOKE ALL ON FUNCTION public.import_training_needs(p_group_id uuid, p_rows jsonb) FROM PUBLIC;

-- formacao-cursos.csv: valor do curso e situação de cada pessoa nele. O curso é um evento de órgão de cursos.
CREATE OR REPLACE FUNCTION public.import_training_courses(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; e public.task_events%rowtype; prices int := 0; people int := 0;
begin
  perform public.import_training_guard(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      e := public.training_course_event((r->>'eventId')::uuid);
      if e.id is null or e.group_id <> p_group_id then raise exception 'curso_de_formacao_nao_encontrado'; end if;
      if r ? 'price' then
        perform public.training_course_price_set(e.id, (r->>'price')::integer);
        prices := prices + 1;
      end if;
      if r ? 'status' then
        perform public.training_participation_set(e.id, public.import_cited_associate(p_group_id, r), r->>'status', r->>'reason',
          (r->>'funded')::boolean);
        people := people + 1;
      end if;
    exception when others then
      raise exception '%', public.err('formacao_cursos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('valores', prices, 'pessoas', people);
end;
$$;
REVOKE ALL ON FUNCTION public.import_training_courses(p_group_id uuid, p_rows jsonb) FROM PUBLIC;

-- Rateios de um lançamento na ordem de lancamentos.csv (o id do rateio não vai no arquivo).
CREATE OR REPLACE FUNCTION public.entry_splits_in_order(p_entry_id uuid) RETURNS TABLE(id uuid, place integer)
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select s.id, row_number() over (order by public.category_code_key(c.code), s.amount_cents desc, s.description, s.associate_id, s.created_at, s.id)::int
  from public.entry_splits s join public.categories c on c.id = s.category_id where s.entry_id = p_entry_id;
$$;
REVOKE ALL ON FUNCTION public.entry_splits_in_order(p_entry_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.entry_splits_in_order(p_entry_id uuid) TO authenticated;

-- lojinha-vendas.csv: itens vendidos nos lançamentos e nas dívidas que ainda não têm nenhum. Não dá baixa: o saldo do
-- inventário exportado já está sem eles. O lote esgotado não vai em inventario-lotes.csv e volta aqui com saldo 0.
CREATE OR REPLACE FUNCTION public.import_sale_items(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb; v_entry uuid; v_debt uuid; v_split uuid; v_category uuid; v_material uuid; v_location uuid; v_lot uuid;
  owners uuid[] := '{}'; sale record; done int := 0; last_line text;
begin
  perform public.import_ledger_entries_guard(p_group_id);
  if not public.has_permission(p_group_id, 'inventario:ver') then raise exception 'sem_permissao_para_importar_no_inventario'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      last_line := r->>'line';
      v_entry := nullif(r->>'entryId', '')::uuid;
      v_debt := nullif(r->>'debtId', '')::uuid;
      v_split := null;
      if (v_entry is null) = (v_debt is null) then raise exception 'informe_o_lancamento_ou_a_divida'; end if;
      if v_entry is not null then
        if not exists (select 1 from public.ledger_entries where id = v_entry and group_id = p_group_id) then raise exception 'lancamento_nao_encontrado'; end if;
        select s.id, s.category_id into v_split, v_category from public.entry_splits_in_order(v_entry) o join public.entry_splits s on s.id = o.id
        where o.place = coalesce((r->>'split')::int, 1);
        if v_split is null then raise exception 'rateio_nao_encontrado'; end if;
      else
        select category_id into v_category from public.debts where id = v_debt and group_id = p_group_id;
        if v_category is null then raise exception 'divida_nao_encontrada'; end if;
      end if;
      if not public.category_sells_items(v_category) then raise exception 'a_rubrica_nao_vende_itens'; end if;
      if not coalesce(v_entry, v_debt) = any(owners) then
        if exists (select 1 from public.entry_sale_items where entry_id = v_entry or debt_id = v_debt) then raise exception 'venda_ja_tem_itens'; end if;
        owners := owners || coalesce(v_entry, v_debt);
      end if;
      select id into v_material from public.inventory_materials
      where group_id = p_group_id and tracking = 'lot' and public.import_name_key(name) = public.import_name_key(r->>'material');
      if v_material is null then raise exception '%', public.err('material_nao_encontrado_no_inventario', jsonb_build_array(r->>'material')); end if;
      v_location := public.import_inventory_location(p_group_id, r->>'location');
      select l.id into v_lot from public.inventory_lots l
      where l.group_id = p_group_id and l.material_id = v_material and l.location_id = v_location
        and coalesce(l.variant, '') = coalesce(r->>'variant', '')
        and (not r ? 'condition' or l.condition::text = r->>'condition')
        and (not r ? 'expires' or l.expires_on = (r->>'expires')::date)
        and (not r ? 'unitValue' or l.unit_value_cents = (r->>'unitValue')::bigint)
      order by l.for_sale desc, l.quantity desc, l.created_at, l.id limit 1;
      if v_lot is null then
        insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition, expires_on, unit_value_cents, variant, for_sale, sale_price_cents)
        values (p_group_id, v_material, v_location, 0, (r->>'condition')::public.inventory_condition, (r->>'expires')::date,
          (r->>'unitValue')::bigint, nullif(r->>'variant', ''), true, (r->>'price')::bigint)
        returning id into v_lot;
      end if;
      insert into public.entry_sale_items(group_id, entry_id, split_id, debt_id, material_id, lot_id, quantity, unit_price_cents, position)
      values (p_group_id, v_entry, v_split, v_debt, v_material, v_lot, (r->>'quantity')::int, (r->>'price')::bigint,
        (select count(*) from public.entry_sale_items where split_id = v_split or debt_id = v_debt));
      done := done + 1;
    exception when others then
      raise exception '%', public.err('lojinha_vendas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  begin
    -- A mesma conta das telas: os itens somam o recebido e o a pagar na rubrica.
    for sale in
      select c.name, x.items, coalesce(x.received, 0) as received, coalesce(x.owed, 0) as owed from (
        select s.category_id, sum(i.quantity * i.unit_price_cents)::bigint as items,
          (select sum(amount_cents) from public.entry_splits where entry_id = i.entry_id and category_id = s.category_id)::bigint as received,
          (select sum(amount_cents) from public.debts where origin_entry_id = i.entry_id and category_id = s.category_id)::bigint as owed
        from public.entry_sale_items i join public.entry_splits s on s.id = i.split_id where i.entry_id = any(owners) group by i.entry_id, s.category_id
        union all
        select d.category_id, sum(i.quantity * i.unit_price_cents)::bigint, 0, d.amount_cents
        from public.entry_sale_items i join public.debts d on d.id = i.debt_id where d.id = any(owners) group by d.id
      ) x join public.categories c on c.id = x.category_id
      where x.items <> coalesce(x.received, 0) + coalesce(x.owed, 0) limit 1
    loop
      raise exception '%', public.err('os_itens_vendidos_de_somam_r_recebido_r_a_pagar_r', jsonb_build_array(sale.name, public.brl(sale.items), public.brl(sale.received), public.brl(sale.owed)));
    end loop;
  exception when others then
    raise exception '%', public.err('lojinha_vendas_csv_linha', jsonb_build_array(last_line, sqlerrm));
  end;
  insert into public.entry_sale_draws(group_id, entry_id, debt_id, material_id, lot_id, quantity)
  select p_group_id, i.entry_id, i.debt_id, i.material_id, i.lot_id, sum(i.quantity)::int
  from public.entry_sale_items i where i.entry_id = any(owners) or i.debt_id = any(owners)
  group by i.entry_id, i.debt_id, i.material_id, i.lot_id;
  update public.debts d set origin = 'venda'
  where (d.id = any(owners) or exists (select 1 from public.entry_sale_items i join public.entry_splits s on s.id = i.split_id
    where i.entry_id = d.origin_entry_id and i.entry_id = any(owners) and s.category_id = d.category_id)) and d.origin <> 'venda';
  return jsonb_build_object('itens', done);
end;
$$;
REVOKE ALL ON FUNCTION public.import_sale_items(p_group_id uuid, p_rows jsonb) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.import_batch(p_group_id uuid, p_files jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  f jsonb;
  kind text;
  rows jsonb;
  result jsonb := '{}'::jsonb;
  done jsonb;
begin
  if not public.has_permission(p_group_id, 'dados:importar') then raise exception 'sem_permissao_para_importar_dados'; end if;
  if p_files is null or jsonb_typeof(p_files) <> 'array' or jsonb_array_length(p_files) = 0 then raise exception 'nada_para_importar'; end if;
  -- A carga do inventário limpa uma vez por envio (import_inventory_wipe).
  perform set_config('geas.inventory_wiped', '', true);
  perform set_config('geas.import_inactive', '', true);
  -- Durante o envio, regras novas não barram dados antigos que voltam como estavam (control_status_check).
  perform set_config('geas.importing', 'on', true);
  for f in select value from jsonb_array_elements(p_files) loop
    kind := f->>'kind';
    rows := coalesce(f->'rows', '[]'::jsonb);
    if jsonb_typeof(rows) <> 'array' then raise exception '%', public.err('linhas_invalidas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) > 50000 then raise exception '%', public.err('csv_no_maximo_50_000_linhas', jsonb_build_array(kind)); end if;
    if jsonb_array_length(rows) = 0 then continue; end if;
    if kind in ('acoes', 'acoes-responsaveis') then rows := public.import_task_new_areas(p_group_id, rows); end if;
    if kind in ('acoes-eventos', 'acoes') then perform public.import_task_plans(p_group_id, rows); end if;
    done := case kind
      when 'secoes' then public.import_sections(p_group_id, rows)
      when 'itens-controle' then public.import_control_items(p_group_id, rows)
      when 'pessoas' then public.import_people(p_group_id, rows)
      when 'movimentacoes' then public.import_movements(p_group_id, rows)
      when 'funcoes' then public.import_functions(p_group_id, rows)
      when 'responsaveis' then public.import_relatives(p_group_id, rows)
      when 'controle' then public.import_controls(p_group_id, rows)
      when 'vida-escoteira' then public.import_life(p_group_id, rows)
      when 'frequencia-jovens' then public.import_attendance_youth(p_group_id, rows)
      when 'frequencia-adultos' then public.import_attendance_adult(p_group_id, rows)
      when 'frequencia-config' then public.import_attendance_config(p_group_id, rows)
      when 'inventario-familias' then public.import_inventory_families(p_group_id, rows)
      when 'inventario-divisoes' then public.import_inventory_divisions(p_group_id, rows)
      when 'inventario-lotes' then public.import_inventory_lots(p_group_id, rows)
      when 'inventario-pecas' then public.import_inventory_units(p_group_id, rows)
      when 'rubricas' then public.import_categories(p_group_id, rows)
      when 'contas' then public.import_accounts(p_group_id, rows)
      when 'formas-pagamento' then public.import_payment_methods(p_group_id, rows)
      when 'mensalidades-config' then public.import_fee_config(p_group_id, rows)
      when 'mensalidades-associados' then public.import_fee_people(p_group_id, rows)
      when 'mensalidades' then public.import_fee_records(p_group_id, rows)
      when 'dividas' then public.import_debts(p_group_id, rows)
      when 'lancamentos' then public.import_ledger_entries(p_group_id, rows)
      when 'lojinha-vendas' then public.import_sale_items(p_group_id, rows)
      when 'acoes-plano' then public.import_task_plan_rows(p_group_id, rows)
      when 'acoes-orgaos' then public.import_task_organizers(p_group_id, rows)
      when 'acoes-areas' then public.import_task_areas(p_group_id, rows)
      when 'acoes-espacos' then public.import_task_spaces(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      when 'acoes-acompanhamento' then public.import_task_checks(p_group_id, rows)
      when 'acoes-reservas' then public.import_task_bookings(p_group_id, rows)
      when 'frequencia-previsao' then public.import_attendance_forecast(p_group_id, rows)
      when 'formacao' then public.import_training(p_group_id, rows)
      when 'formacao-necessidades' then public.import_training_needs(p_group_id, rows)
      when 'formacao-cursos' then public.import_training_courses(p_group_id, rows)
      else null end;
    if done is null then raise exception '%', public.err('a_importacao_de_csv_nao_esta_disponivel', jsonb_build_array(kind)); end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  perform public.import_finish_inactive(p_group_id);
  perform set_config('geas.importing', '', true);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_inventory_wipe(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare app int;
begin
  -- Uma vez por envio: famílias, divisões, lotes e peças entram na mesma carga.
  if current_setting('geas.inventory_wiped', true) = 'sim' then return; end if;
  perform set_config('geas.inventory_wiped', 'sim', true);
  select count(*) into app from public.inventory_movements where group_id = p_group_id and channel <> 'importacao';
  -- Itens vendidos (lojinha-vendas.csv) apontam para os lotes, mesmo sem movimentação.
  app := app + (select count(*) from public.entry_sale_items where group_id = p_group_id);
  if app > 0 then
    raise exception '%', public.err('o_inventario_ja_tem_registros_feitos_no_app_a_carga_por_csv', jsonb_build_array(app));
  end if;
  delete from public.inventory_movements where group_id = p_group_id;
  delete from public.inventory_counts where group_id = p_group_id;
  delete from public.inventory_lots where group_id = p_group_id;
  delete from public.inventory_units where group_id = p_group_id;
  delete from public.inventory_materials where group_id = p_group_id;
  delete from public.inventory_families where group_id = p_group_id;
  while exists (select 1 from public.inventory_locations where group_id = p_group_id) loop
    delete from public.inventory_locations l where l.group_id = p_group_id
      and not exists (select 1 from public.inventory_locations c where c.parent_id = l.id);
  end loop;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_areas(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; a public.task_areas; members uuid[]; saved uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      a := null;
      if nullif(r->>'id', '') is not null then
        select * into a from public.task_areas where id = (r->>'id')::uuid and group_id = p_group_id;
      elsif r ? 'section' then
        select * into a from public.task_areas where group_id = p_group_id and section_id = public.import_task_section(p_group_id, r);
        if a.id is null then raise exception '%', public.err('a_secao_nao_tem_area', jsonb_build_array(r->>'section')); end if;
      end if;
      -- Área de seção: os membros são os escotistas dela; Diretoria e Escotistas: pelas funções (a lista do arquivo não vale).
      if a.section_id is not null then
        select coalesce(array_agg(associate_id order by position, associate_id), '{}') into members from public.task_area_members where area_id = a.id;
      elsif a.members_from is not null then
        members := '{}';
      else
        members := coalesce(array(select jsonb_array_elements_text(r->'members'))::uuid[], '{}');
      end if;
      saved := public.task_area_save_home_settings(p_group_id, a.id, r->>'name', r->>'short', nullif(r->>'color', ''), members,
        coalesce(array(select jsonb_array_elements_text(r->'directorates'))::public.directorate[], '{}'),
        coalesce(array(select jsonb_array_elements_text(r->'alerts')), '{}'));
      -- A ordem do arquivo é a ordem das áreas (a da tela e da linha do tempo).
      update public.task_areas set position = (r->>'line')::int - 2
      where id = saved and position is distinct from (r->>'line')::int - 2;
      -- Membros automáticos (seção, Diretoria, Escotistas): a coluna membros é só a ordem deles.
      if r ? 'memberOrder' then
        update public.task_areas set member_order = array(select jsonb_array_elements_text(r->'memberOrder'))::uuid[] where id = saved;
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_areas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('áreas', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_spaces(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; saved uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      saved := public.task_space_save(p_group_id, nullif(r->>'id', '')::uuid, r->>'name', (r->>'needsRequest')::boolean,
        r->>'requestUrl');
      -- A ordem do arquivo é a ordem dos espaços.
      update public.task_spaces set position = (r->>'line')::int - 2
      where id = saved and position is distinct from (r->>'line')::int - 2;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('acoes_espacos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('espaços', done);
end;
$$;

commit;
