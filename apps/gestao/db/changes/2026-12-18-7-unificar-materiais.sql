begin;

-- Unifica dois materiais com o mesmo controle (Editor do Inventário): lotes, peças, contagens, movimentações, posições
-- e itens vendidos do repetido (`p_drop`) passam para o que fica (`p_keep`), como estão (lotes não se juntam); contagens
-- do mesmo ano e divisão somam. O cadastro do que fica não muda; o repetido é excluído. Devolve o nome do excluído.
create or replace function public.inventory_merge_materials(p_keep uuid, p_drop uuid) returns text
language plpgsql security definer set search_path to '' as $$
declare
  keep public.inventory_materials;
  dropped public.inventory_materials;
  lots int;
  units int;
begin
  if p_keep is null or p_drop is null or p_keep = p_drop then raise exception 'escolha_dois_materiais_diferentes'; end if;
  -- trava os dois na mesma ordem (sem deadlock com outra unificação ao contrário)
  perform 1 from public.inventory_materials where id in (p_keep, p_drop) order by id for update;
  select * into keep from public.inventory_materials where id = p_keep;
  select * into dropped from public.inventory_materials where id = p_drop;
  if keep.id is null or dropped.id is null or keep.group_id <> dropped.group_id then raise exception 'material_nao_encontrado'; end if;
  if not public.can_manage_inventory(keep.group_id) then raise exception 'sem_permissao_para_unificar_materiais'; end if;
  if keep.tracking <> dropped.tracking then raise exception 'unifique_materiais_com_o_mesmo_controle'; end if;

  update public.inventory_counts k set quantity = k.quantity + d.quantity,
    notes = nullif(left(concat_ws(' · ', k.notes, d.notes), 500), '')
  from public.inventory_counts d
  where k.material_id = p_keep and d.material_id = p_drop and k.group_id = d.group_id and k.year = d.year and k.location_id = d.location_id;
  delete from public.inventory_counts d where d.material_id = p_drop and exists (
    select 1 from public.inventory_counts k where k.material_id = p_keep and k.group_id = d.group_id and k.year = d.year and k.location_id = d.location_id);
  update public.inventory_counts set material_id = p_keep where material_id = p_drop;

  delete from public.inventory_material_positions d where d.material_id = p_drop and exists (
    select 1 from public.inventory_material_positions k where k.material_id = p_keep and k.location_id = d.location_id);
  update public.inventory_material_positions set material_id = p_keep where material_id = p_drop;

  update public.inventory_lots set material_id = p_keep where material_id = p_drop;
  get diagnostics lots = row_count;
  update public.inventory_units set material_id = p_keep where material_id = p_drop;
  get diagnostics units = row_count;
  update public.inventory_movements set material_id = p_keep where material_id = p_drop;
  update public.entry_sale_items set material_id = p_keep where material_id = p_drop;
  update public.entry_sale_draws set material_id = p_keep where material_id = p_drop;

  perform public.inventory_log(keep.group_id, 'edicao', p_keep, null, null, null, null, null, null, null, null, null,
    jsonb_build_object('action', 'material_merged', 'merged_name', dropped.name, 'merged_id', p_drop, 'lots', lots, 'units', units));
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (keep.group_id, auth.uid(), 'inventory.material_merged', 'inventory_material', p_keep::text,
    jsonb_build_object('name', keep.name, 'merged_name', dropped.name, 'merged_id', p_drop, 'lots', lots, 'units', units));
  delete from public.inventory_materials where id = p_drop;
  return dropped.name;
end;
$$;
revoke all on function public.inventory_merge_materials(uuid, uuid) from public;
grant all on function public.inventory_merge_materials(uuid, uuid) to authenticated;

-- Unifica vários materiais em um (ações em lote da lista): cada um de `p_drops` passa para `p_keep`, numa transação só.
create or replace function public.inventory_merge_materials_many(p_keep uuid, p_drops uuid[]) returns integer
language plpgsql security definer set search_path to '' as $$
declare drop_id uuid; merged int := 0;
begin
  if coalesce(cardinality(p_drops), 0) = 0 then raise exception 'escolha_dois_materiais_diferentes'; end if;
  foreach drop_id in array (select array_agg(distinct d) from unnest(p_drops) d where d is distinct from p_keep) loop
    perform public.inventory_merge_materials(p_keep, drop_id);
    merged := merged + 1;
  end loop;
  if merged = 0 then raise exception 'escolha_dois_materiais_diferentes'; end if;
  return merged;
end;
$$;
revoke all on function public.inventory_merge_materials_many(uuid, uuid[]) from public;
grant all on function public.inventory_merge_materials_many(uuid, uuid[]) to authenticated;

commit;
