begin;

-- Serializa a escrita de saldo com a troca de controle. Lotes históricos continuam no banco.
create or replace function public.inventory_require_lot_tracking() returns trigger
language plpgsql security definer set search_path to '' as $$
declare tracking public.inventory_tracking;
begin
  if new.quantity = 0 and not new.for_sale then return new; end if;
  select m.tracking into tracking from public.inventory_materials m where m.id = new.material_id for share;
  if tracking is distinct from 'lot' then
    raise exception 'este_material_e_controlado_por_peca_cadastre_as_pecas';
  end if;
  return new;
end;
$$;
revoke all on function public.inventory_require_lot_tracking() from public;

drop trigger if exists inventory_require_lot_tracking on public.inventory_lots;
create trigger inventory_require_lot_tracking
before insert or update of material_id, quantity, for_sale on public.inventory_lots
for each row execute function public.inventory_require_lot_tracking();

-- O snapshot é o saldo que a pessoa conferiu. As peças e a mudança de controle são confirmadas juntas.
create or replace function public.inventory_convert_to_units(p_material_id uuid, p_expected jsonb) returns integer
language plpgsql security definer set search_path to '' as $$
declare
  material public.inventory_materials;
  snapshot jsonb;
  converted integer;
begin
  select * into material from public.inventory_materials where id = p_material_id for update;
  if material.id is null or not public.can_edit_inventory(material.group_id) then
    raise exception 'material_nao_encontrado_ou_sem_permissao';
  end if;
  if material.tracking <> 'lot' then raise exception 'material_ja_controlado_por_peca'; end if;

  perform 1 from public.inventory_lots where material_id = p_material_id order by id for update;
  -- Uma venda vigente ainda pode devolver saldo ao lote via Financeiro.
  if exists (select 1 from public.entry_sale_draws where material_id = p_material_id) then
    raise exception 'conversao_material_com_venda_vigente';
  end if;

  select coalesce(jsonb_object_agg(id, jsonb_build_array(location_id, quantity)), '{}'::jsonb),
         coalesce(sum(quantity), 0)::integer
  into snapshot, converted
  from public.inventory_lots where material_id = p_material_id and quantity > 0;
  if snapshot is distinct from p_expected then raise exception 'saldo_mudou_antes_da_conversao'; end if;

  insert into public.inventory_units(group_id, material_id, location_id, description, condition,
    unit_value_cents, acquired_on, origin, supplier, invoice, notes)
  select l.group_id, l.material_id, l.location_id, l.variant, l.condition,
    l.unit_value_cents, l.acquired_on, l.origin, l.supplier, l.invoice, l.notes
  from public.inventory_lots l cross join lateral generate_series(1, l.quantity)
  where l.material_id = p_material_id and l.quantity > 0;

  update public.inventory_lots set quantity = 0, for_sale = false, sale_price_cents = null, updated_at = now()
  where material_id = p_material_id and (quantity > 0 or for_sale);
  update public.inventory_materials set tracking = 'unit', consumable = false, updated_at = now()
  where id = p_material_id;

  perform public.inventory_log(material.group_id, 'edicao', p_material_id, null, null, converted,
    null, null, null, null, null, null,
    jsonb_build_object('action', 'material_converted_to_units', 'lots', snapshot,
      'before', jsonb_build_object('tracking', 'lot', 'consumable', material.consumable),
      'after', jsonb_build_object('tracking', 'unit', 'consumable', false)));
  return converted;
end;
$$;
revoke all on function public.inventory_convert_to_units(uuid, jsonb) from public;
grant execute on function public.inventory_convert_to_units(uuid, jsonb) to authenticated;

commit;
