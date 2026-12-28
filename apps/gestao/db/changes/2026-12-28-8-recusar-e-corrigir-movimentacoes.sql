-- Revisão do Inventário: além de aceitar, quem revisa e movimenta recusa (o estoque ou o cadastro volta ao que era) ou
-- corrige qualquer movimentação por revisar. Antes, só se desfazia ajuste de lote e mudança de peça.
-- Idempotente. Pode ser aplicada antes do deploy: o app antigo chama inventory_undo_review com os mesmos argumentos.
begin;
create or replace function public.inventory_pending_movement(p_id bigint, p_reason text) returns public.inventory_movements
    language plpgsql security definer
    set search_path to ''
    as $$
declare m public.inventory_movements;
begin
  select * into m from public.inventory_movements where id = p_id for update;
  if not found or not public.has_permission(m.group_id, 'inventario:revisar-movimentacoes')
    or not public.has_permission(m.group_id, 'inventario:movimentar') or m.review_status <> 'para_revisar' then
    raise exception 'movimentacao_fora_da_revisao_ou_sem_permissao';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  -- a venda da Lojinha segue o lançamento: mudar só o estoque deixaria os dois diferentes
  if m.write_off_reason = 'venda' or m.details ? 'sale_return' or m.channel = 'financeiro' then
    raise exception 'venda_da_lojinha_corrija_o_lancamento_no_financeiro';
  end if;
  return m;
end;
$$;

create or replace function public.inventory_close_review(p_movement public.inventory_movements, p_reason text, p_outcome text) returns void
    language plpgsql security definer
    set search_path to ''
    as $$
begin
  -- os movimentos gravados agora, nesta transação, dizem a qual respondem
  update public.inventory_movements set details = details || jsonb_build_object('answers',
    jsonb_build_object('id', p_movement.id, 'kind', p_movement.kind, 'outcome', p_outcome))
  where material_id = p_movement.material_id and id > p_movement.id and created_at = now() and created_by = auth.uid();
  update public.inventory_movements set details = details || jsonb_build_object('outcome', p_outcome) where id = p_movement.id;
  perform public.inventory_review_movements(p_movement.group_id, array[p_movement.id], p_reason);
end;
$$;

create or replace function public.inventory_undo_review(p_id bigint, p_reason text) returns void
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  m public.inventory_movements := public.inventory_pending_movement(p_id, p_reason);
  lot public.inventory_lots;
  unit public.inventory_units;
  material public.inventory_materials;
  old jsonb := m.details->'before';
  delta integer;
begin
  if m.lot_id is not null and (m.kind in ('entrada', 'baixa') or m.kind = 'ajuste' and m.details ? 'from' and m.details ? 'to') then
    lot := public.inventory_lock_lot(m.lot_id);
    delta := case m.kind when 'entrada' then m.quantity when 'baixa' then -m.quantity
      else (m.details->>'to')::int - (m.details->>'from')::int end;
    if lot.quantity < delta then raise exception 'as_unidades_ja_sairam_deste_lote_corrija_no_material'; end if;
    perform public.inventory_adjust_lot(lot.id, lot.quantity - delta, p_reason);
  elsif m.lot_id is not null and m.kind in ('transferencia', 'condicao') then
    lot := public.inventory_lock_lot(m.lot_id);
    if lot.quantity < m.quantity then raise exception 'as_unidades_ja_sairam_deste_lote_corrija_no_material'; end if;
    if m.kind = 'transferencia' then perform public.inventory_transfer_lot(lot.id, m.from_location_id, m.quantity, p_reason);
    else perform public.inventory_set_lot_condition(lot.id, m.from_condition, m.quantity, p_reason); end if;
  elsif m.unit_id is not null and m.kind = 'entrada' then
    unit := public.inventory_lock_unit(m.unit_id);
    if exists (select 1 from public.inventory_movements where unit_id = unit.id and id <> m.id) then
      raise exception 'a_peca_mudou_desde_a_movimentacao_faca_a_correcao_na_ficha';
    end if;
    -- a peça nunca existiu: sai do cadastro e a etiqueta fica livre; a movimentação continua no histórico
    update public.inventory_movements set unit_id = null, details = details || jsonb_build_object('tag', coalesce(unit.tag, unit.legacy_code)) where id = m.id;
    delete from public.inventory_units where id = unit.id;
    perform public.inventory_log(m.group_id, 'ajuste', m.material_id, null, null, 1, unit.location_id, null, null, null, null, p_reason,
      jsonb_build_object('from', 1, 'to', 0, 'tag', coalesce(unit.tag, unit.legacy_code)));
  elsif m.unit_id is not null and m.kind = 'baixa' then
    select * into unit from public.inventory_units where id = m.unit_id for update;
    if unit.written_off_at is null then raise exception 'a_peca_mudou_desde_a_movimentacao_faca_a_correcao_na_ficha'; end if;
    update public.inventory_units set written_off_at = null, write_off_reason = null, updated_at = now() where id = unit.id;
    perform public.inventory_log(m.group_id, 'ajuste', m.material_id, null, unit.id, 1, null, unit.location_id, null, null, null, p_reason,
      jsonb_build_object('from', 0, 'to', 1));
  elsif m.unit_id is not null and m.kind in ('transferencia', 'condicao') then
    unit := public.inventory_lock_unit(m.unit_id);
    if m.kind = 'transferencia' and unit.location_id = m.to_location_id then
      perform public.inventory_transfer_unit(unit.id, m.from_location_id, p_reason);
    elsif m.kind = 'condicao' and unit.condition is not distinct from m.to_condition then
      perform public.inventory_set_unit_condition(unit.id, m.from_condition, p_reason);
    else
      raise exception 'a_peca_mudou_desde_a_movimentacao_faca_a_correcao_na_ficha';
    end if;
  elsif m.kind = 'edicao' and m.details->>'action' in ('material_updated', 'lot_updated', 'unit_updated', 'material_created') then
    -- só a edição mais recente volta: uma posterior seria apagada junto
    if exists (select 1 from public.inventory_movements where material_id = m.material_id and id > m.id and kind = 'edicao'
      and lot_id is not distinct from m.lot_id and unit_id is not distinct from m.unit_id) then
      raise exception 'houve_outra_edicao_depois_desta_corrija_no_material';
    end if;
    if m.details->>'action' = 'lot_updated' then
      perform public.inventory_update_lot(m.lot_id, (old->>'unit_value_cents')::bigint, (old->>'expires_on')::date, (old->>'acquired_on')::date,
        (old->>'origin')::public.inventory_origin, old->>'supplier', old->>'invoice', old->>'notes', old->>'variant');
    elsif m.details->>'action' = 'unit_updated' then
      perform public.inventory_update_unit(m.unit_id, old->>'tag', old->>'legacy_code', old->>'description', (old->>'unit_value_cents')::bigint,
        (old->>'acquired_on')::date, (old->>'origin')::public.inventory_origin, old->>'supplier', old->>'invoice', old->>'notes');
    else
      select * into material from public.inventory_materials where id = m.material_id for update;
      if m.details->>'action' = 'material_updated' then
        perform public.inventory_save_material(m.group_id, material.id, (old->>'family_id')::uuid, old->>'name', (old->>'tracking')::public.inventory_tracking,
          (old->>'consumable')::boolean, (old->>'minimum_quantity')::int, old->>'description', (old->>'active')::boolean);
      else
        if exists (select 1 from public.inventory_lots where material_id = material.id and quantity > 0)
          or exists (select 1 from public.inventory_units where material_id = material.id and written_off_at is null) then
          raise exception 'o_material_tem_estoque_recuse_antes_as_entradas_dele';
        end if;
        perform public.inventory_save_material(m.group_id, material.id, material.family_id, material.name, material.tracking,
          material.consumable, material.minimum_quantity, material.description, false);
      end if;
    end if;
  else
    raise exception 'esta_movimentacao_requer_correcao_na_ficha_do_material';
  end if;
  perform public.inventory_close_review(m, p_reason, 'recusada');
end;
$$;

create or replace function public.inventory_correct_movement(p_id bigint, p_quantity integer, p_location_id uuid,
    p_condition public.inventory_condition, p_reason text) returns void
    language plpgsql security definer
    set search_path to ''
    as $$
declare
  m public.inventory_movements := public.inventory_pending_movement(p_id, p_reason);
  lot public.inventory_lots;
  unit public.inventory_units;
  registered integer := case when m.kind = 'ajuste' then (m.details->>'to')::int else m.quantity end;
  corrected integer;
begin
  if m.lot_id is not null and m.kind in ('entrada', 'baixa', 'ajuste') and registered is not null then
    if p_quantity is null or p_quantity < 0 then raise exception 'informe_a_quantidade_contada'; end if;
    lot := public.inventory_lock_lot(m.lot_id);
    -- a diferença vale sobre o que o lote tem hoje: o que aconteceu depois continua
    corrected := lot.quantity + case when m.kind = 'baixa' then registered - p_quantity else p_quantity - registered end;
    if corrected < 0 then raise exception 'as_unidades_ja_sairam_deste_lote_corrija_no_material'; end if;
    perform public.inventory_adjust_lot(lot.id, corrected, p_reason);
  elsif m.lot_id is not null and m.kind in ('transferencia', 'condicao') then
    if p_quantity is null or p_quantity < 1 or p_quantity > m.quantity then
      raise exception '%', public.err('quantidade_entre_1_e', jsonb_build_array(m.quantity));
    end if;
    lot := public.inventory_lock_lot(m.lot_id);
    if lot.quantity < m.quantity then raise exception 'as_unidades_ja_sairam_deste_lote_corrija_no_material'; end if;
    if m.kind = 'transferencia' then
      if p_location_id = m.from_location_id then raise exception 'para_voltar_ao_que_era_antes_recuse_a_movimentacao'; end if;
      if p_quantity = m.quantity and p_location_id is not distinct from m.to_location_id then raise exception 'nada_mudou_na_correcao'; end if;
      if p_quantity < m.quantity then perform public.inventory_transfer_lot(lot.id, m.from_location_id, m.quantity - p_quantity, p_reason); end if;
      if p_location_id is distinct from m.to_location_id then perform public.inventory_transfer_lot(lot.id, p_location_id, p_quantity, p_reason); end if;
    else
      if p_condition is not distinct from m.from_condition then raise exception 'para_voltar_ao_que_era_antes_recuse_a_movimentacao'; end if;
      if p_quantity = m.quantity and p_condition is not distinct from m.to_condition then raise exception 'nada_mudou_na_correcao'; end if;
      if p_quantity < m.quantity then perform public.inventory_set_lot_condition(lot.id, m.from_condition, m.quantity - p_quantity, p_reason); end if;
      if p_condition is distinct from m.to_condition then perform public.inventory_set_lot_condition(lot.id, p_condition, p_quantity, p_reason); end if;
    end if;
  elsif m.unit_id is not null and m.kind in ('transferencia', 'condicao') then
    unit := public.inventory_lock_unit(m.unit_id);
    if m.kind = 'transferencia' and p_location_id = m.from_location_id or m.kind = 'condicao' and p_condition is not distinct from m.from_condition then
      raise exception 'para_voltar_ao_que_era_antes_recuse_a_movimentacao';
    end if;
    if m.kind = 'transferencia' and unit.location_id = m.to_location_id then
      perform public.inventory_transfer_unit(unit.id, p_location_id, p_reason);
    elsif m.kind = 'condicao' and unit.condition is not distinct from m.to_condition then
      perform public.inventory_set_unit_condition(unit.id, p_condition, p_reason);
    else
      raise exception 'a_peca_mudou_desde_a_movimentacao_faca_a_correcao_na_ficha';
    end if;
  else
    raise exception 'esta_movimentacao_requer_correcao_na_ficha_do_material';
  end if;
  perform public.inventory_close_review(m, p_reason, 'corrigida');
end;
$$;

comment on function public.inventory_undo_review(bigint, text) is 'Recusa uma movimentação por revisar: o estoque ou o cadastro volta ao que era, com um movimento próprio, e a original fica revisada com o motivo.';
comment on function public.inventory_correct_movement(bigint, integer, uuid, public.inventory_condition, text) is 'Corrige uma movimentação por revisar com o que ela deveria ter dito e a deixa revisada com o motivo.';

revoke all on function public.inventory_pending_movement(bigint, text) from public;
revoke all on function public.inventory_close_review(public.inventory_movements, text, text) from public;
revoke all on function public.inventory_undo_review(bigint, text) from public;
grant execute on function public.inventory_undo_review(bigint, text) to authenticated;
revoke all on function public.inventory_correct_movement(bigint, integer, uuid, public.inventory_condition, text) from public;
grant execute on function public.inventory_correct_movement(bigint, integer, uuid, public.inventory_condition, text) to authenticated;
commit;
