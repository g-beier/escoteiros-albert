-- Lojinha: ordem das variações de um material (P, M, G, GG) e preço por variação, gravados de uma vez no diálogo
-- "Lojinha…" da página do material. A ordem vale para todos os lotes da variação, em qualquer divisão; sem variação
-- vem primeiro, variação sem posição no fim (pelo nome). Idempotente: pode rodar de novo.
begin;

CREATE TABLE IF NOT EXISTS public.inventory_material_variants (
    group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    material_id uuid NOT NULL REFERENCES public.inventory_materials(id) ON DELETE CASCADE,
    variant text NOT NULL,
    "position" integer NOT NULL,
    CONSTRAINT inventory_material_variants_pkey PRIMARY KEY (material_id, variant),
    CONSTRAINT inventory_material_variants_position_check CHECK (("position" >= 0)),
    CONSTRAINT inventory_material_variants_variant_check CHECK ((char_length(variant) <= 80))
);
CREATE INDEX IF NOT EXISTS inventory_material_variants_group_idx ON public.inventory_material_variants USING btree (group_id);
ALTER TABLE public.inventory_material_variants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members read inventory material variants" ON public.inventory_material_variants;
CREATE POLICY "members read inventory material variants" ON public.inventory_material_variants FOR SELECT
  USING ((group_id = ANY (( SELECT public.my_group_ids('read_inventory'::text) AS my_group_ids)::uuid[])));
REVOKE ALL ON TABLE public.inventory_material_variants FROM authenticated;
GRANT SELECT ON TABLE public.inventory_material_variants TO authenticated;

create or replace function public.inventory_save_variants(p_material_id uuid, p_variants jsonb) RETURNS jsonb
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
  if mat.id is null or not public.can_manage_inventory(mat.group_id) then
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
  if before_names <> names then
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
revoke all on function public.inventory_save_variants(uuid, jsonb) from public;
grant all on function public.inventory_save_variants(uuid, jsonb) to authenticated;

-- Itens vendidos do Financeiro: variações na ordem escolhida (sem variação primeiro, sem posição no fim, pelo nome).
create or replace function public.finance_sale_lots(p_group_id uuid) RETURNS TABLE(id uuid, material_id uuid, material_name text, variant text, location_path text, condition public.inventory_condition, expires_on date, for_sale boolean, sale_price_cents bigint, quantity integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select l.id, l.material_id, m.name, l.variant, p.path, l.condition, l.expires_on, l.for_sale, l.sale_price_cents, l.quantity
  from public.inventory_lots l
  join public.inventory_materials m on m.id = l.material_id
  left join public.inventory_location_paths p on p.id = l.location_id
  left join public.inventory_material_variants w on w.material_id = l.material_id and w.variant = l.variant
  where l.group_id = p_group_id and public.can_read_finance(p_group_id)
    and ((l.for_sale and l.quantity > 0) or exists (select 1 from public.entry_sale_items i where i.lot_id = l.id))
  order by m.name, l.variant is not null, w.position nulls last, l.variant, p.path, l.sale_price_cents;
$$;

-- Unificar materiais: as variações ordenadas do que sai vão para o que fica, depois das dele.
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

commit;
