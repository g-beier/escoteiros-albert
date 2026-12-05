-- O evento e as ações escolhidas são excluídos juntos. As demais ações são desvinculadas.
create or replace function public.task_event_delete(p_event_id uuid, p_delete_task_ids uuid[]) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype; before jsonb; task_before jsonb; t record;
begin
  e := public.task_event_for_edit(p_event_id);
  before := public.task_event_snapshot(e.id);
  p_delete_task_ids := coalesce(p_delete_task_ids, '{}');
  if exists (
    select 1 from unnest(p_delete_task_ids) as requested(id)
    where not exists (select 1 from public.tasks where id = requested.id and event_id = e.id)
  ) then
    raise exception 'Uma ação selecionada não está mais vinculada ao evento. Atualize a lista e tente novamente.';
  end if;

  for t in select x.id from public.tasks x where x.event_id = e.id order by x.id for update loop
    task_before := public.task_snapshot(t.id);
    if t.id = any(p_delete_task_ids) then
      perform public.task_delete(t.id);
      continue;
    end if;

    update public.tasks set
      event_id = null,
      due_on = case when kind = 'evento' then coalesce(due_on, e.ends_on, e.starts_on) else due_on end,
      updated_at = now()
    where id = t.id;
    perform public.tasks_audit(e.group_id, 'task.updated', 'task', t.id,
      jsonb_build_object('before', task_before, 'after', public.task_snapshot(t.id), 'reason', 'evento excluído'));
  end loop;

  -- Confere de novo os vínculos selecionados, inclusive se outra sessão desvinculou uma ação.
  if exists (select 1 from public.tasks where id = any(p_delete_task_ids)) then
    raise exception 'Uma ação selecionada não está mais vinculada ao evento. Atualize a lista e tente novamente.';
  end if;

  delete from public.task_events where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.deleted', 'task_event', e.id, jsonb_build_object('before', before));
end;
$$;

revoke all on function public.task_event_delete(uuid, uuid[]) from public;
grant execute on function public.task_event_delete(uuid, uuid[]) to authenticated;

create or replace function public.task_event_delete(p_event_id uuid) returns void
  language sql security invoker set search_path to '' as $$
  select public.task_event_delete(p_event_id, '{}'::uuid[]);
$$;
