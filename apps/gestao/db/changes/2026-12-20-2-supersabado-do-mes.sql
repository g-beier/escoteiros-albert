-- Supersábado do mês: uma data de destaque opcional por mês do plano (Configurações › Plano do ano).
begin;

alter table public.task_plan_months add column if not exists super_saturday date;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'task_plan_months_super_saturday') then
    alter table public.task_plan_months add constraint task_plan_months_super_saturday CHECK (((super_saturday IS NULL) OR ((EXTRACT(isodow FROM super_saturday) = (6)::numeric) AND (date_trunc('month'::text, (super_saturday)::timestamp with time zone) = (month)::timestamp with time zone))));
  end if;
end $$;

drop function if exists public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text);

CREATE OR REPLACE FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text, p_super_saturday date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare p public.task_plans%rowtype; m date := date_trunc('month', p_month)::date;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'plano_nao_encontrado'; end if;
  perform public.tasks_require_manage(p.group_id);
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

CREATE OR REPLACE FUNCTION public.task_plan_months_save(p_plan_id uuid, p_months jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m jsonb; saved integer := 0;
begin
  if jsonb_typeof(coalesce(p_months, '[]')) <> 'array' then raise exception 'meses_invalidos'; end if;
  if jsonb_array_length(p_months) > 24 then raise exception 'no_maximo_24_meses_por_vez'; end if;
  for m in select value from jsonb_array_elements(p_months) loop
    perform public.task_plan_month_save(p_plan_id, (m->>'month')::date, nullif(m->>'service_section_id', '')::uuid,
      m->>'notes', nullif(m->>'super_saturday', '')::date);
    saved := saved + 1;
  end loop;
  return saved;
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
        months := months + 1;
      end if;
    exception when others then
      raise exception '%', public.err('acoes_plano_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('planos', plans, 'meses', months);
end;
$$;

REVOKE ALL ON FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text, p_super_saturday date) FROM PUBLIC;
GRANT ALL ON FUNCTION public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text, p_super_saturday date) TO authenticated;

commit;
