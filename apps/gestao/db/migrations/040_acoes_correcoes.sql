-- 040 — Ações: correções da revisão do PR das Ações.
--
-- 1. import_task_events ainda chamava task_organizer_save com 5 argumentos (assinatura de 032, trocada em 035 e 036):
--    importar um evento de um órgão novo falhava. Agora chama a assinatura atual (órgão de fora, não comemorativo).
-- 2. task_event_delete apagava toda ação ligada ao evento, inclusive as de outros tipos e de outras pessoas, sem
--    auditar cada uma. Agora apaga só a ação do próprio evento (`kind = evento`), auditando, e recusa enquanto houver
--    outras ações ligadas a ele (desligue-as ou exclua-as antes).

create or replace function public.import_task_events(p_group_id uuid, p_rows jsonb) returns jsonb
  language plpgsql security definer set search_path to '' as $$
declare
  r jsonb;
  v_plan uuid;
  v_organizer uuid;
  v_event uuid;
  created integer := 0;
  updated integer := 0;
  organizers integer := 0;
begin
  if not public.can_manage_tasks(p_group_id) then raise exception 'Só Editores das Ações importam eventos'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      select id into v_plan from public.task_plans where group_id = p_group_id and year = (r->>'year')::int;
      if v_plan is null then raise exception 'não há Programa de Grupo de %', r->>'year'; end if;
      select id into v_organizer from public.task_organizers
      where group_id = p_group_id and lower(name) = lower(trim(r->>'organizer'));
      if v_organizer is null then
        v_organizer := public.task_organizer_save(p_group_id, null, trim(r->>'organizer'), null, true, false);
        organizers := organizers + 1;
      end if;
      v_event := nullif(r->>'id', '')::uuid;
      if v_event is null then
        select e.id into v_event from public.task_events e
        where e.plan_id = v_plan and lower(e.title) = lower(trim(r->>'title')) and e.starts_on = (r->>'starts_on')::date;
      end if;
      perform public.task_event_save(p_group_id, v_event, v_plan, v_organizer, r->>'title', r->>'short',
        (r->>'starts_on')::date, nullif(r->>'ends_on', '')::date, r->>'time_text', r->>'location', r->>'theme',
        coalesce((r->>'highlight')::boolean, false), nullif(r->>'registration_until', '')::date, r->>'link',
        coalesce((r->>'attendance')::boolean, false), r->>'notes',
        coalesce(array(select jsonb_array_elements_text(r->'section_ids'))::uuid[], '{}'));
      if v_event is null then created := created + 1; else updated := updated + 1; end if;
    exception when others then
      raise exception 'acoes-eventos.csv, linha %: %', r->>'line', sqlerrm;
    end;
  end loop;
  return jsonb_build_object('eventos novos', created, 'eventos atualizados', updated, 'órgãos', organizers);
end;
$$;

/** Apaga um evento e a ação dele (`kind = evento`, auditada); recusa se outras ações apontam para ele. */
create or replace function public.task_event_delete(p_event_id uuid) returns void
  language plpgsql security definer set search_path to '' as $$
declare e public.task_events%rowtype; before jsonb; t record; others text;
begin
  e := public.task_event_for_edit(p_event_id);
  select string_agg(format('“%s”', x.title), ', ' order by x.title) into others
  from public.tasks x where x.event_id = e.id and x.kind <> 'evento';
  if others is not null then
    raise exception 'Há ações ligadas a este evento: %. Desligue-as do evento ou exclua-as antes.', others;
  end if;
  before := public.task_event_snapshot(e.id);
  for t in select x.id from public.tasks x where x.event_id = e.id loop
    perform public.tasks_audit(e.group_id, 'task.deleted', 'task', t.id,
      jsonb_build_object('before', public.task_snapshot(t.id), 'reason', 'evento excluído'));
    delete from public.tasks where id = t.id;
  end loop;
  delete from public.task_events where id = e.id;
  perform public.tasks_audit(e.group_id, 'task_event.deleted', 'task_event', e.id, jsonb_build_object('before', before));
end;
$$;
