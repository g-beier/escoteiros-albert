-- Ações, etapa 2 do ano único (docs/acoes/plano-ano-unico.md): origens pelo nome e cancelar.
-- ATENÇÃO: o app anterior não funciona com este banco (task_origins perde kind). Aplicar na mesma janela do deploy,
-- com backup antes.
begin;

-- 1. Colunas ------------------------------------------------------------------------------------------------

alter table public.tasks add column if not exists outcome text;
alter table public.tasks add column if not exists outcome_note text;
alter table public.tasks add column if not exists outcome_on date;
alter table public.tasks drop constraint if exists tasks_outcome;
alter table public.tasks add constraint tasks_outcome CHECK ((outcome = 'cancelada'::text));
alter table public.tasks drop constraint if exists tasks_outcome_note;
alter table public.tasks add constraint tasks_outcome_note CHECK ((char_length(outcome_note) <= 300));
alter table public.tasks drop constraint if exists tasks_outcome_shape;
alter table public.tasks add constraint tasks_outcome_shape CHECK (((outcome IS NULL) = (outcome_on IS NULL)) AND ((outcome IS NOT NULL) OR (outcome_note IS NULL)));

-- 2. Origens antigas -> só o nome: "calendário" vira "Calendário", "outros" some e o resto do rótulo do Doc01 ("C185") vai para
-- a observação da ação ------------------------------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'task_origins' and column_name = 'kind') then
    return;
  end if;
  alter table public.task_origins drop constraint if exists task_origins_kind;
  alter table public.task_origins drop constraint if exists task_origins_shape;
  delete from public.task_origins where kind = 'documento' and lower(trim(label)) in ('outros', 'outro', 'outras', 'outra');

  update public.tasks t set notes = left(concat_ws(E'\n', t.notes, x.rest), 2000)
  from (select task_id, string_agg(trim(regexp_replace(trim(label), '^doc\.?\s*0?1\M[\s:–-]*', '', 'i')), ', ' order by position) as rest
    from public.task_origins where kind = 'documento' and trim(label) ~* '^doc\.?\s*0?1\M[\s:–-]*\S' group by task_id) x
  where x.task_id = t.id;
  update public.task_origins set label = 'Doc01' where kind = 'documento' and trim(label) ~* '^doc\.?\s*0?1\M';
  update public.task_origins set label = 'Calendário' where kind = 'calendario';

  -- um nome escrito de um jeito só no grupo, e uma vez só por ação
  update public.task_origins set label = trim(label) where label <> trim(label);
  update public.task_origins o set label = x.label
  from (select group_id, lower(label) as key, min(label) as label from public.task_origins where label is not null group by 1, 2) x
  where o.group_id = x.group_id and lower(o.label) = x.key and o.label <> x.label;
  delete from public.task_origins a using public.task_origins b
  where a.task_id = b.task_id and a.label = b.label and (a.position, a.id) > (b.position, b.id);
end;
$$;

-- Códigos unidos (128 no 127) são um indicador só: fica o principal, uma vez por ação
update public.task_origins o set indicator_code = i.merged_into from public.group_indicators i
where i.group_id = o.group_id and i.code = o.indicator_code and i.merged_into is not null;
delete from public.task_origins a using public.task_origins b
where a.task_id = b.task_id and a.indicator_code = b.indicator_code and (a.position, a.id) > (b.position, b.id);
update public.task_origins o set position = x.position
from (select id, row_number() over (partition by task_id order by position, id) - 1 as position from public.task_origins) x
where x.id = o.id and x.position <> o.position;

-- 3. Visões (deixam de usar kind) -----------------------------------------------------------------------------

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
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('code', o.indicator_code, 'name', o.label, 'merged', ( SELECT array_agg(m.code ORDER BY m.code) AS array_agg
                   FROM public.group_indicators m
                  WHERE ((m.group_id = o.group_id) AND (m.merged_into = o.indicator_code)))) ORDER BY o."position") AS jsonb_agg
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
    p.status AS plan_status,
    t.outcome,
    t.outcome_note,
    t.outcome_on,
    e.outcome AS event_outcome
   FROM (((((public.tasks t
     JOIN public.task_plans p ON ((p.id = t.plan_id)))
     LEFT JOIN public.task_events e ON ((e.id = t.event_id)))
     LEFT JOIN public.tasks_me() me(group_id, associate_id, areas) ON ((me.group_id = t.group_id)))
     LEFT JOIN public.task_responsibles_rows() rs(task_id, responsibles) ON ((rs.task_id = t.id)))
     LEFT JOIN public.task_people_rows() pe(task_id, people) ON ((pe.task_id = t.id)));

alter table public.task_origins drop column if exists kind;
alter table public.task_origins drop constraint if exists task_origins_one;
alter table public.task_origins add constraint task_origins_one CHECK ((num_nonnulls(indicator_code, label) = 1));
alter table public.task_origins drop constraint if exists task_origins_label;
alter table public.task_origins add constraint task_origins_label CHECK (((char_length(label) >= 1) AND (char_length(label) <= 40)));

-- 4. Funções ----------------------------------------------------------------------------------------------------------

-- Cancelar uma ação ---------------------------------------------------------------------------------------------------

-- Cancela a ação ou desfaz (nulo). As marcas ficam. A ação de um evento segue o evento.
-- Em rascunho a ação se edita ou exclui; só a importação restaura ali o que já veio assim.
CREATE OR REPLACE FUNCTION public.task_outcome_set(p_task_id uuid, p_outcome text, p_note text DEFAULT NULL::text, p_on date DEFAULT NULL::date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  t public.tasks;
  importing boolean := coalesce(current_setting('geas.importing', true), '') = 'on';
  clean text := app_private.clean_multiline_text(p_note);
begin
  t := public.task_for_edit(p_task_id);
  if p_outcome is not null and p_outcome <> 'cancelada' then raise exception 'situacao_invalida'; end if;
  if p_outcome is not null then
    if t.kind = 'evento' and t.event_id is not null then raise exception 'a_acao_do_evento_segue_o_evento'; end if;
    if not importing and (select status from public.task_plans where id = t.plan_id) = 'rascunho' then
      raise exception 'em_rascunho_mude_ou_exclua_a_acao';
    end if;
    if char_length(clean) > 300 then raise exception 'observacao_com_ate_300_caracteres'; end if;
  else
    clean := null;
  end if;
  if t.outcome is not distinct from p_outcome and t.outcome_note is not distinct from clean
    and (not importing or p_on is null or t.outcome_on = p_on) then return; end if;
  update public.tasks set outcome = p_outcome, outcome_note = clean, updated_at = now(),
    outcome_on = case when p_outcome is null then null when importing and p_on is not null then p_on
      when t.outcome = p_outcome then t.outcome_on else public.tasks_today() end
  where id = t.id;
  perform public.tasks_audit(t.group_id, 'task.outcome', 'task', t.id, jsonb_build_object(
    'before', jsonb_build_object('outcome', t.outcome, 'outcome_note', t.outcome_note),
    'after', jsonb_build_object('outcome', p_outcome, 'outcome_note', clean)));
end;
$$;
REVOKE ALL ON FUNCTION public.task_outcome_set(p_task_id uuid, p_outcome text, p_note text, p_on date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_outcome_set(p_task_id uuid, p_outcome text, p_note text, p_on date) TO authenticated;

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
  if coalesce(current_setting('geas.importing', true), '') <> 'on' and (t.outcome is not null
    or (t.kind = 'evento' and exists (select 1 from public.task_events where id = t.event_id and outcome = 'cancelado'))) then
    raise exception 'a_acao_esta_cancelada';
  end if;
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
    or (public.has_permission(e.group_id, 'acoes:marcar-minhas') and public.task_event_is_mine(e.id))
    -- cancelar (e desfazer) faz parte de mudar o evento; dizer que aconteceu, não
    or (p_outcome is distinct from 'realizado' and public.has_permission(e.group_id, 'acoes:editar-eventos'))) then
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
      -- códigos unidos (128 no 127) são um indicador só: grava o principal, uma vez
      insert into public.task_origins(task_id, group_id, indicator_code, position)
      select saved, p_group_id, coalesce(i.merged_into, i.code), pos from public.group_indicators i
      where i.group_id = p_group_id and i.code = item->>'code' and not exists (select 1 from public.task_origins o
        where o.task_id = saved and o.indicator_code = coalesce(i.merged_into, i.code));
      continue when not found;
    elsif item->>'kind' = 'outra' then
      if public.tasks_clean(item->>'name') is null then raise exception 'informe_o_nome_da_origem'; end if;
      -- o mesmo nome fica escrito de um jeito só no grupo: vale a grafia que já está em uso
      insert into public.task_origins(task_id, group_id, label, position)
      values (saved, p_group_id, coalesce((select o.label from public.task_origins o where o.group_id = p_group_id
        and lower(o.label) = lower(public.tasks_clean(item->>'name')) order by o.label limit 1), public.tasks_clean(item->>'name')), pos);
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

CREATE OR REPLACE FUNCTION public.task_snapshot(p_task_id uuid) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select to_jsonb(t) - 'group_id' - 'created_at' - 'updated_at'
    || jsonb_build_object(
      'responsibles', (select coalesce(jsonb_agg(jsonb_build_object('associate_id', r.associate_id, 'area_id', r.area_id,
        'service', r.service) order by r.position), '[]')
        from public.task_responsibles r where r.task_id = t.id),
      'origins', (select coalesce(jsonb_agg(jsonb_build_object('code', o.indicator_code, 'name', o.label) order by o.position), '[]')
        from public.task_origins o where o.task_id = t.id),
      'sections', (select coalesce(jsonb_agg(s.section_id), '[]') from public.task_sections s where s.task_id = t.id),
      'people', (select coalesce(jsonb_agg(p.associate_id order by p.position), '[]') from public.task_people p where p.task_id = t.id),
      'stages', (select coalesce(jsonb_agg(jsonb_build_object('label', s.label, 'starts_on', s.starts_on, 'ends_on', s.ends_on)
        order by s.position), '[]') from public.task_stages s where s.task_id = t.id))
  from public.tasks t where t.id = p_task_id;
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

CREATE OR REPLACE FUNCTION public.import_tasks(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_event uuid;
  v_task uuid;
  v_saved uuid;
  v_code text;
  v_pending text[];
  created integer := 0;
  updated integer := 0;
begin
  if not public.can_import_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_acoes'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception '%', public.err('nao_ha_programa_de_grupo_de', jsonb_build_array(r->>'year')); end if;
      v_event := nullif(r->>'event_id', '')::uuid;
      if v_event is null and nullif(r->>'event_title', '') is not null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(r->>'event_title') and e.starts_on = (r->>'event_starts_on')::date;
        if v_event is null then raise exception '%', public.err('evento_nao_encontrado_2', jsonb_build_array(r->>'event_title')); end if;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_task := nullif(r->>'id', '')::uuid;
      if v_task is null and v_code is not null then
        select t.id into v_task from public.tasks t where t.plan_id = v_plan and lower(t.import_code) = lower(v_code);
      end if;
      if v_task is null then
        select t.id into v_task from public.tasks t
        where t.plan_id = v_plan and t.kind = (r->>'kind')::public.task_kind and lower(t.title) = lower(trim(r->>'title'))
          and t.event_id is not distinct from v_event and (v_code is null or t.import_code is null)
        limit 1;
      end if;
      perform public.import_set_id('tasks', (r->>'presetId')::uuid);
      v_pending := null;
      if r ? 'responsible_pending' then
        select coalesce(pending_fields, '{}') into v_pending from public.tasks where id = v_task;
        v_pending := array(select f from unnest(coalesce(v_pending, '{}')) f where f <> 'responsavel');
        if (r->>'responsible_pending')::boolean then v_pending := v_pending || 'responsavel'::text; end if;
      end if;
      if r ? 'date_pending' then
        if v_pending is null then select coalesce(pending_fields, '{}') into v_pending from public.tasks where id = v_task; end if;
        v_pending := array(select f from unnest(coalesce(v_pending, '{}')) f where f <> 'data');
        if (r->>'date_pending')::boolean then v_pending := v_pending || 'data'::text; end if;
      end if;
      v_saved := public.task_save(p_group_id, v_task, v_plan, (r->>'kind')::public.task_kind,
        (r->>'cadence')::public.task_cadence, r->>'title', r->>'short', v_event, nullif(r->>'starts_on', '')::date,
        nullif(r->>'due_on', '')::date, r->>'date_text',
        coalesce(array(select jsonb_array_elements_text(r->'months'))::smallint[], '{}'),
        public.import_task_section_ids(p_group_id, r->'section_ids'),
        nullif(r->>'remind_days', '')::int, r->>'notes', r->'responsibles', coalesce(r->'origins', '[]'),
        coalesce(nullif(r->>'unit', ''), 'grupo'), coalesce((r->>'group_line')::boolean, false),
        coalesce(array(select jsonb_array_elements_text(r->'people'))::uuid[], '{}'),
        coalesce(nullif(r->>'due_kind', ''), 'dia'), coalesce(r->'stages', '[]'), v_pending,
        nullif(r->>'event_date_label', ''));
      if v_code is not null then
        update public.tasks set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      if r ? 'color' then perform public.task_color_set(v_saved, nullif(r->>'color', '')); end if;
      if r ? 'outcome' then
        perform public.task_outcome_set(v_saved, nullif(r->>'outcome', ''), r->>'outcome_note', nullif(r->>'outcome_on', '')::date);
      end if;
      perform public.import_set_id('tasks', null);
      if v_task is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception '%', public.err('acoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('ações novas', created, 'ações atualizadas', updated);
end;
$$;

commit;
