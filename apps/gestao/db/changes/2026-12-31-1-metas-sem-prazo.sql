-- Plano de Grupo: a meta deixa de ter prazo próprio (todas são para o fim do terceiro ano do plano, ano + 2) e de ser
-- marcada como atingida ou não, e saem os resultados registrados em datas. Todas vão para o plano seguinte, com o prazo dele. As versões já guardadas ficam como
-- estão. Idempotente.
begin;

alter table public.group_plan_goals drop column if exists due_year, drop column if exists outcome;
drop function if exists public.group_plan_goal_save(uuid, uuid, text, text[], uuid, integer, text);
drop function if exists public.group_plan_goal_set_outcome(uuid, text);
drop function if exists public.group_plan_goal_result_save(uuid, date, text, text);
drop function if exists public.group_plan_goal_result_delete(uuid, date);
drop function if exists public.import_group_plan_results(uuid, jsonb);
drop table if exists public.group_plan_goal_results;

-- Plano de Grupo de um ano (o ano nasce aqui se ainda não existir), com os indicadores escolhidos (nulo = os do plano de partida que não foram aposentados). A partir de outro,
-- as metas continuam, agora para o terceiro ano deste, com a forma de verificação; o diagnóstico é feito de novo.
CREATE OR REPLACE FUNCTION public.group_plan_create(p_group_id uuid, p_start_year integer, p_copy_from uuid DEFAULT NULL::uuid, p_codes text[] DEFAULT NULL::text[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; g record; copied uuid; c text;
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  if p_start_year is null or p_start_year not between 2000 and 2100 then raise exception 'informe_o_primeiro_ano_do_plano'; end if;
  if p_copy_from is not null and not exists (select 1 from public.task_plans where id = p_copy_from and group_id = p_group_id) then
    raise exception 'plano_de_grupo_nao_encontrado';
  end if;
  select id into saved from public.task_plans where group_id = p_group_id and year = p_start_year;
  if saved is null then
    saved := public.task_plan_save(p_group_id, null, p_start_year, null, make_date(p_start_year - 1, 11, 1), null);
  elsif exists (select 1 from public.group_plan_indicators where plan_id = saved) then
    raise exception 'ja_existe_plano_de_grupo_nesse_ano';
  else
    perform public.group_plan_for_edit(saved);
  end if;
  for c in select distinct code from unnest(coalesce(p_codes, array(select o.code from public.group_plan_indicators o
    join public.group_indicators i on i.group_id = o.group_id and i.code = o.code where o.plan_id = p_copy_from and i.active))) code order by code loop
    perform public.group_plan_indicator_set(saved, c, true);
  end loop;
  if p_copy_from is not null then
    for g in select * from public.group_plan_goals where plan_id = p_copy_from order by position, id loop
      continue when not exists (select 1 from public.group_plan_goal_indicators x join public.group_plan_indicators n
        on n.plan_id = saved and n.code = x.code where x.goal_id = g.id);
      insert into public.group_plan_goals(group_id, plan_id, statement, area_id, position, verification, continues_id)
      values (p_group_id, saved, g.statement, g.area_id, g.position, g.verification, g.id) returning id into copied;
      insert into public.group_plan_goal_indicators(goal_id, plan_id, group_id, code)
      select copied, saved, p_group_id, x.code from public.group_plan_goal_indicators x
      join public.group_plan_indicators n on n.plan_id = saved and n.code = x.code where x.goal_id = g.id;
    end loop;
  end if;
  perform public.tasks_audit(p_group_id, 'group_plan.created', 'group_plan', saved,
    jsonb_build_object('start_year', p_start_year, 'copy_from', p_copy_from));
  return saved;
end;
$$;

-- O ano inteiro como está agora: indicadores com o diagnóstico, metas, todas as ações e todos os eventos. `scope` = 'ano'; as
-- versões guardadas antes do ano único não o têm e só trazem as ações com indicador. Sem nome de pessoa, só o id.
CREATE OR REPLACE FUNCTION public.group_plan_content(p_plan_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans;
begin
  select * into p from public.task_plans where id = p_plan_id;
  return jsonb_build_object(
    'scope', 'ano',
    'indicators', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'area', i.area, 'text', i.text, 'answer', i.answer,
      'situation', i.situation) order by i.code) from public.group_plan_indicators i where i.plan_id = p.id), '[]'),
    'goals', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'statement', g.statement,
      'verification', g.verification, 'areaId', g.area_id,
      'codes', (select jsonb_agg(x.code order by x.code) from public.group_plan_goal_indicators x where x.goal_id = g.id))
      order by g.position, g.id) from public.group_plan_goals g where g.plan_id = p.id), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'eventId', t.event_id, 'title', t.title, 'kind', t.kind, 'cadence', t.cadence,
      'startsOn', t.starts_on, 'dueOn', t.due_on, 'dueKind', t.due_kind, 'dateText', t.date_text, 'months', t.months,
      'eventStartsOn', e.starts_on, 'eventEndsOn', e.ends_on, 'eventRegistrationUntil', e.registration_until, 'eventDateLabel', t.event_date_label,
      'stages', coalesce((select jsonb_agg(jsonb_build_object('label', s.label, 'startsOn', s.starts_on, 'endsOn', s.ends_on) order by s.position, s.id)
        from public.task_stages s where s.task_id = t.id), '[]'),
      'responsibles', coalesce((select jsonb_agg(jsonb_build_object('areaId', r.area_id, 'associateId', r.associate_id, 'service', r.service)
        order by r.position, r.id) from public.task_responsibles r where r.task_id = t.id), '[]'),
      'codes', (select jsonb_agg(distinct coalesce(i.merged_into, i.code)) from public.task_origins o
        join public.group_indicators i on i.group_id = o.group_id and i.code = o.indicator_code where o.task_id = t.id),
      'origins', coalesce((select jsonb_agg(o.label order by o.position, o.id)
        from public.task_origins o where o.task_id = t.id and o.label is not null), '[]'),
      'outcome', t.outcome, 'outcomeNote', t.outcome_note)
      order by lower(t.title), t.id)
      from public.tasks t left join public.task_events e on e.id = t.event_id where t.plan_id = p.id), '[]'),
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'startsOn', e.starts_on, 'endsOn', e.ends_on,
      'timeText', e.time_text, 'location', e.location, 'theme', e.theme, 'registrationUntil', e.registration_until,
      'cancelled', e.outcome is not distinct from 'cancelado', 'pending', to_jsonb(e.pending_fields), 'organizer', o.name,
      'sections', coalesce((select jsonb_agg(x.name order by x.name) from public.task_event_sections s
        join public.sections x on x.id = s.section_id where s.event_id = e.id), '[]'),
      'alternatives', coalesce((select jsonb_agg(jsonb_build_object('startsOn', a.starts_on, 'endsOn', a.ends_on) order by a.starts_on)
        from public.task_event_alternatives a where a.event_id = e.id), '[]'),
      'parts', coalesce((select jsonb_agg(jsonb_build_object('mode', x.mode, 'startsOn', x.starts_on, 'endsOn', x.ends_on, 'location', x.location)
        order by x.starts_on, x.position) from public.task_event_parts x where x.event_id = e.id), '[]'))
      order by e.starts_on, lower(e.title), e.id)
      from public.task_events e join public.task_organizers o on o.id = e.organizer_id where e.plan_id = p.id), '[]'));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_set_status(p_plan_id uuid, p_status text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans;
begin
  select * into p from public.task_plans where id = p_plan_id for update;
  if p.id is null or not public.can_read_tasks(p.group_id) then raise exception 'plano_de_grupo_nao_encontrado'; end if;
  perform public.tasks_require(p.group_id, 'acoes:revisar-acoes');
  if p_status is null or p_status <> all (array['rascunho', 'aprovado', 'encerrado']) then raise exception 'situacao_do_plano_de_grupo_invalida'; end if;
  if p_status = p.status then return; end if;
  if coalesce(current_setting('geas.importing', true), '') = 'on' then perform public.task_year_check(p.id); end if;
  if p_status = 'encerrado' and p.status <> 'aprovado' and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    raise exception 'aprove_o_plano_de_grupo_antes_de_encerrar';
  end if;
  update public.task_plans set status = p_status, updated_at = now() where id = p.id;
  if p.status = 'rascunho' then
    if coalesce(current_setting('geas.importing', true), '') = 'on' then
      -- as ações ainda vão chegar: a versão é guardada no fim da importação (import_finish_plans)
      perform set_config('geas.import_approved', concat_ws(',', nullif(current_setting('geas.import_approved', true), ''), p.id), true);
    else
      perform public.group_plan_version_add(p.id, 'Plano aprovado', auth.uid());
    end if;
  end if;
  perform public.tasks_audit(p.group_id, 'group_plan.status_set', 'group_plan', p.id,
    jsonb_build_object('start_year', p.year, 'from', p.status, 'to', p_status));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_save(p_plan_id uuid, p_id uuid, p_statement text, p_codes text[], p_area_id uuid, p_verification text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans; saved uuid; clean text := app_private.clean_multiline_text(p_statement);
  checking text := app_private.clean_multiline_text(p_verification); old text;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if clean is null or char_length(clean) not between 5 and 1000 then raise exception 'escreva_a_meta'; end if;
  if coalesce(cardinality(p_codes), 0) = 0 then raise exception 'ligue_a_meta_a_um_indicador'; end if;
  if exists (select 1 from unnest(p_codes) c(code) where not exists (select 1 from public.group_plan_indicators i where i.plan_id = p.id and i.code = c.code)) then
    raise exception 'indicador_fora_do_plano';
  end if;
  if p_area_id is not null and not exists (select 1 from public.task_areas where id = p_area_id and group_id = p.group_id) then
    raise exception 'area_nao_encontrada_2';
  end if;
  if p_id is null then
    insert into public.group_plan_goals(group_id, plan_id, statement, area_id, verification, position)
    values (p.group_id, p.id, clean, p_area_id, checking, (select coalesce(max(position), -1) + 1 from public.group_plan_goals where plan_id = p.id))
    returning id into saved;
  else
    select statement into old from public.group_plan_goals where id = p_id and plan_id = p.id;
    update public.group_plan_goals set statement = clean, area_id = p_area_id, verification = checking, updated_at = now()
    where id = p_id and plan_id = p.id returning id into saved;
    if saved is null then raise exception 'meta_nao_encontrada'; end if;
    delete from public.group_plan_goal_indicators where goal_id = saved and code <> all (p_codes);
  end if;
  insert into public.group_plan_goal_indicators(goal_id, plan_id, group_id, code)
  select distinct saved, p.id, p.group_id, c.code from unnest(p_codes) c(code) on conflict do nothing;
  update public.task_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, 'group_plan_goal.saved', 'group_plan_goal', saved,
    jsonb_build_object('start_year', p.year, 'statement', clean, 'codes', p_codes)
      || case when old <> clean then jsonb_build_object('before', old) else '{}' end);
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_group_plan_goals(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; plan uuid; area uuid; existing uuid; saved uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      plan := null; area := null; existing := null;
      select id into plan from public.task_plans where group_id = p_group_id and year = (r->>'startYear')::int;
      if plan is null then raise exception 'plano_de_grupo_nao_encontrado'; end if;
      if nullif(r->>'area', '') is not null then
        select id into area from public.task_areas where group_id = p_group_id and lower(short) = lower(trim(r->>'area'));
        if area is null then raise exception 'area_nao_encontrada_2'; end if;
      end if;
      if nullif(r->>'id', '') is not null then
        select id into existing from public.group_plan_goals where id = (r->>'id')::uuid and group_id = p_group_id;
        if existing is null then perform set_config('geas.import_id.group_plan_goals', r->>'id', true); end if;
      end if;
      saved := public.group_plan_goal_save(plan, existing, r->>'statement', array(select jsonb_array_elements_text(r->'codes')), area,
        r->>'verification');
      if nullif(r->>'continues', '') is not null then
        update public.group_plan_goals set continues_id = (select id from public.group_plan_goals where id = (r->>'continues')::uuid and group_id = p_group_id)
        where id = saved;
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('plano_metas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('metas', done);
end;
$$;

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
  -- Ano das Ações já encerrado não muda por arquivo; o que chega encerrado neste envio, sim (task_year_check).
  perform set_config('geas.import_closed', coalesce((select string_agg(id::text, ',') from public.task_plans
    where group_id = p_group_id and status = 'encerrado'), ''), true);
  perform set_config('geas.import_approved', '', true);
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
      when 'indicadores' then public.import_group_indicators(p_group_id, rows)
      when 'plano-de-grupo' then public.import_group_plans(p_group_id, rows)
      when 'plano-metas' then public.import_group_plan_goals(p_group_id, rows)
      when 'plano-versoes' then public.import_group_plan_versions(p_group_id, rows)
      when 'acoes-eventos' then public.import_task_events(p_group_id, rows)
      when 'acoes-responsaveis' then public.import_task_responsible_aliases(p_group_id, rows)
      when 'acoes' then public.import_tasks(p_group_id, rows)
      when 'acoes-acompanhamento' then public.import_task_checks(p_group_id, rows)
      when 'acoes-reservas' then public.import_task_bookings(p_group_id, rows)
      when 'acoes-comentarios' then public.import_task_comments(p_group_id, rows)
      when 'frequencia-previsao' then public.import_attendance_forecast(p_group_id, rows)
      when 'formacao' then public.import_training(p_group_id, rows)
      when 'formacao-necessidades' then public.import_training_needs(p_group_id, rows)
      when 'formacao-cursos' then public.import_training_courses(p_group_id, rows)
      else null end;
    if done is null then raise exception '%', public.err('a_importacao_de_csv_nao_esta_disponivel', jsonb_build_array(kind)); end if;
    result := result || jsonb_build_object(kind, done);
  end loop;
  perform public.import_finish_inactive(p_group_id);
  perform public.import_finish_plans();
  perform set_config('geas.importing', '', true);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

REVOKE ALL ON FUNCTION public.group_plan_goal_save(p_plan_id uuid, p_id uuid, p_statement text, p_codes text[], p_area_id uuid, p_verification text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.group_plan_goal_save(p_plan_id uuid, p_id uuid, p_statement text, p_codes text[], p_area_id uuid, p_verification text) TO authenticated;

commit;
