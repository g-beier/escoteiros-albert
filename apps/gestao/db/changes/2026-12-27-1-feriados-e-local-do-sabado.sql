-- Calendário: feriado marcado no evento (pinta o sábado próximo) e onde é a atividade de cada sábado do plano.
begin;

-- só na criação da coluna: marca os feriados já cadastrados nas datas especiais (rodar de novo não desfaz quem desmarcou)
do $$
begin
  if not exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'task_events' and column_name = 'holiday') then
    alter table public.task_events add column holiday boolean default false not null;
    update public.task_events e set holiday = true
    from public.task_organizers o
    where o.id = e.organizer_id and o.commemorative
      and e.title ~* '(confraterniza[çc][ãa]o universal|navegantes|carnaval|sexta-feira (da paix[ãa]o|santa)|tiradentes|dia do trabalh|corpus christi|independ[êe]ncia|farrapos|farroupilha|aparecida|finados|proclama[çc][ãa]o da rep[úu]blica|consci[êe]ncia negra|^natal$)';
  end if;
end $$;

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
    e.holiday
   FROM ((public.task_events e
     JOIN public.task_plans p ON ((p.id = e.plan_id)))
     JOIN public.task_organizers o ON ((o.id = e.organizer_id)));

CREATE TABLE IF NOT EXISTS public.task_plan_saturdays (
    plan_id uuid NOT NULL,
    saturday date NOT NULL,
    group_id uuid NOT NULL,
    place text NOT NULL,
    CONSTRAINT task_plan_saturdays_day CHECK ((EXTRACT(isodow FROM saturday) = (6)::numeric)),
    CONSTRAINT task_plan_saturdays_place CHECK ((place = ANY (ARRAY['sede'::text, 'extrassede'::text, 'adultos'::text]))),
    CONSTRAINT task_plan_saturdays_pkey PRIMARY KEY (plan_id, saturday),
    CONSTRAINT task_plan_saturdays_group_id_fkey FOREIGN KEY (group_id) REFERENCES public.groups(id) ON DELETE CASCADE,
    CONSTRAINT task_plan_saturdays_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.task_plans(id) ON DELETE CASCADE
);
ALTER TABLE public.task_plan_saturdays ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tasks readers read task_plan_saturdays" ON public.task_plan_saturdays;
CREATE POLICY "tasks readers read task_plan_saturdays" ON public.task_plan_saturdays FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_tasks'::text) AS my_group_ids)::uuid[])));
REVOKE ALL ON TABLE public.task_plan_saturdays FROM PUBLIC, authenticated;
GRANT SELECT ON TABLE public.task_plan_saturdays TO authenticated;

CREATE OR REPLACE FUNCTION public.task_event_holiday_set(p_id uuid, p_on boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Feriado: o Calendário pinta de cinza o sábado próximo. Função própria, como a cor: salvar o evento ou reimportar o CSV
-- sem a coluna não apaga a marca.
declare v_on boolean := coalesce(p_on, false); e public.task_events%rowtype;
begin
  e := public.task_event_for_edit(p_id);
  if e.holiday = v_on then return; end if;
  update public.task_events set holiday = v_on, updated_at = now() where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.updated', 'task_event', e.id,
    jsonb_build_object('before', jsonb_build_object('holiday', e.holiday), 'after', jsonb_build_object('holiday', v_on)));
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
  perform public.tasks_require_manage(p.group_id);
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

CREATE OR REPLACE FUNCTION public.import_task_events(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  v_plan uuid;
  v_organizer uuid;
  v_event uuid;
  v_saved uuid;
  v_code text;
  created integer := 0;
  updated integer := 0;
  organizers integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'so_editores_das_acoes_importam_eventos'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception '%', public.err('nao_ha_programa_de_grupo_de', jsonb_build_array(r->>'year')); end if;
      select id into v_organizer from public.task_organizers
      where group_id = p_group_id and lower(name) = lower(trim(r->>'organizer'));
      if v_organizer is null then
        v_organizer := public.task_organizer_save(p_group_id, null, trim(r->>'organizer'), null, true, false);
        organizers := organizers + 1;
      end if;
      v_code := nullif(trim(r->>'import_code'), '');
      v_event := nullif(r->>'id', '')::uuid;
      -- id de outro banco (exportar tudo → importar): o evento novo nasce com ele
      perform public.import_set_id('task_events', (r->>'presetId')::uuid);
      if v_event is null and v_code is not null then
        select e.id into v_event from public.task_events e where e.plan_id = v_plan and lower(e.import_code) = lower(v_code);
      end if;
      if v_event is null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(trim(r->>'title')) and e.starts_on = (r->>'starts_on')::date
          and (v_code is null or e.import_code is null);
      end if;
      v_saved := public.task_event_save(p_group_id, v_event, v_plan, v_organizer, r->>'title', r->>'short',
        (r->>'starts_on')::date, nullif(r->>'ends_on', '')::date, r->>'time_text', r->>'location', r->>'theme',
        nullif(r->>'registration_until', '')::date, r->>'link', r->>'notes',
        public.import_task_section_ids(p_group_id, r->'section_ids'));
      if v_code is not null then
        update public.task_events set import_code = v_code where id = v_saved and import_code is distinct from v_code;
      end if;
      perform public.import_set_id('task_events', null);
      if r ? 'parts' then perform public.task_event_parts_set(v_saved, r->'parts'); end if;
      if r ? 'alternatives' then perform public.task_event_alternatives_set(v_saved, r->'alternatives'); end if;
      if r ? 'pending_fields' then
        perform public.task_pending_set('evento', v_saved, array(select jsonb_array_elements_text(r->'pending_fields')));
      end if;
      if r ? 'outcome' then perform public.task_event_outcome_set(v_saved, nullif(r->>'outcome', '')); end if;
      if r ? 'color' then perform public.task_event_color_set(v_saved, nullif(r->>'color', '')); end if;
      if r ? 'holiday' then perform public.task_event_holiday_set(v_saved, (r->>'holiday')::boolean); end if;
      -- supersábado: é do mês do plano (Plano do ano); o evento só o liga ou desliga na data em que começa
      if r ? 'super_saturday' then
        perform public.task_plan_super_saturday_set(v_plan, (r->>'starts_on')::date, (r->>'super_saturday')::boolean);
      end if;
      if v_event is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception '%', public.err('acoes_eventos_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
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
  perform public.tasks_require_manage(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select * into p from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if p.id is null or r ?| array['title', 'startsOn', 'status', 'planNotes'] then
        perform public.task_plan_save(p_group_id, p.id, (r->>'year')::int, coalesce(r->>'title', p.title),
          coalesce((r->>'startsOn')::date, p.starts_on, make_date((r->>'year')::int - 1, 11, 1)),
          coalesce(r->>'status', p.status), case when r ? 'planNotes' then r->>'planNotes' else p.notes end);
        plans := plans + 1;
        select * into p from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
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

REVOKE ALL ON FUNCTION public.task_event_holiday_set(p_id uuid, p_on boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_event_holiday_set(p_id uuid, p_on boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.task_plan_saturday_place_set(p_plan_id uuid, p_day date, p_place text) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_plan_saturday_place_set(p_plan_id uuid, p_day date, p_place text) TO authenticated;

commit;
