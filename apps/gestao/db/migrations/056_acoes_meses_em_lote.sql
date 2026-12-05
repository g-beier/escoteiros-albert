-- Ações: as seções de serviço (e observações) dos meses do plano são salvas juntas, num rascunho da tabela inteira
-- (Configurações › Plano do ano), numa transação só.

/** Vários meses do plano: `[{month, service_section_id, notes}]`, cada um como `task_plan_month_save`. */
create function public.task_plan_months_save(p_plan_id uuid, p_months jsonb) returns integer
  language plpgsql security definer set search_path to '' as $$
declare m jsonb; saved integer := 0;
begin
  if jsonb_typeof(coalesce(p_months, '[]')) <> 'array' then raise exception 'Meses inválidos'; end if;
  if jsonb_array_length(p_months) > 24 then raise exception 'No máximo 24 meses por vez'; end if;
  for m in select value from jsonb_array_elements(p_months) loop
    perform public.task_plan_month_save(p_plan_id, (m->>'month')::date, nullif(m->>'service_section_id', '')::uuid,
      m->>'notes');
    saved := saved + 1;
  end loop;
  return saved;
end;
$$;

revoke all on function public.task_plan_months_save(uuid, jsonb) from public;
grant execute on function public.task_plan_months_save(uuid, jsonb) to authenticated;
