-- Ano único das Ações (docs/acoes/plano-ano-unico.md, etapa 1): o Programa de Grupo (task_plans) e o Plano de Grupo
-- (group_plans) viram um ano só, com uma situação (rascunho, aprovado, encerrado). Aprovado, só a coordenação cria e muda
-- ações e eventos; encerrado, nada muda. As versões passam a guardar todas as ações e todos os eventos do ano.
-- ATENÇÃO: o app anterior não funciona com este banco. Aplicar na mesma janela do deploy, com backup antes.
begin;

-- 1. O ano ------------------------------------------------------------------------------------------------------------

alter table public.task_plans drop constraint if exists task_plans_status;
update public.task_plans set status = 'aprovado', updated_at = now() where status = 'em_execucao';
alter table public.task_plans add constraint task_plans_status
  CHECK ((status = ANY (ARRAY['rascunho'::text, 'aprovado'::text, 'encerrado'::text])));

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'task_plans_id_group') then
    alter table only public.task_plans add constraint task_plans_id_group unique (id, group_id);
  end if;

  if to_regclass('public.group_plans') is null then return; end if;

  -- o ano que só tinha Plano de Grupo
  insert into public.task_plans(group_id, year, title, starts_on, status)
  select g.group_id, g.start_year, 'Programa de Grupo ' || g.start_year, make_date(g.start_year - 1, 11, 1), g.status
  from public.group_plans g
  on conflict (group_id, year) do nothing;

  -- aprovado se um dos dois já estava; encerrado só sem nenhum aprovado
  update public.task_plans t set updated_at = now(), status = case
      when 'aprovado' in (t.status, g.status) then 'aprovado'
      when 'encerrado' in (t.status, g.status) then 'encerrado'
      else 'rascunho' end
  from public.group_plans g where g.group_id = t.group_id and g.start_year = t.year and g.status <> t.status;

  alter table public.group_plan_goal_indicators drop constraint group_plan_goal_indicators_goal_id_plan_id_fkey;
  alter table public.group_plan_goal_indicators drop constraint group_plan_goal_indicators_plan_id_code_fkey;
  alter table public.group_plan_indicators drop constraint group_plan_indicators_plan_id_group_id_fkey;
  alter table public.group_plan_goals drop constraint group_plan_goals_plan_id_group_id_fkey;
  alter table public.group_plan_versions drop constraint group_plan_versions_plan_id_group_id_fkey;

  create temporary table year_of on commit drop as
    select g.id as old_id, t.id as new_id from public.group_plans g
    join public.task_plans t on t.group_id = g.group_id and t.year = g.start_year;
  update public.group_plan_goal_indicators x set plan_id = y.new_id from year_of y where x.plan_id = y.old_id;
  update public.group_plan_indicators x set plan_id = y.new_id from year_of y where x.plan_id = y.old_id;
  update public.group_plan_goals x set plan_id = y.new_id from year_of y where x.plan_id = y.old_id;
  update public.group_plan_versions x set plan_id = y.new_id from year_of y where x.plan_id = y.old_id;

  alter table public.group_plan_indicators add foreign key (plan_id, group_id) references public.task_plans(id, group_id) on delete cascade;
  alter table public.group_plan_goals add foreign key (plan_id, group_id) references public.task_plans(id, group_id) on delete cascade;
  alter table public.group_plan_versions add foreign key (plan_id, group_id) references public.task_plans(id, group_id) on delete cascade;
  alter table public.group_plan_goal_indicators add foreign key (goal_id, plan_id) references public.group_plan_goals(id, plan_id) on delete cascade;
  alter table public.group_plan_goal_indicators add foreign key (plan_id, code) references public.group_plan_indicators(plan_id, code) on delete cascade;

  drop function if exists public.group_plan_for_edit(uuid);
  drop table public.group_plans;
end;
$$;

drop function if exists public.task_plan_save(uuid, uuid, integer, text, date, text, text);

-- 2. Funções ----------------------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.task_year_check(p_plan_id uuid, p_permissions text[] DEFAULT NULL::text[]) RETURNS void
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.status = 'encerrado' and (coalesce(current_setting('geas.importing', true), '') <> 'on'
    or p.id::text = any(string_to_array(coalesce(current_setting('geas.import_closed', true), ''), ','))) then
    raise exception '%', public.err('o_ano_esta_encerrado', jsonb_build_array(p.year));
  end if;
  if p.status = 'aprovado' and p_permissions is not null
    and not exists (select 1 from unnest(p_permissions) code where public.has_permission(p.group_id, code)) then
    raise exception '%', public.err('o_ano_aprovado_so_muda_pela_coordenacao', jsonb_build_array(p.year));
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_for_edit(p_plan_id uuid) RETURNS public.task_plans
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans;
begin
  select * into p from public.task_plans where id = p_plan_id for update;
  if p.id is null or not public.can_read_tasks(p.group_id) then raise exception 'plano_de_grupo_nao_encontrado'; end if;
  perform public.task_year_check(p.id);
  if coalesce(current_setting('geas.importing', true), '') = 'on' then
    perform public.tasks_require(p.group_id, 'acoes:planejar');
  elsif p.status = 'aprovado' then
    if not public.has_permission(p.group_id, 'acoes:corrigir-plano-de-grupo') then raise exception 'sem_permissao_para_corrigir_o_plano_de_grupo'; end if;
  else
    perform public.tasks_require(p.group_id, 'acoes:planejar');
  end if;
  return p;
end;
$$;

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
    'goals', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'statement', g.statement, 'dueYear', g.due_year,
      'verification', g.verification, 'areaId', g.area_id, 'outcome', g.outcome,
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
        join public.group_indicators i on i.group_id = o.group_id and i.code = o.indicator_code where o.task_id = t.id))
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
      when 'plano-resultados' then public.import_group_plan_results(p_group_id, rows)
      when 'plano-versoes' then public.import_group_plan_versions(p_group_id, rows)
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
  perform public.import_finish_plans();
  perform set_config('geas.importing', '', true);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'import.batch', 'group', p_group_id::text, result);
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_plan_rows(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  p public.task_plans;
  m public.task_plan_months;
  plans int := 0;
  months int := 0;
  d date;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select * into p from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if p.id is null or r ?| array['title', 'startsOn', 'status', 'planNotes'] then
        perform public.task_plan_save(p_group_id, p.id, (r->>'year')::int, coalesce(r->>'title', p.title),
          coalesce((r->>'startsOn')::date, p.starts_on, make_date((r->>'year')::int - 1, 11, 1)),
          case when r ? 'planNotes' then r->>'planNotes' else p.notes end);
        plans := plans + 1;
        select * into p from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
        if r ? 'status' then perform public.group_plan_set_status(p.id, r->>'status'); end if;
      end if;
      if r ? 'month' then
        select * into m from public.task_plan_months where plan_id = p.id and month = (r->>'month')::date;
        perform public.task_plan_month_save(p.id, (r->>'month')::date,
          coalesce(public.import_task_section(p_group_id, r, 'service'), m.service_section_id),
          case when r ? 'notes' then r->>'notes' else m.notes end,
          case when r ? 'superSaturday' then (r->>'superSaturday')::date else m.super_saturday end);
        -- a lista da linha substitui os locais do mês
        if r ? 'places' then
          for d in
            select s::date from generate_series((r->>'month')::date, ((r->>'month')::date + interval '1 month - 1 day'), interval '1 day') s
            where extract(isodow from s) = 6
          loop
            -- o plano pode começar no meio do mês; o que não veio na linha só é tirado se existir
            if r->'places' ? d::text or exists (select 1 from public.task_plan_saturdays where plan_id = p.id and saturday = d) then
              perform public.task_plan_saturday_place_set(p.id, d, r->'places'->>d::text);
            end if;
          end loop;
        end if;
        months := months + 1;
      end if;
    exception when others then
      raise exception '%', public.err('acoes_plano_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('planos', plans, 'meses', months);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_task_plans(p_group_id uuid, p_rows jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  y integer;
  created integer := 0;
begin
  for y in select distinct (r->>'year')::integer from jsonb_array_elements(p_rows) r
    where nullif(r->>'year', '') is not null loop
    if not exists (select 1 from public.task_plans where group_id = p_group_id and year = y) then
      perform public.task_plan_save(p_group_id, null, y, null, make_date(y - 1, 11, 1), null);
      created := created + 1;
    end if;
  end loop;
  return created;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_check_set(p_task_id uuid, p_period date, p_section_id uuid, p_value text, p_done_on date, p_note text, p_associate_id uuid DEFAULT NULL::uuid, p_stage_id uuid DEFAULT NULL::uuid, p_quick boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  t public.tasks%rowtype; plan_year int; m date := date_trunc('month', p_period)::date; before jsonb;
  clean_note text := public.tasks_clean(p_note);
  -- data futura = prevista (a confirmar depois do dia); de quem não revisa, da fila sem sinal e do registro rápido = para revisar
  is_planned boolean := coalesce(p_done_on > public.tasks_today(), false);
  review text;
begin
  select * into t from public.tasks where id = p_task_id;
  if t.id is null or not public.can_read_tasks(t.group_id) then raise exception 'acao_nao_encontrada_ou_sem_permissao'; end if;
  if not (public.has_permission(t.group_id, 'acoes:marcar-todas') or (public.has_permission(t.group_id, 'acoes:marcar-minhas') and public.task_is_mine(t.id))) then
    raise exception 'so_quem_responde_pela_acao_ou_um_editor_das_acoes_marca_o';
  end if;
  perform public.task_year_check(t.plan_id);
  select year into plan_year from public.task_plans where id = t.plan_id;
  if p_value is not null and p_value not in ('ok', 'nao', 'na') then raise exception 'marca_invalida'; end if;

  -- período
  if t.cadence in ('mensal', 'continua') and m is null then raise exception 'informe_o_mes'; end if;
  if t.cadence = 'continua' and extract(month from m)::smallint <> all(t.months) then
    raise exception 'a_acao_nao_e_acompanhada_nesse_mes';
  end if;
  if t.cadence = 'etapas' then
    if p_stage_id is null or not exists (select 1 from public.task_stages where id = p_stage_id and task_id = t.id) then
      raise exception 'informe_a_etapa';
    end if;
    m := null;
  elsif p_stage_id is not null then
    raise exception 'a_acao_nao_e_acompanhada_por_etapas';
  end if;
  if t.cadence = 'unica' then m := null; end if;

  -- unidade
  if p_section_id is not null and p_associate_id is not null then raise exception 'marque_uma_secao_ou_uma_pessoa'; end if;
  if t.unit = 'grupo' and (p_section_id is not null or p_associate_id is not null) then
    raise exception 'a_acao_e_acompanhada_pelo_grupo';
  end if;
  if t.unit = 'secao' then
    if p_associate_id is not null then raise exception 'a_acao_e_acompanhada_por_secao'; end if;
    if p_section_id is null and not t.group_line then raise exception 'escolha_a_secao'; end if;
    if p_section_id is not null and not exists (select 1 from public.task_sections where task_id = t.id and section_id = p_section_id) then
      raise exception 'a_acao_nao_e_acompanhada_nessa_secao';
    end if;
  end if;
  if t.unit = 'pessoa' then
    if p_section_id is not null then raise exception 'a_acao_e_acompanhada_por_pessoa'; end if;
    if p_associate_id is null or not exists (select 1 from public.task_people where task_id = t.id and associate_id = p_associate_id) then
      raise exception 'a_pessoa_nao_e_acompanhada_nesta_acao';
    end if;
  end if;
  if is_planned and p_value in ('nao', 'na') then raise exception 'data_futura_e_prevista_marque_ok_quando_acontecer'; end if;
  review := case when p_quick or not public.has_permission(t.group_id, 'acoes:revisar-acoes') then 'para_revisar' else 'revisado' end;

  select to_jsonb(c) - 'id' - 'group_id' into before from public.task_checks c
  where c.task_id = t.id and c.period is not distinct from m and c.stage_id is not distinct from p_stage_id
    and c.section_id is not distinct from p_section_id and c.associate_id is not distinct from p_associate_id;
  if p_value is null and p_done_on is null and clean_note is null then
    delete from public.task_checks
    where task_id = t.id and period is not distinct from m and stage_id is not distinct from p_stage_id
      and section_id is not distinct from p_section_id and associate_id is not distinct from p_associate_id;
  else
    insert into public.task_checks(task_id, group_id, period, stage_id, section_id, associate_id, value, done_on, note,
      updated_by, updated_at, planned, review_status, reviewed_by, reviewed_at)
    values (t.id, t.group_id, m, p_stage_id, p_section_id, p_associate_id, p_value, p_done_on, clean_note, auth.uid(), now(),
      is_planned, review, case when review = 'revisado' then auth.uid() end, case when review = 'revisado' then now() end)
    on conflict on constraint task_checks_unique do update set value = excluded.value, done_on = excluded.done_on,
      note = excluded.note, updated_by = excluded.updated_by, updated_at = excluded.updated_at, planned = excluded.planned,
      review_status = excluded.review_status, reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at;
  end if;
  perform public.tasks_audit(t.group_id, 'task.checked', 'task', t.id, jsonb_build_object('period', m, 'stage_id', p_stage_id,
    'section_id', p_section_id, 'associate_id', p_associate_id, 'before', before,
    'after', jsonb_build_object('value', p_value, 'done_on', p_done_on, 'note', clean_note, 'planned', is_planned),
    'review_status', review, 'quick', p_quick));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_check_undo_review(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  c public.task_checks;
  change jsonb;
  previous jsonb;
begin
  select * into c from public.task_checks where id = p_id for update;
  if not found or not public.has_permission(c.group_id, 'acoes:revisar-acoes') or c.review_status <> 'para_revisar' then
    raise exception 'marca_fora_da_revisao_ou_sem_permissao';
  end if;
  perform public.task_year_check((select plan_id from public.tasks where id = c.task_id));
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  select details into change from public.audit_events
  where group_id = c.group_id and entity_id = c.task_id::text and action = 'task.checked'
    and (details->>'period')::date is not distinct from c.period
    and (details->>'stage_id')::uuid is not distinct from c.stage_id
    and (details->>'section_id')::uuid is not distinct from c.section_id
    and (details->>'associate_id')::uuid is not distinct from c.associate_id
    and created_at = c.updated_at and actor_id is not distinct from c.updated_by
  order by id desc limit 1;
  if not found or change->'after' is distinct from jsonb_build_object(
    'value', c.value, 'done_on', c.done_on, 'note', c.note, 'planned', c.planned
  ) then raise exception 'sem_versao_anterior_confirmada_corrija_a_marca_no'; end if;
  previous := change->'before';
  if previous is null or previous = 'null'::jsonb then
    delete from public.task_checks where id = c.id;
  else
    update public.task_checks set value = previous->>'value', done_on = (previous->>'done_on')::date,
      note = previous->>'note', planned = (previous->>'planned')::boolean,
      updated_by = auth.uid(), updated_at = now(), review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now()
    where id = c.id;
  end if;
  perform public.tasks_audit(c.group_id, 'task.check_review_undone', 'task', c.task_id,
    jsonb_build_object('check_id', c.id, 'reason', trim(p_reason), 'before', change->'after', 'after', previous));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_edit_undo_review(p_id uuid, p_event boolean, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  target record;
  entity text := case when p_event then 'task_event' else 'task' end;
  change record;
  previous jsonb;
  current_state jsonb;
  restored_fields text[] := case when p_event then array['title', 'short', 'time_text', 'location', 'theme', 'link', 'notes']
    else array['title', 'short', 'date_text', 'notes'] end;
  review_fields text[] := array['review_status', 'reviewed_at', 'reviewed_by'];
begin
  if p_event then
    select group_id, plan_id, review_status, updated_at, reviewed_at into target from public.task_events where id = p_id for update;
  else
    select group_id, plan_id, review_status, updated_at, reviewed_at into target from public.tasks where id = p_id for update;
  end if;
  if not found or not public.has_permission(target.group_id, 'acoes:revisar-acoes') or target.review_status <> 'para_revisar' then
    raise exception 'registro_fora_da_revisao_ou_sem_permissao';
  end if;
  perform public.task_year_check(target.plan_id);
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  select id, action, details, created_at into change from public.audit_events
  where group_id = target.group_id and entity_type = entity and entity_id = p_id::text
    and action in (entity || '.updated', 'task_event.outcome')
  order by id desc limit 1;
  if not found or change.created_at is distinct from target.updated_at or change.created_at <= target.reviewed_at then
    raise exception 'sem_versao_anterior_confirmada_corrija_o_registro_pelo';
  end if;
  previous := change.details->'before';
  if p_event and change.action = 'task_event.outcome' then
    perform public.task_event_outcome_set(p_id, change.details->>'before');
  else
    current_state := case when p_event then public.task_event_snapshot(p_id) else public.task_snapshot(p_id) end;
    if change.details->'after' is distinct from current_state or previous is null or previous = 'null'::jsonb
      or previous - (restored_fields || review_fields) is distinct from current_state - (restored_fields || review_fields) then
      raise exception 'esta_alteracao_requer_correcao_pelo_formulario';
    end if;
    if p_event then
      update public.task_events set title = previous->>'title', short = previous->>'short', time_text = previous->>'time_text',
        location = previous->>'location', theme = previous->>'theme', link = previous->>'link', notes = previous->>'notes',
        updated_at = now() where id = p_id;
    else
      update public.tasks set title = previous->>'title', short = previous->>'short',
        date_text = previous->>'date_text', notes = previous->>'notes', updated_at = now() where id = p_id;
    end if;
  end if;
  if p_event then
    perform public.tasks_review(target.group_id, null, array[p_id], null);
  else
    perform public.tasks_review(target.group_id, array[p_id], null, null);
  end if;
  perform public.tasks_audit(target.group_id, entity || '.review_undone', entity, p_id,
    jsonb_build_object('reason', trim(p_reason), 'audit_id', change.id));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_for_edit(p_event_id uuid) RETURNS public.task_events
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'acoes:criar') then raise exception 'evento_nao_encontrado_ou_sem_permissao'; end if;
  if not public.has_permission(e.group_id, 'acoes:editar-eventos') and e.created_by is distinct from auth.uid()
    and not exists (select 1 from public.tasks t where t.event_id = e.id and public.task_is_mine(t.id)) then
    raise exception 'so_quem_criou_o_evento_quem_responde_por_ele_ou_um_editor';
  end if;
  perform public.task_year_check(e.plan_id, '{acoes:editar-eventos}');
  return e;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_outcome_set(p_event_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.task_events%rowtype;
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.can_read_tasks(e.group_id) then raise exception 'evento_nao_encontrado_ou_sem_permissao'; end if;
  -- quem revisa também: desfazer uma alteração devolve a situação anterior
  if not (public.has_permission(e.group_id, 'acoes:marcar-todas') or public.has_permission(e.group_id, 'acoes:revisar-acoes')
    or (public.has_permission(e.group_id, 'acoes:marcar-minhas') and public.task_event_is_mine(e.id))) then
    raise exception 'so_quem_responde_pelo_evento_ou_um_editor_das_acoes_confirma';
  end if;
  perform public.task_year_check(e.plan_id);
  if p_outcome is not null and p_outcome not in ('realizado', 'cancelado') then raise exception 'situacao_invalida'; end if;
  if p_outcome = 'realizado' and e.starts_on > public.tasks_today() then
    raise exception 'o_evento_ainda_nao_comecou_para_mudar_a_data_edite_o_evento';
  end if;
  update public.task_events set outcome = p_outcome, outcome_by = auth.uid(), outcome_at = now(), updated_at = now()
  where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.outcome', 'task_event', e.id,
    jsonb_build_object('before', e.outcome, 'after', p_outcome));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_event_save(p_group_id uuid, p_event_id uuid, p_plan_id uuid, p_organizer_id uuid, p_title text, p_short text, p_starts_on date, p_ends_on date, p_time_text text, p_location text, p_theme text, p_registration_until date, p_link text, p_notes text, p_section_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; before jsonb; e public.task_events%rowtype;
begin
  -- mudar um evento: task_event_for_edit confere
  if not public.has_permission(p_group_id, 'acoes:criar') then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  if not exists (select 1 from public.task_plans where id = p_plan_id and group_id = p_group_id) then
    raise exception 'plano_nao_encontrado';
  end if;
  perform public.task_year_check(p_plan_id, '{acoes:editar-eventos}');
  if not exists (select 1 from public.task_organizers where id = p_organizer_id and group_id = p_group_id) then
    raise exception 'escolha_o_orgao_do_evento';
  end if;
  if public.tasks_clean(p_title) is null then raise exception 'informe_o_nome_do_evento'; end if;
  if p_starts_on is null then raise exception 'informe_a_data_do_evento'; end if;
  if p_ends_on is not null and p_ends_on < p_starts_on then raise exception 'o_fim_do_evento_deve_ser_depois_do_inicio'; end if;
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'secao_nao_encontrada_no_grupo';
  end if;
  if p_event_id is null then
    insert into public.task_events(group_id, plan_id, organizer_id, title, short, starts_on, ends_on, time_text, location,
      theme, registration_until, link, notes, created_by)
    values (p_group_id, p_plan_id, p_organizer_id, public.tasks_clean(p_title), public.tasks_clean(p_short), p_starts_on,
      nullif(p_ends_on, p_starts_on), public.tasks_clean(p_time_text), public.tasks_clean(p_location),
      public.tasks_clean(p_theme), p_registration_until, public.tasks_clean(p_link),
      app_private.clean_multiline_text(p_notes), auth.uid())
    returning id into saved;
  else
    e := public.task_event_for_edit(p_event_id);
    if e.group_id <> p_group_id then raise exception 'evento_nao_encontrado_3'; end if;
    before := public.task_event_snapshot(e.id);
    update public.task_events set plan_id = p_plan_id, organizer_id = p_organizer_id, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), starts_on = p_starts_on, ends_on = nullif(p_ends_on, p_starts_on),
      time_text = public.tasks_clean(p_time_text), location = public.tasks_clean(p_location),
      theme = public.tasks_clean(p_theme), registration_until = p_registration_until,
      link = public.tasks_clean(p_link), notes = app_private.clean_multiline_text(p_notes),
      updated_at = now()
    where id = e.id returning id into saved;
    -- as ações do evento acompanham a troca de plano
    update public.tasks set plan_id = p_plan_id where event_id = saved and plan_id <> p_plan_id;
  end if;
  delete from public.task_event_sections where event_id = saved and section_id <> all(coalesce(p_section_ids, '{}'));
  insert into public.task_event_sections(event_id, section_id, group_id)
  select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  perform public.tasks_audit(p_group_id, case when before is null then 'task_event.created' else 'task_event.updated' end,
    'task_event', saved, jsonb_build_object('before', before, 'after', public.task_event_snapshot(saved)));
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_for_edit(p_task_id uuid) RETURNS public.tasks
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare t public.tasks%rowtype;
begin
  select * into t from public.tasks where id = p_task_id for update;
  if t.id is null or not public.has_permission(t.group_id, 'acoes:criar') then raise exception 'acao_nao_encontrada_ou_sem_permissao'; end if;
  if not public.has_permission(t.group_id, 'acoes:editar-acoes')
    -- a ação do evento é gravada junto com ele
    and not (t.kind = 'evento' and public.has_permission(t.group_id, 'acoes:editar-eventos'))
    and t.created_by is distinct from auth.uid() and not public.task_is_mine(t.id) then
    raise exception 'so_quem_responde_pela_acao_quem_a_criou_ou_um_editor_das';
  end if;
  perform public.task_year_check(t.plan_id,
    case when t.kind = 'evento' then '{acoes:editar-acoes,acoes:editar-eventos}' else '{acoes:editar-acoes}' end::text[]);
  return t;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text, p_super_saturday date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans%rowtype; m date := date_trunc('month', p_month)::date;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'plano_nao_encontrado'; end if;
  perform public.tasks_require(p.group_id, 'acoes:planejar');
  perform public.task_year_check(p.id);
  perform public.tasks_section_of_group(p.group_id, p_service_section_id);
  if m is null then raise exception 'informe_o_mes'; end if;
  if p_super_saturday is not null
    and (extract(isodow from p_super_saturday) <> 6 or date_trunc('month', p_super_saturday)::date <> m) then
    raise exception 'o_supersabado_deve_ser_um_sabado_do_mes';
  end if;
  if p_service_section_id is null and public.tasks_clean(p_notes) is null and p_super_saturday is null then
    delete from public.task_plan_months where plan_id = p.id and month = m;
  else
    insert into public.task_plan_months(plan_id, month, group_id, service_section_id, notes, super_saturday)
    values (p.id, m, p.group_id, p_service_section_id, public.tasks_clean(p_notes), p_super_saturday)
    on conflict (plan_id, month) do update set service_section_id = excluded.service_section_id, notes = excluded.notes,
      super_saturday = excluded.super_saturday;
  end if;
  perform public.tasks_audit(p.group_id, 'task_plan.month_saved', 'task_plan', p.id,
    jsonb_build_object('month', m, 'service_section_id', p_service_section_id, 'super_saturday', p_super_saturday));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_plan_saturday_place_set(p_plan_id uuid, p_day date, p_place text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Onde é a atividade de um sábado do plano (sede, extrassede ou só adultos); vazio tira.
declare p public.task_plans%rowtype; v_place text := nullif(trim(coalesce(p_place, '')), ''); v_before text;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'plano_nao_encontrado'; end if;
  perform public.tasks_require(p.group_id, 'acoes:planejar');
  perform public.task_year_check(p.id);
  if p_day is null or extract(isodow from p_day) <> 6 or p_day < date_trunc('month', p.starts_on)::date
    or p_day > make_date(p.year, 12, 31) then
    raise exception 'o_dia_deve_ser_um_sabado_do_plano';
  end if;
  if v_place is not null and v_place <> all (array['sede', 'extrassede', 'adultos']) then
    raise exception 'local_do_sabado_invalido';
  end if;
  select place into v_before from public.task_plan_saturdays where plan_id = p.id and saturday = p_day;
  if v_before is not distinct from v_place then return; end if;
  if v_place is null then
    delete from public.task_plan_saturdays where plan_id = p.id and saturday = p_day;
  else
    insert into public.task_plan_saturdays(plan_id, saturday, group_id, place) values (p.id, p_day, p.group_id, v_place)
    on conflict (plan_id, saturday) do update set place = excluded.place;
  end if;
  perform public.tasks_audit(p.group_id, 'task_plan.saturday_saved', 'task_plan', p.id,
    jsonb_build_object('day', p_day, 'before', jsonb_build_object('place', v_before), 'after', jsonb_build_object('place', v_place)));
end;
$$;

CREATE OR REPLACE FUNCTION public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved uuid; current public.task_plans; clean_title text := public.tasks_clean(p_title);
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  clean_title := coalesce(clean_title, 'Programa de Grupo ' || p_year);
  if p_starts_on is null then raise exception 'informe_o_inicio_do_acompanhamento'; end if;
  if p_starts_on > make_date(p_year, 12, 31) then raise exception 'o_acompanhamento_deve_comecar_ate_o_fim_do_ano_do_plano'; end if;
  if exists (select 1 from public.task_plans where group_id = p_group_id and year = p_year and id is distinct from p_plan_id) then
    raise exception '%', public.err('ja_existe_o_plano_de', jsonb_build_array(p_year));
  end if;
  if p_plan_id is null then
    insert into public.task_plans(group_id, year, title, starts_on, notes)
    values (p_group_id, p_year, clean_title, date_trunc('month', p_starts_on)::date,
      app_private.clean_multiline_text(p_notes))
    returning id into saved;
    perform public.tasks_audit(p_group_id, 'task_plan.created', 'task_plan', saved, jsonb_build_object('year', p_year));
  else
    select * into current from public.task_plans where id = p_plan_id and group_id = p_group_id;
    perform public.task_year_check(current.id);
    if current.year <> p_year and current.status <> 'rascunho' then raise exception 'o_ano_do_plano_so_muda_em_rascunho'; end if;
    update public.task_plans set year = p_year, title = clean_title, starts_on = date_trunc('month', p_starts_on)::date,
      notes = app_private.clean_multiline_text(p_notes), updated_at = now()
    where id = p_plan_id and group_id = p_group_id returning id into saved;
    if saved is null then raise exception 'plano_nao_encontrado'; end if;
    perform public.tasks_audit(p_group_id, 'task_plan.updated', 'task_plan', saved, jsonb_build_object('year', p_year));
  end if;
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_save(p_group_id uuid, p_task_id uuid, p_plan_id uuid, p_kind public.task_kind, p_cadence public.task_cadence, p_title text, p_short text, p_event_id uuid, p_starts_on date, p_due_on date, p_date_text text, p_months smallint[], p_section_ids uuid[], p_remind_days integer, p_notes text, p_responsibles jsonb, p_origins jsonb, p_unit text DEFAULT 'grupo'::text, p_group_line boolean DEFAULT false, p_people uuid[] DEFAULT '{}'::uuid[], p_due_kind text DEFAULT 'dia'::text, p_stages jsonb DEFAULT '[]'::jsonb, p_pending_fields text[] DEFAULT NULL::text[], p_event_date_label text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved uuid; before jsonb; t public.tasks%rowtype; plan public.task_plans%rowtype; ev public.task_events%rowtype;
  item jsonb; pos int := 0; starts date := p_starts_on; due date := p_due_on; stage_ids uuid[] := '{}';
  st_id uuid; st_label text; st_from date; st_to date;
  v_unit text := coalesce(p_unit, 'grupo'); v_due_kind text := coalesce(p_due_kind, 'dia'); v_pending text[];
  v_months smallint[] := '{}';
begin
  -- mudar uma ação: task_for_edit confere
  if not public.has_permission(p_group_id, 'acoes:criar') then raise exception 'sem_permissao_para_esta_alteracao'; end if;
  select * into plan from public.task_plans where id = p_plan_id and group_id = p_group_id;
  if plan.id is null then raise exception 'plano_nao_encontrado'; end if;
  if p_kind is null then raise exception 'escolha_o_tipo_da_acao'; end if;
  perform public.task_year_check(plan.id,
    case when p_kind = 'evento' then '{acoes:editar-acoes,acoes:editar-eventos}' else '{acoes:editar-acoes}' end::text[]);
  if p_cadence is null then raise exception 'escolha_como_a_acao_e_acompanhada'; end if;
  if v_unit not in ('grupo', 'secao', 'pessoa') then raise exception 'escolha_por_onde_a_acao_e_acompanhada'; end if;
  if v_due_kind not in ('dia', 'ate', 'mes') then raise exception 'prazo_invalido'; end if;
  if public.tasks_clean(p_title) is null then raise exception 'informe_o_que_e_a_acao'; end if;
  if p_event_id is not null then
    select * into ev from public.task_events where id = p_event_id and group_id = p_group_id;
    if ev.id is null then raise exception 'evento_nao_encontrado_3'; end if;
  elsif p_kind = 'evento' and not exists (
    select 1 from public.tasks
    where id = p_task_id and group_id = p_group_id and kind = 'evento' and event_id is null
  ) then
    raise exception 'escolha_o_evento_que_a_acao_acompanha';
  end if;
  if p_cadence = 'continua' or (p_kind = 'sem_data' and p_cadence = 'unica') then
    v_months := array(select distinct m from unnest(p_months) m where m between 1 and 12 order by m);
  end if;
  if p_cadence = 'continua' and cardinality(v_months) = 0 then raise exception 'marque_os_meses_acompanhados'; end if;
  -- sem data fixa feita uma vez: os meses marcados fazem o papel do prazo (e do início); nenhum = todos
  if p_kind = 'sem_data' and p_cadence = 'unica' and cardinality(v_months) = 0 then
    v_months := array(select generate_series(1, 12))::smallint[];
  end if;
  if jsonb_typeof(coalesce(p_stages, '[]')) <> 'array' then raise exception 'etapas_invalidas'; end if;
  if p_cadence = 'etapas' and jsonb_array_length(coalesce(p_stages, '[]')) = 0 then raise exception 'informe_as_etapas'; end if;
  if v_unit = 'secao' and coalesce(cardinality(p_section_ids), 0) = 0 then raise exception 'escolha_as_secoes_acompanhadas'; end if;
  if v_unit = 'pessoa' and coalesce(cardinality(p_people), 0) = 0 then raise exception 'escolha_as_pessoas_acompanhadas'; end if;
  if v_due_kind = 'mes' and due is null then raise exception 'escolha_o_mes_da_acao'; end if;
  if v_due_kind = 'mes' then due := (date_trunc('month', due) + interval '1 month - 1 day')::date; end if;
  if p_cadence = 'mensal' and starts is null then starts := greatest(date_trunc('month', public.tasks_today())::date, plan.starts_on); end if;
  if due is not null and starts is not null and due < starts then raise exception 'a_data_da_acao_deve_ser_depois_do_inicio'; end if;
  -- campos a definir (043): nulo mantém os de antes
  if p_pending_fields is null then
    select pending_fields into v_pending from public.tasks where id = p_task_id;
    v_pending := coalesce(v_pending, '{}');
  else
    v_pending := array(select distinct f from unnest(p_pending_fields) f order by f);
    if not v_pending <@ array['data', 'responsavel'] then raise exception 'campo_a_definir_invalido'; end if;
  end if;
  if jsonb_typeof(coalesce(p_responsibles, '[]')) <> 'array' then raise exception 'responsaveis_invalidos'; end if;
  -- sem responsável só com o responsável marcado a definir
  if jsonb_array_length(coalesce(p_responsibles, '[]')) = 0 and not 'responsavel' = any(v_pending) then
    raise exception 'escolha_pelo_menos_um_responsavel_ou_marque_o_responsavel';
  end if;

  if p_task_id is null then
    insert into public.tasks(group_id, plan_id, kind, cadence, title, short, event_id, starts_on, due_on, date_text, months,
      remind_days, notes, position, created_by, unit, group_line, due_kind, pending_fields, event_date_label)
    values (p_group_id, p_plan_id, p_kind, p_cadence, public.tasks_clean(p_title), public.tasks_clean(p_short), p_event_id,
      starts, due, public.tasks_clean(p_date_text), v_months,
      p_remind_days, app_private.clean_multiline_text(p_notes),
      (select coalesce(max(position), -1) + 1 from public.tasks where plan_id = p_plan_id), auth.uid(),
      v_unit, v_unit = 'secao' and coalesce(p_group_line, false), v_due_kind, v_pending, case when p_kind = 'evento' and p_event_id is not null then public.tasks_clean(p_event_date_label) end)
    returning id into saved;
  else
    t := public.task_for_edit(p_task_id);
    if t.group_id <> p_group_id then raise exception 'acao_nao_encontrada_2'; end if;
    before := public.task_snapshot(t.id);
    update public.tasks set plan_id = p_plan_id, kind = p_kind, cadence = p_cadence, title = public.tasks_clean(p_title),
      short = public.tasks_clean(p_short), event_id = p_event_id, starts_on = starts, due_on = due,
      date_text = public.tasks_clean(p_date_text),
      months = v_months, remind_days = p_remind_days,
      notes = app_private.clean_multiline_text(p_notes), unit = v_unit, group_line = v_unit = 'secao' and coalesce(p_group_line, false),
      due_kind = v_due_kind, pending_fields = v_pending,
      event_date_label = case
        when p_kind <> 'evento' or p_event_id is null then null
        when p_event_date_label is null then t.event_date_label
        else public.tasks_clean(p_event_date_label)
      end,
      updated_at = now()
    where id = t.id returning id into saved;
    delete from public.task_responsibles where task_id = saved;
    delete from public.task_origins where task_id = saved;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_responsibles, '[]')) loop
    if item ? 'associate_id' and nullif(item->>'associate_id', '') is not null then
      if not exists (select 1 from public.associates where id = (item->>'associate_id')::uuid and group_id = p_group_id
        and branch = 'adulto') then
        raise exception 'so_adultos_do_grupo_podem_ser_responsaveis';
      end if;
      insert into public.task_responsibles(task_id, group_id, associate_id, position)
      values (saved, p_group_id, (item->>'associate_id')::uuid, pos) on conflict do nothing;
    elsif item ? 'area_id' and nullif(item->>'area_id', '') is not null then
      if not exists (select 1 from public.task_areas where id = (item->>'area_id')::uuid and group_id = p_group_id) then
        raise exception 'area_nao_encontrada_2';
      end if;
      insert into public.task_responsibles(task_id, group_id, area_id, position)
      values (saved, p_group_id, (item->>'area_id')::uuid, pos) on conflict do nothing;
    elsif coalesce((item->>'service')::boolean, false) then
      insert into public.task_responsibles(task_id, group_id, service, position)
      values (saved, p_group_id, true, pos) on conflict do nothing;
    else
      raise exception 'responsavel_invalido';
    end if;
    pos := pos + 1;
  end loop;

  pos := 0;
  for item in select value from jsonb_array_elements(coalesce(p_origins, '[]')) loop
    if item->>'kind' = 'indicador' then
      if not exists (select 1 from public.group_indicators where group_id = p_group_id and code = item->>'code') then
        raise exception '%', public.err('indicador_nao_existe_no_catalogo', jsonb_build_array(item->>'code'));
      end if;
      insert into public.task_origins(task_id, group_id, kind, indicator_code, position)
      values (saved, p_group_id, 'indicador', item->>'code', pos);
    elsif item->>'kind' = 'calendario' then
      insert into public.task_origins(task_id, group_id, kind, position) values (saved, p_group_id, 'calendario', pos);
    elsif item->>'kind' = 'documento' then
      if public.tasks_clean(item->>'label') is null then raise exception 'informe_o_documento_de_origem'; end if;
      insert into public.task_origins(task_id, group_id, kind, label, position)
      values (saved, p_group_id, 'documento', left(public.tasks_clean(item->>'label'), 40), pos);
    else
      raise exception 'origem_invalida';
    end if;
    pos := pos + 1;
  end loop;

  -- seções (unidade seção) e pessoas (unidade pessoa); o resto some
  if exists (select 1 from unnest(coalesce(p_section_ids, '{}')) s(id)
    where not exists (select 1 from public.sections x where x.id = s.id and x.group_id = p_group_id)) then
    raise exception 'secao_nao_encontrada_no_grupo';
  end if;
  delete from public.task_sections where task_id = saved
    and (v_unit <> 'secao' or section_id <> all(coalesce(p_section_ids, '{}')));
  if v_unit = 'secao' then
    insert into public.task_sections(task_id, section_id, group_id)
    select saved, s, p_group_id from unnest(coalesce(p_section_ids, '{}')) s on conflict do nothing;
  end if;
  if exists (select 1 from unnest(coalesce(p_people, '{}')) p(id)
    where not exists (select 1 from public.associates a where a.id = p.id and a.group_id = p_group_id)) then
    raise exception 'pessoa_nao_encontrada_no_grupo';
  end if;
  delete from public.task_people where task_id = saved;
  if v_unit = 'pessoa' then
    insert into public.task_people(task_id, associate_id, group_id, position)
    select saved, p, p_group_id, (o - 1)::smallint from unnest(coalesce(p_people, '{}')) with ordinality u(p, o)
    on conflict do nothing;
  end if;

  -- etapas (só na cadência por etapas): mantém as que vêm com id, cria as novas, apaga as que faltam (com as marcas)
  pos := 0;
  if p_cadence = 'etapas' then
    for item in select value from jsonb_array_elements(p_stages) loop
      st_label := public.tasks_clean(item->>'label');
      st_from := date_trunc('month', nullif(item->>'starts_on', '')::date)::date;
      st_to := date_trunc('month', nullif(item->>'ends_on', '')::date)::date;
      if st_label is null or char_length(st_label) > 40 then raise exception 'informe_o_nome_de_cada_etapa_ate_40_letras'; end if;
      if st_from is null or st_to is null then raise exception '%', public.err('informe_os_meses_da_etapa', jsonb_build_array(st_label)); end if;
      if st_to < st_from then raise exception '%', public.err('a_etapa_termina_antes_de_comecar', jsonb_build_array(st_label)); end if;
      if st_from < date_trunc('month', plan.starts_on)::date or st_to > make_date(plan.year, 12, 1) then
        raise exception '%', public.err('a_etapa_fica_fora_do_plano', jsonb_build_array(st_label));
      end if;
      st_id := nullif(item->>'id', '')::uuid;
      if st_id is null then
        -- reimportação: a etapa de mesmo nome continua a mesma (mantém as marcas)
        select s.id into st_id from public.task_stages s where s.task_id = saved and lower(s.label) = lower(st_label)
          and s.id <> all(stage_ids);
      end if;
      if st_id is not null and exists (select 1 from public.task_stages where id = st_id and task_id = saved) then
        update public.task_stages set label = st_label, starts_on = st_from, ends_on = st_to, position = pos where id = st_id;
      else
        insert into public.task_stages(task_id, group_id, position, label, starts_on, ends_on)
        values (saved, p_group_id, pos, st_label, st_from, st_to) returning id into st_id;
      end if;
      stage_ids := stage_ids || st_id;
      pos := pos + 1;
    end loop;
  end if;
  delete from public.task_stages where task_id = saved and id <> all(stage_ids);

  perform public.tasks_audit(p_group_id, case when before is null then 'task.created' else 'task.updated' end, 'task', saved,
    jsonb_build_object('before', before, 'after', public.task_snapshot(saved)));
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.group_indicator_save(p_group_id uuid, p_code text, p_area text, p_text text, p_priority integer, p_edition text) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare saved text := p_code; clean text := public.tasks_clean(p_text); n int; old text;
begin
  perform public.tasks_require(p_group_id, 'acoes:planejar');
  if clean is null or char_length(clean) not between 5 and 600 then raise exception 'escreva_o_indicador'; end if;
  if p_area is null or p_area <> all (array['Valores', 'Programa de Jovens', 'Recursos Humanos', 'Gestão', 'Finanças', 'Crescimento']) then
    raise exception 'escolha_a_area_do_indicador';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('group_indicators:' || p_group_id, 0));
  if saved is null then
    select coalesce(max(substr(code, 2)::int), 0) + 1 into n from public.group_indicators where group_id = p_group_id and code like 'G%';
    if n > 99 then raise exception 'limite_de_indicadores_do_grupo'; end if;
    saved := 'G' || lpad(n::text, 2, '0');
  end if;
  select text into old from public.group_indicators where group_id = p_group_id and code = saved;
  update public.group_indicators set area = p_area, text = clean, priority = p_priority, edition = public.tasks_clean(p_edition)
  where group_id = p_group_id and code = saved and merged_into is null;
  if found then
    -- o rascunho acompanha; o plano aprovado guarda o texto com que foi aprovado
    update public.group_plan_indicators i set area = p_area, text = clean
    from public.task_plans p where p.id = i.plan_id and p.status = 'rascunho' and i.group_id = p_group_id and i.code = saved;
  else
    if p_code is not null and (p_code !~ '^G[0-9]{2}$' or coalesce(current_setting('geas.importing', true), '') <> 'on') then
      raise exception 'indicador_nao_encontrado';
    end if;
    insert into public.group_indicators(group_id, code, area, text, priority, edition)
    values (p_group_id, saved, p_area, clean, p_priority, public.tasks_clean(p_edition));
  end if;
  perform public.tasks_audit(p_group_id, 'group_indicator.saved', 'group_indicator', null, jsonb_build_object('code', saved, 'text', clean) || case when old <> clean then jsonb_build_object('before', old) else '{}' end);
  return saved;
end;
$$;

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
    for g in select * from public.group_plan_goals where plan_id = p_copy_from and outcome is null and due_year >= p_start_year order by position, id loop
      continue when not exists (select 1 from public.group_plan_goal_indicators x join public.group_plan_indicators n
        on n.plan_id = saved and n.code = x.code where x.goal_id = g.id);
      insert into public.group_plan_goals(group_id, plan_id, statement, area_id, position, due_year, verification, continues_id)
      values (p_group_id, saved, g.statement, g.area_id, g.position, g.due_year, g.verification, g.id) returning id into copied;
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

CREATE OR REPLACE FUNCTION public.group_plan_snapshot(p_plan_id uuid) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not exists (select 1 from public.task_plans where id = p_plan_id and public.can_read_tasks(group_id)) then
    raise exception 'plano_de_grupo_nao_encontrado';
  end if;
  return public.group_plan_content(p_plan_id);
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_version_add(p_plan_id uuid, p_label text, p_user uuid) RETURNS void
    LANGUAGE sql SECURITY DEFINER
    SET search_path TO ''
    AS $$
  insert into public.group_plan_versions(plan_id, group_id, number, label, content, created_by)
  select p.id, p.group_id, (select coalesce(max(number), 0) + 1 from public.group_plan_versions where plan_id = p.id), p_label,
    public.group_plan_content(p.id), p_user
  from public.task_plans p where p.id = p_plan_id;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_version_save(p_plan_id uuid, p_label text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans; clean text := public.tasks_clean(p_label);
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p.status = 'rascunho' then raise exception 'aprove_o_plano_de_grupo_antes'; end if;
  if clean is null or char_length(clean) > 80 then raise exception 'de_um_nome_a_versao_do_plano'; end if;
  perform public.group_plan_version_add(p.id, clean, auth.uid());
  perform public.tasks_audit(p.group_id, 'group_plan.version_saved', 'group_plan', p.id, jsonb_build_object('start_year', p.year, 'label', clean));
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
  if p_status = 'rascunho' and exists (select 1 from public.group_plan_goals where plan_id = p.id and outcome is not null) then
    raise exception 'metas_com_resultado_impedem_reabrir';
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

CREATE OR REPLACE FUNCTION public.group_plan_delete(p_plan_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p.status <> 'rascunho' then raise exception 'plano_de_grupo_nao_esta_em_rascunho'; end if;
  delete from public.group_plan_goals where plan_id = p.id;
  delete from public.group_plan_indicators where plan_id = p.id;
  update public.task_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, 'group_plan.deleted', 'group_plan', p.id, jsonb_build_object('start_year', p.year));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_indicator_set(p_plan_id uuid, p_code text, p_selected boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans; i public.group_indicators;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p_selected then
    if exists (select 1 from public.group_plan_indicators where plan_id = p.id and code = p_code) then return; end if;
    select * into i from public.group_indicators where group_id = p.group_id and code = p_code and merged_into is null;
    if i.code is null then raise exception 'indicador_nao_encontrado'; end if;
    if not i.active and coalesce(current_setting('geas.importing', true), '') <> 'on' then raise exception 'indicador_aposentado'; end if;
    if (select count(*) from public.group_plan_indicators where plan_id = p.id) >= 30 then raise exception 'limite_de_indicadores_do_plano'; end if;
    insert into public.group_plan_indicators(plan_id, group_id, code, area, text) values (p.id, p.group_id, i.code, i.area, i.text);
  else
    -- meta sem nenhum indicador não existe: quem tira decide antes o que fazer com ela
    if exists (select 1 from public.group_plan_goal_indicators x where x.plan_id = p.id and x.code = p_code
      and not exists (select 1 from public.group_plan_goal_indicators y where y.goal_id = x.goal_id and y.code <> p_code)) then
      raise exception 'indicador_tem_metas_so_dele';
    end if;
    delete from public.group_plan_indicators where plan_id = p.id and code = p_code;
    if not found then return; end if;
  end if;
  update public.task_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, case when p_selected then 'group_plan.indicator_added' else 'group_plan.indicator_removed' end,
    'group_plan', p.id, jsonb_build_object('start_year', p.year, 'code', p_code));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_indicators_replace(p_plan_id uuid, p_codes text[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans; c text;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if coalesce(cardinality(p_codes), 0) = 0 then raise exception 'escolha_os_indicadores_do_plano'; end if;
  for c in select code from public.group_plan_indicators where plan_id = p.id and code <> all (p_codes) order by code loop
    perform public.group_plan_indicator_set(p.id, c, false);
  end loop;
  for c in select distinct code from unnest(p_codes) code order by code loop
    perform public.group_plan_indicator_set(p.id, c, true);
  end loop;
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_diagnosis_save(p_plan_id uuid, p_code text, p_answer text, p_situation text, p_refresh boolean DEFAULT false) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans;
begin
  p := public.group_plan_for_edit(p_plan_id);
  if p_answer is not null and p_answer <> all (array['sim', 'parcial', 'nao']) then raise exception 'resposta_do_diagnostico_invalida'; end if;
  update public.group_plan_indicators set answer = p_answer, situation = app_private.clean_multiline_text(p_situation)
  where plan_id = p.id and code = p_code;
  if not found then raise exception 'indicador_fora_do_plano'; end if;
  if p_refresh then
    update public.group_plan_indicators o set text = i.text, area = i.area from public.group_indicators i
    where o.plan_id = p.id and o.code = p_code and i.group_id = o.group_id and i.code = o.code;
  end if;
  update public.task_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, 'group_plan.diagnosis_saved', 'group_plan', p.id,
    jsonb_build_object('start_year', p.year, 'code', p_code, 'answer', p_answer, 'situation', app_private.clean_multiline_text(p_situation)));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_save(p_plan_id uuid, p_id uuid, p_statement text, p_codes text[], p_area_id uuid, p_due_year integer DEFAULT NULL::integer, p_verification text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans; saved uuid; clean text := app_private.clean_multiline_text(p_statement);
  checking text := app_private.clean_multiline_text(p_verification); due int; old text;
begin
  p := public.group_plan_for_edit(p_plan_id);
  due := coalesce(p_due_year, p.year + 2);
  if clean is null or char_length(clean) not between 5 and 1000 then raise exception 'escreva_a_meta'; end if;
  if due not between p.year and p.year + 10 then raise exception 'prazo_da_meta_fora_do_plano'; end if;
  if coalesce(cardinality(p_codes), 0) = 0 then raise exception 'ligue_a_meta_a_um_indicador'; end if;
  if exists (select 1 from unnest(p_codes) c(code) where not exists (select 1 from public.group_plan_indicators i where i.plan_id = p.id and i.code = c.code)) then
    raise exception 'indicador_fora_do_plano';
  end if;
  if p_area_id is not null and not exists (select 1 from public.task_areas where id = p_area_id and group_id = p.group_id) then
    raise exception 'area_nao_encontrada_2';
  end if;
  if p_id is null then
    insert into public.group_plan_goals(group_id, plan_id, statement, area_id, due_year, verification, position)
    values (p.group_id, p.id, clean, p_area_id, due, checking, (select coalesce(max(position), -1) + 1 from public.group_plan_goals where plan_id = p.id))
    returning id into saved;
  else
    select statement into old from public.group_plan_goals where id = p_id and plan_id = p.id;
    update public.group_plan_goals set statement = clean, area_id = p_area_id, due_year = due, verification = checking, updated_at = now()
    where id = p_id and plan_id = p.id returning id into saved;
    if saved is null then raise exception 'meta_nao_encontrada'; end if;
    delete from public.group_plan_goal_indicators where goal_id = saved and code <> all (p_codes);
  end if;
  insert into public.group_plan_goal_indicators(goal_id, plan_id, group_id, code)
  select distinct saved, p.id, p.group_id, c.code from unnest(p_codes) c(code) on conflict do nothing;
  update public.task_plans set updated_at = now() where id = p.id;
  perform public.tasks_audit(p.group_id, 'group_plan_goal.saved', 'group_plan_goal', saved,
    jsonb_build_object('start_year', p.year, 'statement', clean, 'codes', p_codes, 'due_year', due)
      || case when old <> clean then jsonb_build_object('before', old) else '{}' end);
  return saved;
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_delete(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; p public.task_plans;
begin
  select * into g from public.group_plan_goals where id = p_id;
  if g.id is null then raise exception 'meta_nao_encontrada'; end if;
  p := public.group_plan_for_edit(g.plan_id);
  delete from public.group_plan_goals where id = g.id;
  perform public.tasks_audit(p.group_id, 'group_plan_goal.deleted', 'group_plan_goal', g.id,
    jsonb_build_object('start_year', p.year, 'statement', g.statement));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_set_outcome(p_id uuid, p_outcome text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; p public.task_plans;
begin
  select * into g from public.group_plan_goals where id = p_id for update;
  if g.id is null or not public.can_read_tasks(g.group_id) then raise exception 'meta_nao_encontrada'; end if;
  p := public.group_plan_for_edit(g.plan_id);
  if p.status = 'rascunho' then raise exception 'aprove_o_plano_de_grupo_antes'; end if;
  if g.due_year > extract(year from now() at time zone 'America/Sao_Paulo') and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    raise exception 'meta_ainda_no_prazo';
  end if;
  if p_outcome is not null and p_outcome <> all (array['atingida', 'nao_atingida']) then raise exception 'resultado_da_meta_invalido'; end if;
  update public.group_plan_goals set outcome = p_outcome, updated_at = now() where id = g.id;
  perform public.tasks_audit(g.group_id, 'group_plan_goal.outcome_set', 'group_plan_goal', g.id,
    jsonb_build_object('start_year', p.year, 'statement', g.statement, 'outcome', p_outcome));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_result_save(p_goal_id uuid, p_noted_on date, p_result text, p_comment text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; clean text := public.tasks_clean(p_result);
begin
  select * into g from public.group_plan_goals where id = p_goal_id for update;
  if g.id is null or not public.can_read_tasks(g.group_id) then raise exception 'meta_nao_encontrada'; end if;
  if (public.group_plan_for_edit(g.plan_id)).status = 'rascunho' and coalesce(current_setting('geas.importing', true), '') <> 'on' then
    raise exception 'aprove_o_plano_de_grupo_antes';
  end if;
  if p_noted_on is null or p_noted_on > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'data_do_resultado_invalida'; end if;
  if clean is null or char_length(clean) > 80 then raise exception 'escreva_o_resultado_da_meta'; end if;
  insert into public.group_plan_goal_results(goal_id, group_id, noted_on, result, comment)
  values (g.id, g.group_id, p_noted_on, clean, app_private.clean_multiline_text(p_comment))
  on conflict (goal_id, noted_on) do update set result = excluded.result, comment = excluded.comment;
  perform public.tasks_audit(g.group_id, 'group_plan_goal.result_saved', 'group_plan_goal', g.id,
    jsonb_build_object('statement', g.statement, 'date', p_noted_on, 'result', clean));
end;
$$;

CREATE OR REPLACE FUNCTION public.group_plan_goal_result_delete(p_goal_id uuid, p_noted_on date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare g public.group_plan_goals; gone text;
begin
  select * into g from public.group_plan_goals where id = p_goal_id;
  if g.id is null or not public.can_read_tasks(g.group_id) then raise exception 'meta_nao_encontrada'; end if;
  perform public.group_plan_for_edit(g.plan_id);
  delete from public.group_plan_goal_results where goal_id = g.id and noted_on = p_noted_on returning result into gone;
  if gone is null then return; end if;
  perform public.tasks_audit(g.group_id, 'group_plan_goal.result_deleted', 'group_plan_goal', g.id,
    jsonb_build_object('statement', g.statement, 'date', p_noted_on, 'result', gone));
end;
$$;

CREATE OR REPLACE FUNCTION public.import_group_plans(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; plan uuid; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into plan from public.task_plans where group_id = p_group_id and year = (r->>'startYear')::int;
      if plan is null then plan := public.group_plan_create(p_group_id, (r->>'startYear')::int); end if;
      if nullif(r->>'code', '') is not null then
        perform public.group_plan_indicator_set(plan, r->>'code', true);
        update public.group_plan_indicators set area = coalesce(r->>'area', area), text = coalesce(r->>'text', text) where plan_id = plan and code = r->>'code';
        perform public.group_plan_diagnosis_save(plan, r->>'code', r->>'answer', r->>'situation');
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('plano_de_grupo_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  for r in select distinct on (value->>'startYear') value from jsonb_array_elements(p_rows) where value->>'status' is not null order by value->>'startYear' loop
    begin
      select id into plan from public.task_plans where group_id = p_group_id and year = (r->>'startYear')::int;
      perform public.group_plan_set_status(plan, r->>'status');
    exception when others then
      raise exception '%', public.err('plano_de_grupo_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('indicadores do plano', done);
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
        (r->>'dueYear')::int, r->>'verification');
      if nullif(r->>'continues', '') is not null then
        update public.group_plan_goals set continues_id = (select id from public.group_plan_goals where id = (r->>'continues')::uuid and group_id = p_group_id)
        where id = saved;
      end if;
      if (select outcome from public.group_plan_goals where id = saved) is distinct from nullif(r->>'outcome', '') then
        perform public.group_plan_goal_set_outcome(saved, nullif(r->>'outcome', ''));
      end if;
      done := done + 1;
    exception when others then
      raise exception '%', public.err('plano_metas_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('metas', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_group_plan_versions(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r jsonb; plan uuid; full_content jsonb; done int := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if plan is null then raise exception 'plano_de_grupo_nao_encontrado'; end if;
      perform public.task_year_check(plan);
      full_content := r->'content';
      if jsonb_typeof(full_content) is distinct from 'object' or jsonb_typeof(full_content->'indicators') is distinct from 'array'
        or jsonb_typeof(full_content->'goals') is distinct from 'array' or jsonb_typeof(full_content->'tasks') is distinct from 'array' then
        raise exception 'conteudo_da_versao_invalido';
      end if;
      full_content := full_content || jsonb_build_object(
        'goals', coalesce((select jsonb_agg((g - 'area') || jsonb_build_object('areaId',
            (select a.id from public.task_areas a where a.group_id = p_group_id and lower(a.short) = lower(g->>'area'))) order by o)
          from jsonb_array_elements(full_content->'goals') with ordinality x(g, o)), '[]'),
        'tasks', coalesce((select jsonb_agg(t || jsonb_build_object('responsibles', coalesce((select jsonb_agg((q - 'area') || jsonb_build_object('areaId',
              (select a.id from public.task_areas a where a.group_id = p_group_id and lower(a.short) = lower(q->>'area'))) order by i)
            from jsonb_array_elements(t->'responsibles') with ordinality y(q, i)), '[]')) order by o)
          from jsonb_array_elements(full_content->'tasks') with ordinality x(t, o)), '[]'));
      insert into public.group_plan_versions(plan_id, group_id, number, label, content, created_at)
      values (plan, p_group_id, (r->>'number')::int, public.tasks_clean(r->>'label'), full_content,
        coalesce((r->>'createdAt')::timestamptz, now()))
      on conflict (plan_id, number) do nothing;
      perform set_config('geas.import_approved',
        array_to_string(array_remove(string_to_array(current_setting('geas.import_approved', true), ','), plan::text), ','), true);
      done := done + 1;
    exception when others then
      raise exception '%', public.err('plano_versoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('versões', done);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_finish_plans() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare plan text;
begin
  foreach plan in array string_to_array(coalesce(current_setting('geas.import_approved', true), ''), ',') loop
    perform public.group_plan_version_add(plan::uuid, 'Plano aprovado', auth.uid());
  end loop;
  perform set_config('geas.import_approved', '', true);
  perform set_config('geas.import_closed', '', true);
end;
$$;

REVOKE ALL ON FUNCTION public.task_year_check(p_plan_id uuid, p_permissions text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.group_plan_for_edit(p_plan_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.group_plan_content(p_plan_id uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.group_plan_version_add(p_plan_id uuid, p_label text, p_user uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.import_group_plan_versions(p_group_id uuid, p_rows jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.import_finish_plans() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_notes text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_plan_save(p_group_id uuid, p_plan_id uuid, p_year integer, p_title text, p_starts_on date, p_notes text) TO authenticated;

-- 3. Leitura: a situação do ano em cada ação e evento -------------------------------------------------------------------

CREATE OR REPLACE VIEW public.task_event_rows WITH (security_invoker='true') AS
 SELECT e.id,
    e.group_id,
    e.plan_id,
    p.year AS plan_year,
    e.organizer_id,
    o.name AS organizer_name,
    o.short AS organizer_short,
    o.external,
    o."position" AS organizer_position,
    e.title,
    e.short,
    e.starts_on,
    e.ends_on,
    e.time_text,
    e.location,
    e.theme,
    ((NOT o.external) AND (NOT o.commemorative) AND (EXISTS ( SELECT 1
           FROM public.task_plan_months pm
          WHERE ((pm.plan_id = e.plan_id) AND ((pm.super_saturday = e.starts_on) OR (EXISTS ( SELECT 1
                   FROM public.task_event_parts pt
                  WHERE ((pt.event_id = e.id) AND (pt.starts_on = pm.super_saturday))))))))) AS super_saturday,
    e.registration_until,
    e.link,
    e.notes,
    e.created_by,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_event_sections s
          WHERE (s.event_id = e.id)), '{}'::uuid[]) AS section_ids,
    e.pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS parts,
    e.review_status,
    e.outcome,
    e.color,
    e.holiday,
    p.status AS plan_status
   FROM ((public.task_events e
     JOIN public.task_plans p ON ((p.id = e.plan_id)))
     JOIN public.task_organizers o ON ((o.id = e.organizer_id)));

CREATE OR REPLACE VIEW public.task_rows WITH (security_invoker='true') AS
 SELECT t.id,
    t.group_id,
    t.plan_id,
    p.year AS plan_year,
    t.kind,
    t.cadence,
    t.title,
    t.short,
    t.event_id,
    e.title AS event_title,
    e.short AS event_short,
    e.starts_on AS event_starts_on,
    e.ends_on AS event_ends_on,
    e.registration_until AS event_registration_until,
    e.organizer_id AS event_organizer_id,
    t.starts_on,
    t.due_on,
    t.date_text,
    t.months,
    t.remind_days,
    t.notes,
    t."position",
    t.created_by,
    t.created_at,
    t.updated_at,
    COALESCE(rs.responsibles, '[]'::jsonb) AS responsibles,
    t.unit,
    t.group_line,
    t.due_kind,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', s.id, 'label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on) ORDER BY s."position") AS jsonb_agg
           FROM public.task_stages s
          WHERE (s.task_id = t.id)), '[]'::jsonb) AS stages,
    COALESCE(pe.people, '[]'::jsonb) AS people,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('kind', o.kind, 'code', o.indicator_code, 'label', o.label) ORDER BY o."position") AS jsonb_agg
           FROM public.task_origins o
          WHERE (o.task_id = t.id)), '[]'::jsonb) AS origins,
    COALESCE(( SELECT array_agg(s.section_id) AS array_agg
           FROM public.task_sections s
          WHERE (s.task_id = t.id)), '{}'::uuid[]) AS section_ids,
    COALESCE(( SELECT true AS bool
           FROM public.task_responsibles mr
          WHERE ((mr.task_id = t.id) AND ((mr.associate_id = me.associate_id) OR (mr.area_id = ANY (me.areas)) OR (mr.service AND (EXISTS ( SELECT 1
                   FROM (public.task_plan_months pm
                     JOIN public.task_areas ar ON ((ar.section_id = pm.service_section_id)))
                  WHERE ((pm.plan_id = t.plan_id) AND (ar.id = ANY (me.areas))))))))
         LIMIT 1), false) AS mine,
    public.inventory_search_normalize(concat_ws(' '::text, t.title, t.short, e.title, e.short, e.theme, t.notes, ( SELECT string_agg(concat_ws(' '::text, (x.value ->> 'label'::text), (x.value ->> 'name'::text)), ' '::text) AS string_agg
           FROM jsonb_array_elements(rs.responsibles) x(value)))) AS search_text,
    t.pending_fields,
    COALESCE(e.pending_fields, '{}'::text[]) AS event_pending_fields,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('starts_on', a.starts_on, 'ends_on', a.ends_on) ORDER BY a.starts_on) AS jsonb_agg
           FROM public.task_event_alternatives a
          WHERE (a.event_id = e.id)), '[]'::jsonb) AS event_alternatives,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('mode', p_1.mode, 'starts_on', p_1.starts_on, 'ends_on', p_1.ends_on, 'location', p_1.location) ORDER BY p_1.starts_on, p_1."position") AS jsonb_agg
           FROM public.task_event_parts p_1
          WHERE (p_1.event_id = e.id)), '[]'::jsonb) AS event_parts,
    t.review_status,
    e.theme AS event_theme,
    t.event_date_label,
    e.color AS event_color,
    t.color,
    p.status AS plan_status
   FROM (((((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     LEFT JOIN public.tasks_me() me(group_id, associate_id, areas) ON ((me.group_id = t.group_id)))
     LEFT JOIN public.task_responsibles_rows() rs(task_id, responsibles) ON ((rs.task_id = t.id)))
     LEFT JOIN public.task_people_rows() pe(task_id, people) ON ((pe.task_id = t.id)));

-- 4. Base da comparação: as versões antigas só têm as ações com indicador ------------------------------------------------

select public.group_plan_version_add(p.id, 'Todas as ações do ano', null)
from public.task_plans p
where p.status <> 'rascunho'
  and not exists (select 1 from public.group_plan_versions v where v.plan_id = p.id and v.content->>'scope' = 'ano');

-- 5. Modelo da Presidência: quem aprova e corrige o plano também muda ações e eventos. Modelo só preenche a lista de cada
-- pessoa: isto não muda o acesso de ninguém ------------------------------------------------------------------------------

create or replace function public.seed_permission_presets(p_group_id uuid) returns void
language sql security definer set search_path to ''
as $$
  insert into public.permission_presets(group_id, name, description, permissions)
  select p_group_id, preset.name, preset.description,
    array(select p.code from public.permissions p where p.code = any (preset.codes)
      or (split_part(p.code, ':', 1) = any (preset.scopes) and p.code <> all (preset.except_codes)) order by p.code)
  from (values
    ('Tesouraria', 'Todo o Financeiro, com mensalidades e dívidas.', '{financeiro,extrato,recibos,mensalidades,dividas}'::text[], '{}'::text[],
      '{associados:ver-lista,acoes:ver,acoes:marcar-minhas}'::text[]),
    ('Apoio à tesouraria', 'Lança, e outra pessoa revisa.', '{}', '{}',
      '{financeiro:ver-resumo,financeiro:ver-lancamentos,financeiro:lancar,mensalidades:ver}'),
    ('Comissão Fiscal', 'Só consulta o Financeiro e o histórico, sem o nome de quem deve.', '{}', '{}',
      '{financeiro:ver-resumo,financeiro:ver-lancamentos,recibos:ver,mensalidades:ver,dividas:ver,historico:ver}'),
    ('Secretaria (DA)', 'Cuida dos cadastros e do Controle de dados.', '{associados,controle}', '{associados:excluir,associados:ver-minha-secao}',
      '{dados:exportar,espacos:confirmar-reservas,acoes:ver,acoes:marcar-minhas,acoes:criar}'),
    ('Métodos Educativos (DME)', 'Cuida da vida escoteira, da frequência, da formação e das Ações.', '{frequencia,formacao,acoes}', '{}',
      '{associados:ver-lista,associados:ver-fichas,associados:editar-vida-escoteira}'),
    ('Chefe de seção', 'Vê os jovens da própria seção e cuida das próprias ações.', '{}', '{}',
      '{associados:ver-minha-secao,acoes:ver,acoes:marcar-minhas,acoes:criar,inventario:ver}'),
    ('Almoxarifado', 'Todo o Inventário e os preços da Lojinha.', '{inventario,lojinha}', '{}', '{}'),
    ('Presidência', 'Vê tudo e planeja, muda e revisa as Ações.', '{}', '{}',
      '{financeiro:ver-resumo,financeiro:ver-lancamentos,recibos:ver,mensalidades:ver,dividas:ver,dividas:ver-nomes,associados:ver-lista,associados:ver-fichas,controle:ver,frequencia:ver,formacao:ver,acoes:ver,acoes:criar,acoes:editar-acoes,acoes:editar-eventos,acoes:revisar-acoes,acoes:planejar,acoes:corrigir-plano-de-grupo,inventario:ver,historico:ver}'),
    ('Tudo', 'Todas as permissões, inclusive ajustar as dos outros.',
      '{financeiro,extrato,recibos,mensalidades,dividas,associados,controle,frequencia,formacao,presenca,acoes,espacos,inventario,lojinha,usuarios,historico,dados,site}',
      '{associados:ver-minha-secao}', '{}')
  ) preset(name, description, scopes, except_codes, codes)
  on conflict do nothing;
$$;
revoke all on function public.seed_permission_presets(uuid) from public;

update public.permission_presets set permissions = array(
  select distinct code from unnest(permissions || '{acoes:criar,acoes:editar-acoes,acoes:editar-eventos}'::text[]) code order by code)
where name = 'Presidência' and permissions @> '{acoes:revisar-acoes,acoes:corrigir-plano-de-grupo}'
  and not permissions @> '{acoes:criar,acoes:editar-acoes,acoes:editar-eventos}';

commit;
