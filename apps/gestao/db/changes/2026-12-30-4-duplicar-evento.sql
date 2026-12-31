-- Ações, etapa 3 do ano único (docs/acoes/plano-ano-unico.md): duplicar um evento, em uma ou várias datas.
begin;

-- Duplicar um evento ---------------------------------------------------------------------------------------------------

-- Cópias de um evento no mesmo ano, uma por data de p_copies ([{starts_on, date_pending}]), numa transação só. Vão o
-- órgão, o local, o horário, as seções, a cor, as partes e o acompanhamento, com a mesma antecedência em meses. Não vão
-- as marcas, o tema, as inscrições, o link, a observação, as datas alternativas nem a situação. Quem cria eventos no ano duplica
-- (task_event_save confere).
CREATE OR REPLACE FUNCTION public.task_event_duplicate(p_event_id uuid, p_copies jsonb) RETURNS uuid[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.task_events; t public.tasks; plan public.task_plans; item jsonb; day date; shift int; lead int;
  saved uuid; created uuid[] := '{}'; pending text[];
begin
  select * into e from public.task_events where id = p_event_id;
  if e.id is null or not public.has_permission(e.group_id, 'acoes:criar') then raise exception 'evento_nao_encontrado_ou_sem_permissao'; end if;
  -- duas pessoas (ou dois cliques) duplicando ao mesmo tempo: a segunda espera e encontra as cópias da primeira
  select * into plan from public.task_plans where id = e.plan_id for update;
  if jsonb_typeof(coalesce(p_copies, '[]')) <> 'array' or jsonb_array_length(coalesce(p_copies, '[]')) = 0 then
    raise exception 'informe_a_data_de_cada_copia';
  end if;
  if jsonb_array_length(p_copies) > 24 then raise exception 'no_maximo_24_copias'; end if;
  select * into t from public.tasks where event_id = e.id and kind = 'evento';
  lead := (extract(year from age(date_trunc('month', e.starts_on), date_trunc('month', t.starts_on))) * 12
    + extract(month from age(date_trunc('month', e.starts_on), date_trunc('month', t.starts_on))))::int;
  for item in select value from jsonb_array_elements(p_copies) loop
    day := nullif(item->>'starts_on', '')::date;
    if day is null then raise exception 'informe_a_data_de_cada_copia'; end if;
    if day < plan.starts_on or day > make_date(plan.year, 12, 31) then
      raise exception '%', public.err('a_copia_fica_fora_do_ano', jsonb_build_array(plan.year));
    end if;
    -- nome e data distinguem os eventos na importação por CSV
    if exists (select 1 from public.task_events x where x.plan_id = e.plan_id and x.starts_on = day
      and lower(x.title) = lower(e.title)) then
      raise exception '%', public.err('ja_existe_este_evento_na_data', jsonb_build_array(to_char(day, 'DD/MM/YYYY')));
    end if;
    shift := day - e.starts_on;
    saved := public.task_event_save(e.group_id, null, e.plan_id, e.organizer_id, e.title, e.short, day, e.ends_on + shift,
      e.time_text, e.location, null, null, null, null,
      array(select section_id from public.task_event_sections where event_id = e.id));
    pending := array(select f from unnest(e.pending_fields) f where f in ('horario', 'local'))
      || case when coalesce((item->>'date_pending')::boolean, false) then array['data'] else '{}'::text[] end;
    perform public.task_pending_set('evento', saved, pending);
    perform public.task_event_color_set(saved, e.color);
    if exists (select 1 from public.task_event_parts where event_id = e.id) then
      perform public.task_event_parts_set(saved, (select jsonb_agg(jsonb_build_object('mode', mode,
        'starts_on', starts_on + shift, 'ends_on', ends_on + shift, 'location', location) order by starts_on, position)
        from public.task_event_parts where event_id = e.id));
    end if;
    if t.id is not null then
      perform public.task_save(e.group_id, null, e.plan_id, 'evento', t.cadence, t.title, t.short, saved,
        (date_trunc('month', day) - make_interval(months => greatest(coalesce(lead, 0), 0)))::date, null, null, t.months,
        array(select section_id from public.task_sections where task_id = t.id), t.remind_days, null,
        (select coalesce(jsonb_agg(jsonb_build_object('associate_id', associate_id, 'area_id', area_id, 'service', service)
          order by position), '[]') from public.task_responsibles where task_id = t.id),
        (select coalesce(jsonb_agg(case when indicator_code is not null
          then jsonb_build_object('kind', 'indicador', 'code', indicator_code)
          else jsonb_build_object('kind', 'outra', 'name', label) end order by position), '[]')
          from public.task_origins where task_id = t.id),
        t.unit, t.group_line, array(select associate_id from public.task_people where task_id = t.id order by position),
        'dia', '[]',
        case when 'responsavel' = any(t.pending_fields)
          or not exists (select 1 from public.task_responsibles where task_id = t.id)
          then array['responsavel'] else '{}'::text[] end);
    end if;
    created := created || saved;
  end loop;
  return created;
end;
$$;
REVOKE ALL ON FUNCTION public.task_event_duplicate(p_event_id uuid, p_copies jsonb) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_duplicate(p_event_id uuid, p_copies jsonb) TO authenticated;

commit;
