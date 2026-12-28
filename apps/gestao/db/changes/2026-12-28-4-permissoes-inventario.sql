-- Permissões por escopo, etapa 6 (docs/permissoes.md): Inventário, Lojinha e histórico passam a obedecer às permissões da
-- pessoa, não mais ao nível. Vem depois de 2026-12-28-3.
begin;
set local check_function_bodies = false;

CREATE OR REPLACE FUNCTION public.can_import_inventory(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select bool_and(public.has_permission(p_group_id, code)) from unnest(array['inventario:editar-materiais',
    'inventario:revisar-movimentacoes', 'inventario:configurar', 'lojinha:definir-precos']) code;
$$;

REVOKE ALL ON FUNCTION public.can_import_inventory(p_group_id uuid) FROM PUBLIC;
GRANT ALL ON FUNCTION public.can_import_inventory(p_group_id uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_read_inventory(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.has_permission(p_group_id, 'inventario:ver');
$$;

CREATE OR REPLACE FUNCTION public.import_inventory_divisions(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  loc public.inventory_locations%rowtype;
  loc_id uuid;
  created int := 0;
begin
  if not public.can_import_inventory(p_group_id) then raise exception 'sem_permissao_para_importar_no_inventario'; end if;
  perform public.import_inventory_wipe(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      -- Na ordem do arquivo: cada divisão nova vai para o fim das irmãs (a ordem da tela).
      loc_id := public.import_inventory_location(p_group_id, r->>'location');
      select * into loc from public.inventory_locations where id = loc_id;
      if loc.description is distinct from public.import_text(r, 'description') or loc.active is distinct from coalesce((r->>'active')::boolean, true) then
        perform public.inventory_save_location(p_group_id, loc.id, loc.parent_id, loc.name, public.import_text(r, 'description'),
          coalesce((r->>'active')::boolean, true));
      end if;
      if public.import_text(r, 'color') is not null then
        perform public.inventory_set_location_color(loc_id, public.import_text(r, 'color'));
      end if;
      created := created + 1;
    exception when others then
      raise exception '%', public.err('inventario_divisoes_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('divisions', created);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_inventory_families(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  created int := 0;
begin
  if not public.can_import_inventory(p_group_id) then raise exception 'sem_permissao_para_importar_no_inventario'; end if;
  perform public.import_inventory_wipe(p_group_id);
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      perform public.inventory_save_family(p_group_id, null, r->>'name', public.import_text(r, 'code'), coalesce((r->>'active')::boolean, true));
      created := created + 1;
    exception when others then
      raise exception '%', public.err('inventario_familias_csv_linha', jsonb_build_array(r->>'line', sqlerrm));
    end;
  end loop;
  return jsonb_build_object('families', created);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_inventory_lots(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  material uuid;
  location uuid;
  inactive uuid[] := '{}';
  y record;
  lots int := 0;
  counts int := 0;
begin
  if not public.can_import_inventory(p_group_id) then raise exception 'sem_permissao_para_importar_no_inventario'; end if;
  perform public.import_inventory_wipe(p_group_id);
  perform set_config('inventory.channel', 'importacao', true);
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      location := case when public.import_text(r, 'location') is not null then public.import_inventory_location(p_group_id, r->>'location') end;
      material := public.import_inventory_material(p_group_id, r, 'lot');
      if coalesce((r->>'quantity')::int, 0) > 0 then
        perform public.inventory_add_lot(material, location, (r->>'quantity')::int, (r->>'condition')::public.inventory_condition,
          (r->>'unitValue')::bigint, public.import_date(r, 'expires'), public.import_date(r, 'acquired'),
          coalesce((r->>'origin')::public.inventory_origin, 'nao_informada'), public.import_text(r, 'supplier'), public.import_text(r, 'invoice'),
          public.import_text(r, 'notes'), public.import_text(r, 'variant'), coalesce((r->>'forSale')::boolean, false), (r->>'salePrice')::bigint);
        lots := lots + 1;
      end if;
      perform public.import_inventory_position(p_group_id, material, location, (r->>'position')::int);
      if (r->>'materialActive')::boolean is false then inactive := inactive || material; end if;
      for y in select key, value from jsonb_each_text(coalesce(r->'counts', '{}'::jsonb)) loop
        perform public.inventory_record_count(material, location, y.key::int, y.value::int, 'Importação CSV');
        counts := counts + 1;
      end loop;
    exception when others then
      raise exception '%', public.err('inventario_lotes_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  perform set_config('inventory.channel', '', true);
  -- Material desativado: depois do saldo (desativado não recebe lote nem peça).
  update public.inventory_materials set active = false, updated_at = now() where id = any(inactive);
  return jsonb_build_object('lots', lots, 'counts', counts);
end;
$$;

CREATE OR REPLACE FUNCTION public.import_inventory_units(p_group_id uuid, p_rows jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  r jsonb;
  line int;
  material uuid;
  location uuid;
  inactive uuid[] := '{}';
  units int := 0;
begin
  if not public.can_import_inventory(p_group_id) then raise exception 'sem_permissao_para_importar_no_inventario'; end if;
  perform public.import_inventory_wipe(p_group_id);
  perform set_config('inventory.channel', 'importacao', true);
  for r in select value from jsonb_array_elements(p_rows) loop
    line := (r->>'line')::int;
    begin
      material := public.import_inventory_material(p_group_id, r, 'unit');
      location := public.import_inventory_location(p_group_id, r->>'location');
      perform public.inventory_add_unit(material, location, public.import_text(r, 'tag'), public.import_text(r, 'legacyCode'),
        public.import_text(r, 'description'), (r->>'condition')::public.inventory_condition, (r->>'unitValue')::bigint,
        public.import_date(r, 'acquired'), coalesce((r->>'origin')::public.inventory_origin, 'nao_informada'),
        public.import_text(r, 'supplier'), public.import_text(r, 'invoice'), public.import_text(r, 'notes'));
      perform public.import_inventory_position(p_group_id, material, location, (r->>'position')::int);
      if (r->>'materialActive')::boolean is false then inactive := inactive || material; end if;
      units := units + 1;
    exception when others then
      raise exception '%', public.err('inventario_pecas_csv_linha', jsonb_build_array(line, sqlerrm));
    end;
  end loop;
  perform set_config('inventory.channel', '', true);
  -- Material desativado: depois do saldo (desativado não recebe lote nem peça).
  update public.inventory_materials set active = false, updated_at = now() where id = any(inactive);
  return jsonb_build_object('units', units);
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_add_lot(p_material_id uuid, p_location_id uuid, p_quantity integer, p_condition public.inventory_condition, p_unit_value_cents bigint, p_expires_on date, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text, p_variant text DEFAULT NULL::text, p_for_sale boolean DEFAULT false, p_sale_price_cents bigint DEFAULT NULL::bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.inventory_materials; target public.inventory_lots; result uuid; merged boolean := false;
  sale boolean := coalesce(p_for_sale, false); price bigint := case when coalesce(p_for_sale, false) then p_sale_price_cents end;
begin
  select * into m from public.inventory_materials where id = p_material_id;
  if m.id is null or not public.has_permission(m.group_id, 'inventario:movimentar') then raise exception 'material_nao_encontrado_ou_sem_permissao'; end if;
  if m.tracking <> 'lot' then raise exception 'este_material_e_controlado_por_peca_cadastre_as_pecas'; end if;
  if p_quantity is null or p_quantity <= 0 then raise exception 'a_quantidade_deve_ser_positiva'; end if;
  if p_unit_value_cents is not null and p_unit_value_cents < 0 then raise exception 'o_valor_nao_pode_ser_negativo'; end if;
  if sale and not public.has_permission(m.group_id, 'lojinha:definir-precos') then raise exception 'so_o_editor_do_inventario_poe_lotes_a_venda'; end if;
  if price is not null and price < 0 then raise exception 'o_preco_de_venda_nao_pode_ser_negativo'; end if;
  perform public.inventory_check_location(m.group_id, p_location_id);
  target := public.inventory_matching_lot(m.id, p_location_id, p_condition, p_expires_on, p_variant, null, sale, price);
  if target.id is not null then
    update public.inventory_lots set quantity = quantity + p_quantity,
      unit_value_cents = public.inventory_merged_value(unit_value_cents, quantity, p_unit_value_cents, p_quantity), updated_at = now()
    where id = target.id;
    result := target.id; merged := true;
  else
    insert into public.inventory_lots(group_id, material_id, location_id, quantity, condition, unit_value_cents, expires_on, acquired_on, origin, supplier,
      invoice, notes, variant, for_sale, sale_price_cents)
    values (m.group_id, m.id, p_location_id, p_quantity, p_condition, p_unit_value_cents, p_expires_on, p_acquired_on, coalesce(p_origin, 'nao_informada'),
      public.inventory_clean(p_supplier), public.inventory_clean(p_invoice), app_private.clean_multiline_text(p_notes), public.inventory_clean(p_variant), sale, price)
    returning id into result;
  end if;
  perform public.inventory_log(m.group_id, 'entrada', m.id, result, null, p_quantity, null, p_location_id, null, p_condition, null, p_notes,
    jsonb_strip_nulls(jsonb_build_object('origin', coalesce(p_origin, 'nao_informada'), 'unit_value_cents', p_unit_value_cents, 'expires_on', p_expires_on,
      'acquired_on', p_acquired_on, 'supplier', public.inventory_clean(p_supplier), 'invoice', public.inventory_clean(p_invoice),
      'variant', public.inventory_clean(p_variant), 'merged', merged, 'for_sale', case when sale then true end, 'sale_price_cents', price,
      'from', case when merged then target.quantity end, 'to', case when merged then target.quantity + p_quantity end)));
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_add_unit(p_material_id uuid, p_location_id uuid, p_tag text, p_legacy_code text, p_description text, p_condition public.inventory_condition, p_unit_value_cents bigint, p_acquired_on date, p_origin public.inventory_origin, p_supplier text, p_invoice text, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.inventory_materials; new_id uuid; clean_tag text;
begin
  select * into m from public.inventory_materials where id = p_material_id;
  if m.id is null or not public.has_permission(m.group_id, 'inventario:movimentar') then raise exception 'material_nao_encontrado_ou_sem_permissao'; end if;
  if m.tracking <> 'unit' then raise exception 'este_material_e_controlado_por_quantidade_cadastre_um_lote'; end if;
  if p_unit_value_cents is not null and p_unit_value_cents < 0 then raise exception 'o_valor_nao_pode_ser_negativo'; end if;
  perform public.inventory_check_location(m.group_id, p_location_id);
  clean_tag := public.inventory_check_tag(m.group_id, m.id, null, p_tag);
  insert into public.inventory_units(group_id, material_id, location_id, tag, legacy_code, description, condition, unit_value_cents, acquired_on, origin, supplier, invoice, notes)
  values (m.group_id, m.id, p_location_id, clean_tag, public.inventory_clean(p_legacy_code), app_private.clean_multiline_text(p_description), p_condition, p_unit_value_cents,
    p_acquired_on, coalesce(p_origin, 'nao_informada'), public.inventory_clean(p_supplier), public.inventory_clean(p_invoice), app_private.clean_multiline_text(p_notes))
  returning id into new_id;
  perform public.inventory_log(m.group_id, 'entrada', m.id, null, new_id, 1, null, p_location_id, null, p_condition, null, p_notes,
    jsonb_build_object('tag', clean_tag, 'origin', coalesce(p_origin, 'nao_informada'), 'unit_value_cents', p_unit_value_cents));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_bulk(p_group_id uuid, p_action text, p_targets jsonb, p_args jsonb, p_notes text DEFAULT NULL::text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  target jsonb;
  material public.inventory_materials;
  lot record;
  unit record;
  changed integer := 0;
  to_location uuid := nullif(p_args->>'to_location_id', '')::uuid;
  new_condition public.inventory_condition := nullif(p_args->>'condition', '')::public.inventory_condition;
  reason public.inventory_write_off_reason := nullif(p_args->>'reason', '')::public.inventory_write_off_reason;
  family public.inventory_families;
  done uuid[] := '{}';
begin
  if not public.has_permission(p_group_id, case when p_action in ('familia', 'consumivel') then 'inventario:editar-materiais'
    when p_action = 'venda' then 'lojinha:definir-precos' else 'inventario:movimentar' end) then raise exception 'sem_permissao_para_alterar_o_inventario'; end if;
  if p_action not in ('transferir', 'condicao', 'baixa', 'familia', 'consumivel', 'venda') then raise exception '%', public.err('acao_desconhecida', jsonb_build_array(p_action)); end if;
  if jsonb_typeof(p_targets) <> 'array' or jsonb_array_length(p_targets) = 0 then raise exception 'selecione_pelo_menos_um_material'; end if;
  if jsonb_array_length(p_targets) > 1000 then raise exception 'selecione_ate_1000_linhas_de_cada_vez'; end if;
  if p_action = 'transferir' then perform public.inventory_check_location(p_group_id, to_location); end if;
  if p_action = 'baixa' and reason is null then raise exception 'escolha_o_motivo_da_baixa'; end if;
  if p_action = 'familia' and p_args ? 'family_id' and nullif(p_args->>'family_id', '') is not null then
    select * into family from public.inventory_families where id = (p_args->>'family_id')::uuid and group_id = p_group_id;
    if family.id is null then raise exception 'familia_nao_encontrada'; end if;
  end if;
  if p_action = 'consumivel' and jsonb_typeof(p_args->'value') <> 'boolean' then raise exception 'informe_se_e_consumivel'; end if;
  if p_action = 'venda' and jsonb_typeof(p_args->'value') <> 'boolean' then raise exception 'informe_se_fica_a_venda'; end if;

  for target in select * from jsonb_array_elements(p_targets) loop
    select * into material from public.inventory_materials
    where id = (target->>'material_id')::uuid and group_id = p_group_id for update;
    if material.id is null then raise exception 'material_nao_encontrado'; end if;

    if p_action in ('familia', 'consumivel') then
      if material.id = any(done) then continue; end if;
      done := done || material.id;
      if p_action = 'familia' then
        if material.family_id is not distinct from family.id then continue; end if;
        if exists (select 1 from public.inventory_units u where u.material_id = material.id and u.tag is not null
                   and substr(u.tag, 6, 3) is distinct from family.code) then
          raise exception '%', public.err('o_material_tem_pecas_com_etiqueta_de_outra_familia_troque_a', jsonb_build_array(material.name));
        end if;
        perform public.inventory_save_material(p_group_id, material.id, family.id, material.name, material.tracking, material.consumable,
          material.minimum_quantity, material.description, material.active);
      else
        if material.consumable = (p_args->>'value')::boolean then continue; end if;
        if material.tracking <> 'lot' and (p_args->>'value')::boolean then
          raise exception '%', public.err('o_material_e_controlado_por_peca_consumivel_e_so_por', jsonb_build_array(material.name));
        end if;
        perform public.inventory_save_material(p_group_id, material.id, material.family_id, material.name, material.tracking,
          (p_args->>'value')::boolean, material.minimum_quantity, material.description, material.active);
      end if;
      changed := changed + 1;
      continue;
    end if;

    -- Ações de estoque: tudo o que o material tem naquela divisão.
    if nullif(target->>'location_id', '') is null then continue; end if;
    for lot in select id, condition, for_sale, sale_price_cents from public.inventory_lots
               where material_id = material.id and location_id = (target->>'location_id')::uuid and quantity > 0 order by id loop
      if p_action = 'venda' then
        -- Lojinha (021): cada lote da linha, com o preço que já tem
        if lot.for_sale = (p_args->>'value')::boolean then continue; end if;
        perform public.inventory_set_lot_sale(lot.id, (p_args->>'value')::boolean, lot.sale_price_cents, null);
      elsif p_action = 'transferir' then
        if to_location = (target->>'location_id')::uuid then continue; end if;
        perform public.inventory_transfer_lot(lot.id, to_location, null, p_notes);
      elsif p_action = 'condicao' then
        if lot.condition is not distinct from new_condition then continue; end if;
        perform public.inventory_set_lot_condition(lot.id, new_condition, null, p_notes);
      else
        perform public.inventory_write_off_lot(lot.id, null, reason, p_notes);
      end if;
      changed := changed + 1;
    end loop;
    if p_action = 'venda' then continue; end if;
    for unit in select id, condition from public.inventory_units
                where material_id = material.id and location_id = (target->>'location_id')::uuid and written_off_at is null order by id loop
      if p_action = 'transferir' then
        if to_location = (target->>'location_id')::uuid then continue; end if;
        perform public.inventory_transfer_unit(unit.id, to_location, p_notes);
      elsif p_action = 'condicao' then
        if unit.condition is not distinct from new_condition then continue; end if;
        perform public.inventory_set_unit_condition(unit.id, new_condition, p_notes);
      else
        perform public.inventory_write_off_unit(unit.id, reason, p_notes);
      end if;
      changed := changed + 1;
    end loop;
  end loop;
  return changed;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_lock_lot(p_lot_id uuid) RETURNS public.inventory_lots
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare lot public.inventory_lots;
begin
  select * into lot from public.inventory_lots where id = p_lot_id for update;
  if lot.id is null or not public.has_permission(lot.group_id, 'inventario:movimentar') then raise exception 'lote_nao_encontrado_ou_sem_permissao'; end if;
  return lot;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_lock_unit(p_unit_id uuid) RETURNS public.inventory_units
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare unit public.inventory_units;
begin
  select * into unit from public.inventory_units where id = p_unit_id for update;
  if unit.id is null or not public.has_permission(unit.group_id, 'inventario:movimentar') then raise exception 'peca_nao_encontrada_ou_sem_permissao'; end if;
  if unit.written_off_at is not null then raise exception 'esta_peca_ja_foi_baixada'; end if;
  return unit;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_log(p_group_id uuid, p_kind public.inventory_movement_kind, p_material_id uuid, p_lot_id uuid, p_unit_id uuid, p_quantity integer, p_from_location uuid, p_to_location uuid, p_from_condition public.inventory_condition, p_to_condition public.inventory_condition, p_reason public.inventory_write_off_reason, p_notes text, p_details jsonb) RETURNS bigint
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  new_id bigint;
  source text := case current_setting('inventory.channel', true)
    when 'rapido' then 'rapido' when 'importacao' then 'importacao' when 'financeiro' then 'financeiro' else 'web' end;
  reviewed boolean := source <> 'rapido' and public.has_permission(p_group_id, 'inventario:revisar-movimentacoes');
begin
  insert into public.inventory_movements(group_id, kind, material_id, lot_id, unit_id, quantity, from_location_id, to_location_id,
    from_condition, to_condition, write_off_reason, notes, details, review_status, reviewed_by, reviewed_at, created_by, channel)
  values (p_group_id, p_kind, p_material_id, p_lot_id, p_unit_id, p_quantity, p_from_location, p_to_location,
    p_from_condition, p_to_condition, p_reason, app_private.clean_multiline_text(p_notes), coalesce(p_details, '{}'::jsonb),
    case when reviewed then 'revisado'::public.inventory_review_status else 'para_revisar' end,
    case when reviewed then auth.uid() end, case when reviewed then now() end, auth.uid(), source)
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'inventory.' || p_kind, case when p_unit_id is not null then 'inventory_unit' when p_lot_id is not null then 'inventory_lot' else 'inventory_material' end,
    coalesce(p_unit_id, p_lot_id, p_material_id)::text, jsonb_build_object('movement_id', new_id, 'channel', source) || coalesce(p_details, '{}'::jsonb));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_merge_materials(p_keep uuid, p_drop uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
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
  if not public.has_permission(keep.group_id, 'inventario:configurar') then raise exception 'sem_permissao_para_unificar_materiais'; end if;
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

  insert into public.inventory_material_variants(group_id, material_id, variant, position)
  select d.group_id, p_keep, d.variant,
    coalesce((select max(k.position) + 1 from public.inventory_material_variants k where k.material_id = p_keep), 0) + d.position
  from public.inventory_material_variants d where d.material_id = p_drop
  on conflict (material_id, variant) do nothing;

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

CREATE OR REPLACE FUNCTION public.inventory_order_materials(p_location_id uuid, p_material_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare loc public.inventory_locations; ids uuid[] := coalesce(p_material_ids, '{}'); before_ids uuid[];
begin
  select * into loc from public.inventory_locations where id = p_location_id;
  if loc.id is null or not public.has_permission(loc.group_id, 'inventario:configurar') then raise exception 'divisao_nao_encontrada_ou_sem_permissao'; end if;
  if cardinality(ids) > 1000 then raise exception 'no_maximo_1000_materiais_por_divisao'; end if;
  if array_position(ids, null) is not null then raise exception 'material_invalido'; end if;
  if (select count(distinct x) from unnest(ids) x) <> cardinality(ids) then raise exception 'material_repetido_na_ordem'; end if;
  if (select count(*) from public.inventory_materials where id = any(ids) and group_id = loc.group_id) <> cardinality(ids) then
    raise exception 'material_nao_encontrado';
  end if;
  perform 1 from public.inventory_locations where id = loc.id for update;
  select coalesce(array_agg(material_id order by position), '{}') into before_ids
  from public.inventory_material_positions where location_id = loc.id;
  if before_ids = ids then return cardinality(ids); end if;
  delete from public.inventory_material_positions where location_id = loc.id and not (material_id = any(ids));
  insert into public.inventory_material_positions(group_id, material_id, location_id, position)
  select loc.group_id, o.id, loc.id, o.ord - 1 from unnest(ids) with ordinality as o(id, ord)
  on conflict (location_id, material_id) do update set position = excluded.position;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.materials_ordered', 'inventory_location', loc.id::text,
    jsonb_build_object('name', loc.name, 'before', to_jsonb(before_ids), 'after', to_jsonb(ids)));
  return cardinality(ids);
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_place_location(p_id uuid, p_target uuid, p_place text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare loc public.inventory_locations; target public.inventory_locations; new_parent uuid; ids uuid[]; idx integer;
begin
  select * into loc from public.inventory_locations where id = p_id;
  if loc.id is null or not public.has_permission(loc.group_id, 'inventario:configurar') then raise exception 'divisao_nao_encontrada_ou_sem_permissao'; end if;
  select * into target from public.inventory_locations where id = p_target and group_id = loc.group_id;
  if target.id is null then raise exception 'divisao_de_destino_nao_encontrada'; end if;
  if p_place not in ('before', 'after', 'inside') then raise exception 'solte_antes_depois_ou_dentro_de_uma_divisao'; end if;
  if p_id = p_target then raise exception 'uma_divisao_nao_pode_ficar_dentro_dela_mesma'; end if;
  new_parent := case when p_place = 'inside' then target.id else target.parent_id end;
  if new_parent is not null and p_id = any(coalesce((select ancestors from public.inventory_location_paths where id = new_parent), '{}'::uuid[])) then
    raise exception 'uma_divisao_nao_pode_ficar_dentro_dela_mesma';
  end if;
  if new_parent is distinct from loc.parent_id then
    if new_parent is not null and not (select active from public.inventory_locations where id = new_parent) then
      raise exception 'reative_a_divisao_de_destino_antes_de_por_outra_dentro_dela';
    end if;
    if exists (select 1 from public.inventory_locations where group_id = loc.group_id and parent_id is not distinct from new_parent
      and lower(name) = lower(loc.name) and id <> p_id) then
      raise exception '%', public.err('ja_existe_a_divisao_neste_nivel', jsonb_build_array(loc.name));
    end if;
  end if;
  -- Trava as irmãs de destino durante a renumeração.
  perform 1 from public.inventory_locations where group_id = loc.group_id and parent_id is not distinct from new_parent for update;
  select coalesce(array_agg(id order by position, lower(name)), '{}') into ids
  from public.inventory_locations where group_id = loc.group_id and parent_id is not distinct from new_parent and id <> p_id;
  idx := case when p_place = 'inside' then cardinality(ids) + 1 else array_position(ids, p_target) + (p_place = 'after')::int end;
  ids := ids[1:idx - 1] || p_id || ids[idx:];
  update public.inventory_locations set parent_id = new_parent where id = p_id;
  update public.inventory_locations l set position = o.ord - 1 from unnest(ids) with ordinality as o(id, ord) where l.id = o.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.location_moved', 'inventory_location', p_id::text,
    jsonb_build_object('name', loc.name, 'from_parent_id', loc.parent_id, 'parent_id', new_parent, 'from', loc.position, 'to', idx - 1));
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_set_location_color(p_id uuid, p_color text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare loc public.inventory_locations; clean text := nullif(trim(coalesce(p_color, '')), '');
begin
  select * into loc from public.inventory_locations where id = p_id for update;
  if loc.id is null then raise exception 'divisao_nao_encontrada'; end if;
  if not public.has_permission(loc.group_id, 'inventario:configurar') then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if clean is not null and clean <> all (array['azul', 'lilas', 'areia', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_divisao_invalida';
  end if;
  if loc.color is not distinct from clean then return; end if;
  update public.inventory_locations set color = clean where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.location_color', 'inventory_location', p_id::text,
    jsonb_build_object('name', loc.name, 'from_color', loc.color, 'to_color', clean));
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_record_count(p_material_id uuid, p_location_id uuid, p_year integer, p_quantity integer, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare m public.inventory_materials; result uuid; previous integer;
begin
  select * into m from public.inventory_materials where id = p_material_id;
  if m.id is null or not public.has_permission(m.group_id, 'inventario:configurar') then raise exception 'material_nao_encontrado_ou_sem_permissao'; end if;
  if p_year is null or p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  if p_quantity is null or p_quantity < 0 then raise exception 'informe_a_quantidade_contada'; end if;
  if not exists (select 1 from public.inventory_locations where id = p_location_id and group_id = m.group_id) then raise exception 'divisao_nao_encontrada'; end if;
  select quantity into previous from public.inventory_counts where group_id = m.group_id and year = p_year and material_id = m.id and location_id = p_location_id;
  insert into public.inventory_counts(group_id, year, material_id, location_id, quantity, notes, recorded_by)
  values (m.group_id, p_year, m.id, p_location_id, p_quantity, app_private.clean_multiline_text(p_notes), auth.uid())
  on conflict (group_id, year, material_id, location_id) do update
    set quantity = excluded.quantity, notes = excluded.notes, recorded_by = excluded.recorded_by, recorded_at = now()
  returning id into result;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (m.group_id, auth.uid(), 'inventory.count_recorded', 'inventory_count', result::text,
    jsonb_build_object('year', p_year, 'material_id', m.id, 'location_id', p_location_id, 'from', previous, 'to', p_quantity));
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_review_movements(p_group_id uuid, p_ids bigint[], p_notes text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare note text := app_private.clean_multiline_text(p_notes); marked integer;
begin
  if not public.has_permission(p_group_id, 'inventario:revisar-movimentacoes') then raise exception 'apenas_o_gestor_do_inventario_revisa_movimentos'; end if;
  if p_ids is null or cardinality(p_ids) = 0 then raise exception 'escolha_os_movimentos_a_revisar'; end if;
  if char_length(note) > 500 then raise exception 'nota_muito_longa_maximo_500_caracteres'; end if;
  with done as (
    update public.inventory_movements set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now(), review_notes = note
    where group_id = p_group_id and id = any(p_ids) and review_status = 'para_revisar'
    returning id, kind, material_id, created_by, channel
  ), logged as (
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    select p_group_id, auth.uid(), 'inventory.reviewed', 'inventory_movement', done.id::text,
      jsonb_build_object('kind', done.kind, 'material_id', done.material_id, 'created_by', done.created_by, 'channel', done.channel, 'notes', note)
    from done
    returning 1
  )
  select count(*)::int into marked from logged;
  return marked;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_save_family(p_group_id uuid, p_id uuid, p_name text, p_code text, p_active boolean DEFAULT true) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare clean_name text := public.inventory_clean(p_name); clean_code text := public.inventory_clean(p_code); result uuid := p_id;
begin
  if not public.has_permission(p_group_id, 'inventario:configurar') then raise exception 'sem_permissao_para_alterar_familias'; end if;
  if clean_name is null or char_length(clean_name) not between 2 and 80 then raise exception 'informe_um_nome_de_familia_com_2_a_80_caracteres'; end if;
  if clean_code is not null and clean_code !~ '^[0-9]{3}$' then raise exception 'o_codigo_da_familia_tem_3_digitos_ex_001'; end if;
  if exists (select 1 from public.inventory_families where group_id = p_group_id and lower(name) = lower(clean_name) and id is distinct from p_id) then
    raise exception '%', public.err('ja_existe_a_familia', jsonb_build_array(clean_name));
  end if;
  if clean_code is not null and exists (select 1 from public.inventory_families where group_id = p_group_id and code = clean_code and id is distinct from p_id) then
    raise exception '%', public.err('o_codigo_ja_e_de_outra_familia', jsonb_build_array(clean_code));
  end if;
  if p_id is null then
    insert into public.inventory_families(group_id, name, code, active) values (p_group_id, clean_name, clean_code, coalesce(p_active, true)) returning id into result;
  else
    if exists (select 1 from public.inventory_units u join public.inventory_materials m on m.id = u.material_id
      where m.family_id = p_id and u.tag is not null and substr(u.tag, 6, 3) is distinct from clean_code) then
      raise exception 'ha_pecas_etiquetadas_com_o_codigo_atual_desta_familia';
    end if;
    update public.inventory_families set name = clean_name, code = clean_code, active = coalesce(p_active, true) where id = p_id and group_id = p_group_id;
    if not found then raise exception 'familia_nao_encontrada'; end if;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), case when p_id is null then 'inventory.family_created' else 'inventory.family_updated' end, 'inventory_family', result::text,
    jsonb_build_object('name', clean_name, 'code', clean_code, 'active', coalesce(p_active, true)));
  return result;
end;
$_$;

CREATE OR REPLACE FUNCTION public.inventory_save_location(p_group_id uuid, p_id uuid, p_parent_id uuid, p_name text, p_description text, p_active boolean DEFAULT true) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean_name text := public.inventory_clean(p_name); result uuid := p_id; old_parent uuid;
begin
  if not public.has_permission(p_group_id, 'inventario:configurar') then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if clean_name is null or char_length(clean_name) > 80 then raise exception 'informe_um_nome_de_divisao_com_ate_80_caracteres'; end if;
  if p_parent_id is not null and not exists (select 1 from public.inventory_locations where id = p_parent_id and group_id = p_group_id) then
    raise exception 'divisao_superior_nao_encontrada';
  end if;
  if exists (select 1 from public.inventory_locations where group_id = p_group_id and parent_id is not distinct from p_parent_id
    and lower(name) = lower(clean_name) and id is distinct from p_id) then
    raise exception '%', public.err('ja_existe_a_divisao_neste_nivel', jsonb_build_array(clean_name));
  end if;
  if p_id is null then
    insert into public.inventory_locations(group_id, parent_id, name, description, active, position)
    values (p_group_id, p_parent_id, clean_name, app_private.clean_multiline_text(p_description), coalesce(p_active, true), public.inventory_next_location_position(p_group_id, p_parent_id))
    returning id into result;
  else
    select parent_id into old_parent from public.inventory_locations where id = p_id and group_id = p_group_id;
    if not found then raise exception 'divisao_nao_encontrada'; end if;
    if p_parent_id is not null and p_id = any(coalesce((select ancestors from public.inventory_location_paths where id = p_parent_id), '{}'::uuid[])) then
      raise exception 'uma_divisao_nao_pode_ficar_dentro_dela_mesma';
    end if;
    if not coalesce(p_active, true) and (
      exists (select 1 from public.inventory_lots where location_id = p_id and quantity > 0)
      or exists (select 1 from public.inventory_units where location_id = p_id and written_off_at is null)
      or exists (select 1 from public.inventory_locations where parent_id = p_id and active)
    ) then raise exception 'esvazie_a_divisao_materiais_e_subdivisoes_ativas_antes_de'; end if;
    update public.inventory_locations set parent_id = p_parent_id, name = clean_name, description = app_private.clean_multiline_text(p_description), active = coalesce(p_active, true),
      position = case when p_parent_id is distinct from old_parent then public.inventory_next_location_position(p_group_id, p_parent_id) else position end
    where id = p_id;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), case when p_id is null then 'inventory.location_created' else 'inventory.location_updated' end, 'inventory_location', result::text,
    jsonb_build_object('name', clean_name, 'parent_id', p_parent_id, 'active', coalesce(p_active, true)));
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_save_material(p_group_id uuid, p_id uuid, p_family_id uuid, p_name text, p_tracking public.inventory_tracking, p_consumable boolean, p_minimum_quantity integer, p_description text, p_active boolean DEFAULT true) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean_name text := public.inventory_clean(p_name); result uuid := p_id; old public.inventory_materials;
begin
  if not public.has_permission(p_group_id, 'inventario:editar-materiais') then raise exception 'sem_permissao_para_alterar_materiais'; end if;
  if clean_name is null or char_length(clean_name) not between 2 and 120 then raise exception 'informe_um_nome_de_material_com_2_a_120_caracteres'; end if;
  if p_tracking is null then raise exception 'escolha_se_o_material_e_controlado_por_peca_ou_por'; end if;
  if coalesce(p_consumable, false) and p_tracking <> 'lot' then raise exception 'consumivel_e_controlado_por_quantidade'; end if;
  if p_minimum_quantity is not null and p_minimum_quantity < 0 then raise exception 'o_estoque_minimo_nao_pode_ser_negativo'; end if;
  if p_family_id is not null and not exists (select 1 from public.inventory_families where id = p_family_id and group_id = p_group_id) then
    raise exception 'familia_nao_encontrada';
  end if;
  if exists (select 1 from public.inventory_materials where group_id = p_group_id and lower(name) = lower(clean_name) and id is distinct from p_id) then
    raise exception '%', public.err('ja_existe_o_material', jsonb_build_array(clean_name));
  end if;
  if p_id is null then
    insert into public.inventory_materials(group_id, family_id, name, tracking, consumable, minimum_quantity, description, active, created_by)
    values (p_group_id, p_family_id, clean_name, p_tracking, coalesce(p_consumable, false), p_minimum_quantity, app_private.clean_multiline_text(p_description), coalesce(p_active, true), auth.uid())
    returning id into result;
    perform public.inventory_log(p_group_id, 'edicao', result, null, null, null, null, null, null, null, null, null,
      jsonb_build_object('action', 'material_created', 'name', clean_name, 'tracking', p_tracking));
  else
    select * into old from public.inventory_materials where id = p_id and group_id = p_group_id for update;
    if old.id is null then raise exception 'material_nao_encontrado'; end if;
    if old.tracking <> p_tracking and (exists (select 1 from public.inventory_lots where material_id = p_id) or exists (select 1 from public.inventory_units where material_id = p_id)) then
      raise exception 'nao_e_possivel_trocar_o_controle_peca_quantidade_de_um';
    end if;
    update public.inventory_materials set family_id = p_family_id, name = clean_name, tracking = p_tracking, consumable = coalesce(p_consumable, false),
      minimum_quantity = p_minimum_quantity, description = app_private.clean_multiline_text(p_description), active = coalesce(p_active, true), updated_at = now()
    where id = p_id;
    perform public.inventory_log(p_group_id, 'edicao', p_id, null, null, null, null, null, null, null, null, null,
      jsonb_build_object('action', 'material_updated', 'before', to_jsonb(old) - 'group_id' - 'created_by' - 'created_at' - 'updated_at',
        'after', jsonb_build_object('name', clean_name, 'family_id', p_family_id, 'tracking', p_tracking, 'consumable', coalesce(p_consumable, false),
          'minimum_quantity', p_minimum_quantity, 'active', coalesce(p_active, true))));
  end if;
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_save_variants(p_material_id uuid, p_variants jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- p_variants: [{variant, for_sale, price_cents}] na ordem escolhida (variant nulo = sem variação, sempre primeiro).
-- for_sale nulo ou ausente = não mexe na venda daquela variação; com valor, vale para todos os lotes com saldo dela.
declare
  mat public.inventory_materials;
  names text[];
  before_names text[];
  item jsonb;
  v text;
  sale boolean;
  price bigint;
  lot_id uuid;
  lot public.inventory_lots;
  changed integer := 0;
  ordered boolean := false;
begin
  select * into mat from public.inventory_materials where id = p_material_id;
  if mat.id is null or not (public.has_permission(mat.group_id, 'inventario:configurar') or public.has_permission(mat.group_id, 'lojinha:definir-precos')) then
    raise exception 'material_nao_encontrado_ou_sem_permissao';
  end if;
  if jsonb_typeof(p_variants) is distinct from 'array' then raise exception 'variacoes_invalidas'; end if;
  if jsonb_array_length(p_variants) > 200 then raise exception 'no_maximo_200_variacoes'; end if;
  perform 1 from public.inventory_materials where id = mat.id for update;

  select coalesce(array_agg(n order by o), '{}') into names
  from (select public.inventory_clean(e->>'variant') as n, o from jsonb_array_elements(p_variants) with ordinality as x(e, o)) s
  where n is not null;
  if (select count(distinct n) from unnest(names) n) <> cardinality(names) then raise exception 'variacao_repetida'; end if;
  if exists (
    select 1 from unnest(names) n
    where not exists (select 1 from public.inventory_lots l where l.material_id = mat.id and l.variant = n)
      and not exists (select 1 from public.inventory_material_variants w where w.material_id = mat.id and w.variant = n)
  ) then
    raise exception 'variacao_nao_encontrada';
  end if;

  select coalesce(array_agg(variant order by position, variant), '{}') into before_names
  from public.inventory_material_variants where material_id = mat.id;
  -- a ordem é de quem configura; quem só define preços salva a venda sem mexer nela
  if before_names <> names and public.has_permission(mat.group_id, 'inventario:configurar') then
    delete from public.inventory_material_variants where material_id = mat.id and not (variant = any(names));
    insert into public.inventory_material_variants(group_id, material_id, variant, position)
    select mat.group_id, mat.id, o.n, o.ord - 1 from unnest(names) with ordinality as o(n, ord)
    on conflict (material_id, variant) do update set position = excluded.position;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (mat.group_id, auth.uid(), 'inventory.variants_ordered', 'inventory_material', mat.id::text,
      jsonb_build_object('name', mat.name, 'before', to_jsonb(before_names), 'after', to_jsonb(names)));
    ordered := true;
  end if;

  for item in select e from jsonb_array_elements(p_variants) e loop
    if jsonb_typeof(item->'for_sale') is distinct from 'boolean' then continue; end if;
    v := public.inventory_clean(item->>'variant');
    sale := (item->>'for_sale')::boolean;
    price := case when sale then (item->>'price_cents')::bigint end;
    if sale and price is null then
      raise exception '%', public.err('informe_o_preco_da_variacao', jsonb_build_array(coalesce(v, 'sem variação')));
    end if;
    if price < 0 then raise exception 'o_preco_de_venda_nao_pode_ser_negativo'; end if;
    -- cada lote com saldo da variação; pôr à venda pode juntar um lote a outro igual, então relê antes de cada um
    for lot_id in
      select l.id from public.inventory_lots l
      where l.material_id = mat.id and l.quantity > 0 and l.variant is not distinct from v
      order by l.created_at
    loop
      select * into lot from public.inventory_lots where id = lot_id;
      if lot.id is null or lot.quantity <= 0 or (lot.for_sale = sale and lot.sale_price_cents is not distinct from price) then
        continue;
      end if;
      perform public.inventory_set_lot_sale(lot.id, sale, price, null);
      changed := changed + 1;
    end loop;
  end loop;

  return jsonb_build_object('lots', changed, 'ordered', ordered);
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_set_lot_sale(p_lot_id uuid, p_for_sale boolean, p_sale_price_cents bigint, p_quantity integer DEFAULT NULL::integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  lot public.inventory_lots;
  qty integer;
  sale boolean := coalesce(p_for_sale, false);
  price bigint := case when coalesce(p_for_sale, false) then p_sale_price_cents end;
  target uuid;
begin
  -- sem inventory_lock_lot: quem define preços não precisa movimentar
  select * into lot from public.inventory_lots where id = p_lot_id for update;
  if lot.id is null or not public.can_read_inventory(lot.group_id) then raise exception 'lote_nao_encontrado_ou_sem_permissao'; end if;
  qty := coalesce(p_quantity, lot.quantity);
  if not public.has_permission(lot.group_id, 'lojinha:definir-precos') then raise exception 'so_o_editor_do_inventario_poe_lotes_a_venda'; end if;
  if price is not null and price < 0 then raise exception 'o_preco_de_venda_nao_pode_ser_negativo'; end if;
  if lot.for_sale = sale and lot.sale_price_cents is not distinct from price then raise exception 'o_lote_ja_esta_assim'; end if;
  if qty <= 0 or qty > lot.quantity then raise exception '%', public.err('quantidade_invalida_o_lote_tem', jsonb_build_array(lot.quantity)); end if;
  target := public.inventory_split_lot(lot, qty, lot.location_id, lot.condition, sale, price);
  perform public.inventory_log(lot.group_id, 'edicao', lot.material_id, target, null, qty, null, null, null, null, null, null,
    jsonb_build_object('action', 'lot_sale', 'source_lot_id', lot.id,
      'before', jsonb_build_object('for_sale', lot.for_sale, 'sale_price_cents', lot.sale_price_cents),
      'after', jsonb_build_object('for_sale', sale, 'sale_price_cents', price)));
  return target;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_undo_review(p_id bigint, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  m public.inventory_movements;
  reason text := nullif(trim(p_reason), '');
  unit public.inventory_units;
  lot public.inventory_lots;
begin
  select * into m from public.inventory_movements where id = p_id for update;
  if not found or not public.has_permission(m.group_id, 'inventario:revisar-movimentacoes')
    or not public.has_permission(m.group_id, 'inventario:movimentar') or m.review_status <> 'para_revisar' then
    raise exception 'movimentacao_fora_da_revisao_ou_sem_permissao';
  end if;
  if reason is null or char_length(reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  if m.kind = 'ajuste' and m.lot_id is not null and m.details ? 'from' and m.details ? 'to' then
    lot := public.inventory_lock_lot(m.lot_id);
    if lot.quantity is distinct from (m.details->>'to')::int
      or exists (select 1 from public.inventory_movements where material_id = m.material_id and id > m.id) then
      raise exception 'o_material_teve_movimentacoes_posteriores_faca_a_correcao_na';
    end if;
    perform public.inventory_adjust_lot(lot.id, (m.details->>'from')::int, reason);
  elsif m.unit_id is not null and m.kind in ('condicao', 'transferencia') then
    unit := public.inventory_lock_unit(m.unit_id);
    if exists (select 1 from public.inventory_movements where unit_id = unit.id and id > m.id) then
      raise exception 'a_peca_teve_movimentacoes_posteriores_faca_a_correcao_na';
    end if;
    if m.kind = 'condicao' and unit.condition = m.to_condition and m.from_condition is not null then
      perform public.inventory_set_unit_condition(unit.id, m.from_condition, reason);
    elsif m.kind = 'transferencia' and unit.location_id = m.to_location_id and m.from_location_id is not null then
      perform public.inventory_transfer_unit(unit.id, m.from_location_id, reason);
    else
      raise exception 'a_peca_mudou_desde_a_movimentacao_faca_a_correcao_na_ficha';
    end if;
  else
    raise exception 'esta_movimentacao_requer_correcao_na_ficha_do_material';
  end if;
  perform public.inventory_review_movements(m.group_id, array[m.id], 'Desfeito. ' || reason);
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_delete_location(p_location_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare location public.inventory_locations%rowtype; location_path text;
begin
  select * into location from public.inventory_locations where id = p_location_id for update;
  if location.id is null then raise exception 'divisao_nao_encontrada'; end if;
  if not public.has_permission(location.group_id, 'inventario:configurar') then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if exists (select 1 from public.inventory_locations where parent_id = location.id) then
    raise exception 'divisao_com_subdivisoes_nao_pode_ser_excluida';
  end if;
  if exists (select 1 from public.inventory_lots where location_id = location.id)
    or exists (select 1 from public.inventory_units where location_id = location.id)
    or exists (select 1 from public.inventory_counts where location_id = location.id)
    or exists (select 1 from public.inventory_movements where location.id in (from_location_id, to_location_id)) then
    raise exception 'divisao_com_historico_nao_pode_ser_excluida';
  end if;
  select path into location_path from public.inventory_location_paths where id = location.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (location.group_id, auth.uid(), 'inventory.location_deleted', 'inventory_location', location.id::text,
    jsonb_build_object('name', location.name, 'path', location_path, 'parent_id', location.parent_id,
      'description', location.description, 'active', location.active));
  delete from public.inventory_locations where id = location.id;
  update public.inventory_locations l set position = o.rn
  from (select id, row_number() over (order by position, name) as rn from public.inventory_locations
        where group_id = location.group_id and parent_id is not distinct from location.parent_id) o
  where l.id = o.id and l.position <> o.rn;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_delete_family(p_family_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare family public.inventory_families%rowtype;
begin
  select * into family from public.inventory_families where id = p_family_id for update;
  if family.id is null then raise exception 'familia_nao_encontrada'; end if;
  if not public.has_permission(family.group_id, 'inventario:configurar') then raise exception 'sem_permissao_para_alterar_familias'; end if;
  if exists (select 1 from public.inventory_materials where family_id = family.id) then
    raise exception 'familia_com_materiais_nao_pode_ser_excluida';
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (family.group_id, auth.uid(), 'inventory.family_deleted', 'inventory_family', family.id::text,
    jsonb_build_object('name', family.name, 'code', family.code, 'active', family.active));
  delete from public.inventory_families where id = family.id;
end;
$$;

CREATE OR REPLACE FUNCTION public.inventory_convert_to_units(p_material_id uuid, p_expected jsonb) returns integer
language plpgsql security definer set search_path to '' as $$
declare
  material public.inventory_materials;
  snapshot jsonb;
  converted integer;
begin
  select * into material from public.inventory_materials where id = p_material_id for update;
  if material.id is null or not public.has_permission(material.group_id, 'inventario:editar-materiais') then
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

CREATE OR REPLACE FUNCTION public.client_submission_allowed(p_group_id uuid, p_kind text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_kind
    when 'lancamento' then public.has_permission(p_group_id, 'financeiro:lancar')
    when 'retirada' then public.has_permission(p_group_id, 'inventario:movimentar')
    when 'material' then public.has_permission(p_group_id, 'inventario:editar-materiais')
    when 'associado' then public.has_permission(p_group_id, 'associados:editar-cadastro')
    else false end;
$$;

CREATE OR REPLACE FUNCTION public.can_read_audit(p_group_id uuid, p_module text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.has_permission(p_group_id, 'historico:ver') and case p_module
    when 'financeiro' then (public.has_permission(p_group_id, 'financeiro:revisar-lancamentos') or public.has_permission(p_group_id, 'financeiro:configurar'))
      -- a auditoria do módulo traz lançamentos, mensalidades e dívidas com nome
      and public.can_read_finance(p_group_id) and public.has_permission(p_group_id, 'mensalidades:ver')
      and public.has_permission(p_group_id, 'dividas:ver-nomes')
    when 'inventario' then public.can_read_inventory(p_group_id)
      and (public.has_permission(p_group_id, 'inventario:revisar-movimentacoes') or public.has_permission(p_group_id, 'inventario:configurar'))
    when 'associados' then (public.has_permission(p_group_id, 'associados:revisar-cadastro') or public.has_permission(p_group_id, 'associados:configurar'))
      -- a auditoria do módulo traz fichas, Controle de dados, frequência e formação com nome
      and public.can_read_associates(p_group_id) and public.has_permission(p_group_id, 'controle:ver')
      and public.has_permission(p_group_id, 'frequencia:ver') and public.has_permission(p_group_id, 'formacao:ver')
    when 'acoes' then (public.has_permission(p_group_id, 'acoes:revisar-acoes') or public.has_permission(p_group_id, 'acoes:configurar'))
    else public.has_permission(p_group_id, 'usuarios:gerenciar')
  end;
$$;

CREATE OR REPLACE FUNCTION public.adjustable_permissions() returns text[]
language sql immutable set search_path to ''
as $$
  select array[
    'financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos',
    'financeiro:editar-em-lote', 'financeiro:configurar', 'extrato:conciliar', 'recibos:ver', 'recibos:emitir', 'recibos:configurar',
    'mensalidades:ver', 'mensalidades:editar', 'mensalidades:configurar', 'dividas:ver', 'dividas:ver-nomes', 'dividas:editar',
    'site:publicar-contas',
    'associados:ver-lista', 'associados:ver-fichas', 'associados:ver-minha-secao', 'associados:editar-cadastro', 'associados:movimentar',
    'associados:inscrever', 'associados:revisar-cadastro', 'associados:editar-vida-escoteira', 'associados:excluir', 'associados:configurar',
    'controle:ver', 'controle:editar', 'controle:configurar', 'frequencia:ver', 'frequencia:lancar', 'frequencia:configurar',
    'formacao:ver', 'formacao:editar', 'site:publicar-contagem', 'presenca:responder-por-outros',
    'acoes:ver', 'acoes:marcar-minhas', 'acoes:marcar-todas', 'acoes:criar', 'acoes:editar-acoes', 'acoes:editar-eventos',
    'acoes:revisar-acoes', 'acoes:planejar', 'acoes:configurar',
    'espacos:reservar-para-todos', 'espacos:confirmar-reservas', 'espacos:configurar',
    'inventario:ver', 'inventario:movimentar', 'inventario:editar-materiais', 'inventario:revisar-movimentacoes', 'inventario:configurar',
    'lojinha:definir-precos',
    'usuarios:gerenciar', 'historico:ver', 'dados:exportar', 'dados:importar'
  ];
$$;

drop function if exists public.can_edit_inventory(uuid);
drop function if exists public.can_manage_inventory(uuid);

commit;
