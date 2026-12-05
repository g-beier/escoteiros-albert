-- 066 — Mover um item de controle para outra diretoria arrastando. Até aqui `control_item_place` só reordenava
-- dentro da diretoria do item (trocar de diretoria só pelo diálogo de edição). Agora recebe a diretoria de destino
-- (opcional; nula = a do item): o item entra nela na posição pedida e as duas diretorias ficam numeradas 1..n.

drop function public.control_item_place(uuid, integer);

create function public.control_item_place(p_item_id uuid, p_position integer, p_directorate public.directorate default null)
  returns void
  language plpgsql security definer set search_path to '' as $$
declare item public.control_items%rowtype; target_dir public.directorate; total int; target int; old_position int;
begin
  select * into item from public.control_items where id = p_item_id for update;
  if item.id is null or not public.can_manage_associates(item.group_id) then raise exception 'Item não encontrado ou sem permissão'; end if;
  if p_position is null then raise exception 'Informe a posição'; end if;
  target_dir := coalesce(p_directorate, item.directorate);
  perform public.control_items_renumber(item.group_id, item.directorate);
  select position into old_position from public.control_items where id = item.id;
  if target_dir = item.directorate then
    select count(*) into total from public.control_items where group_id = item.group_id and directorate = item.directorate;
    target := least(greatest(p_position, 1), total);
    if target = old_position then return; end if;
    if target < old_position then
      update public.control_items set position = position + 1
      where group_id = item.group_id and directorate = item.directorate and position >= target and position < old_position;
    else
      update public.control_items set position = position - 1
      where group_id = item.group_id and directorate = item.directorate and position > old_position and position <= target;
    end if;
    update public.control_items set position = target, updated_at = now() where id = item.id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (item.group_id, auth.uid(), 'control_item.placed', 'control_item', item.id::text,
      jsonb_build_object('from', old_position, 'to', target));
    return;
  end if;
  -- outra diretoria: sai da antiga (que se renumera) e abre espaço na nova
  perform public.control_items_renumber(item.group_id, target_dir);
  select count(*) into total from public.control_items where group_id = item.group_id and directorate = target_dir;
  target := least(greatest(p_position, 1), total + 1);
  update public.control_items set position = position + 1
  where group_id = item.group_id and directorate = target_dir and position >= target;
  update public.control_items set directorate = target_dir, position = target, updated_at = now() where id = item.id;
  perform public.control_items_renumber(item.group_id, item.directorate);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (item.group_id, auth.uid(), 'control_item.placed', 'control_item', item.id::text,
    jsonb_build_object('from', old_position, 'to', target,
      'from_directorate', item.directorate, 'to_directorate', target_dir));
end;
$$;

revoke all on function public.control_item_place(uuid, integer, public.directorate) from public;
grant all on function public.control_item_place(uuid, integer, public.directorate) to authenticated;
