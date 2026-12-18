begin;

-- Cor da divisão (mesma paleta das áreas das Ações). Vazia = herda a da divisão de cima; usada nas faixas da folha
-- de conferência e na lista de divisões.
alter table public.inventory_locations add column if not exists color text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'inventory_locations_color_check') then
    alter table public.inventory_locations add constraint inventory_locations_color_check
      check (color = any (array['azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']));
  end if;
end;
$$;

create or replace view public.inventory_location_paths with (security_invoker = 'true') as
 with recursive tree as (
         select inventory_locations.id,
            inventory_locations.group_id,
            inventory_locations.parent_id,
            inventory_locations.name,
            inventory_locations.active,
            inventory_locations.name as path,
            0 as depth,
            array[inventory_locations.id] as ancestors,
            array[inventory_locations."position"] as sort_key,
            inventory_locations.color
           from public.inventory_locations
          where (inventory_locations.parent_id is null)
        union all
         select l.id,
            l.group_id,
            l.parent_id,
            l.name,
            l.active,
            ((tree_1.path || ' › '::text) || l.name),
            (tree_1.depth + 1),
            (tree_1.ancestors || l.id),
            (tree_1.sort_key || l."position"),
            l.color
           from (public.inventory_locations l
             join tree tree_1 on ((l.parent_id = tree_1.id)))
        )
 select id,
    group_id,
    parent_id,
    name,
    active,
    path,
    depth,
    ancestors,
    sort_key,
    color
   from tree;

-- Cor de uma divisão (Editor do Inventário). Vazia volta a herdar a de cima.
create or replace function public.inventory_set_location_color(p_id uuid, p_color text) returns void
language plpgsql security definer set search_path to '' as $$
declare loc public.inventory_locations; clean text := nullif(trim(coalesce(p_color, '')), '');
begin
  select * into loc from public.inventory_locations where id = p_id for update;
  if loc.id is null then raise exception 'divisao_nao_encontrada'; end if;
  if not public.can_manage_inventory(loc.group_id) then raise exception 'sem_permissao_para_alterar_divisoes'; end if;
  if clean is not null and clean <> all (array['azul', 'lilas', 'laranja', 'amarelo', 'verde', 'grena', 'vermelho', 'cinza']) then
    raise exception 'cor_de_divisao_invalida';
  end if;
  if loc.color is not distinct from clean then return; end if;
  update public.inventory_locations set color = clean where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (loc.group_id, auth.uid(), 'inventory.location_color', 'inventory_location', p_id::text,
    jsonb_build_object('name', loc.name, 'from_color', loc.color, 'to_color', clean));
end;
$$;
revoke all on function public.inventory_set_location_color(uuid, text) from public;
grant all on function public.inventory_set_location_color(uuid, text) to authenticated;

-- Importação: a coluna "cor" do inventario-divisoes.csv.
create or replace function public.import_inventory_divisions(p_group_id uuid, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  r jsonb;
  loc public.inventory_locations%rowtype;
  loc_id uuid;
  created int := 0;
begin
  if not public.can_manage_inventory(p_group_id) then raise exception 'sem_permissao_para_importar_no_inventario'; end if;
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

commit;
