-- 042 — Ações: os meses do plano não têm tema (apps/gestao/docs/acoes/modelo.md).
--
-- A aba "Temas" do Doc 04 é a pauta do Indaba (decisões espalhadas), não um tema por mês. O que é de cada mês é só a
-- seção de serviço (e uma observação). O "tema" que existe é o assunto da reunião mensal do CDE, e ela é um evento do
-- órgão do grupo, com o tema no campo Tema do evento (`task_events.theme`). Sai `task_plan_months.theme`.

drop function public.task_plan_month_save(uuid, date, uuid, text, text);

alter table public.task_plan_months drop constraint task_plan_months_theme;
alter table public.task_plan_months drop column theme;

/** Um mês do plano: seção de serviço e observação (vazios apagam). */
create function public.task_plan_month_save(p_plan_id uuid, p_month date, p_service_section_id uuid, p_notes text)
  returns void
  language plpgsql security definer set search_path to '' as $$
declare p public.task_plans%rowtype; m date := date_trunc('month', p_month)::date;
begin
  select * into p from public.task_plans where id = p_plan_id;
  if p.id is null then raise exception 'Plano não encontrado'; end if;
  perform public.tasks_require_manage(p.group_id);
  perform public.tasks_section_of_group(p.group_id, p_service_section_id);
  if m is null then raise exception 'Informe o mês'; end if;
  if p_service_section_id is null and public.tasks_clean(p_notes) is null then
    delete from public.task_plan_months where plan_id = p.id and month = m;
  else
    insert into public.task_plan_months(plan_id, month, group_id, service_section_id, notes)
    values (p.id, m, p.group_id, p_service_section_id, public.tasks_clean(p_notes))
    on conflict (plan_id, month) do update set service_section_id = excluded.service_section_id, notes = excluded.notes;
  end if;
  perform public.tasks_audit(p.group_id, 'task_plan.month_saved', 'task_plan', p.id,
    jsonb_build_object('month', m, 'service_section_id', p_service_section_id));
end;
$$;

revoke all on function public.task_plan_month_save(uuid, date, uuid, text) from public;
grant execute on function public.task_plan_month_save(uuid, date, uuid, text) to authenticated;
